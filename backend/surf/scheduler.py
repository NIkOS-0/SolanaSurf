"""Single server worker; persistent due times, no catch-up storm, shared Core provider."""

import json
import logging
import threading
import time
import uuid
from sol_core.dsl.models import Query
from sol_core.engine.cascade import SearchExecutor

log = logging.getLogger(__name__)


class Scheduler:
    def __init__(self, store, deps, clock=time.time, max_snapshot_age=1800):
        self.store, self.deps, self.clock = store, deps, clock
        self.max_snapshot_age = max_snapshot_age
        self.lock = threading.Lock()
        self.executor = SearchExecutor(
            deps.registry,
            deps.provider,
            patterns=deps.library,
            ohlcv_fetch_cap=deps.executor.ohlcv_fetch_cap,
            priority="background",
        )

    def tick(self):
        if not self.lock.acquire(blocking=False):
            return
        try:
            due = self.store.rows(
                "SELECT * FROM agents WHERE active=1 AND next_run<=? ORDER BY next_run LIMIT 20", (self.clock(),)
            )
            for agent in due:
                self.run(agent)
        finally:
            self.lock.release()

    def run(self, agent):
        now = self.clock()
        with self.store.transaction() as db:
            # Atomic claim, revision invalidates results if the agent is edited or paused mid-run.
            claimed = db.execute(
                "UPDATE agents SET next_run=? WHERE id=? AND active=1 AND revision=? AND next_run<=?",
                (now + agent["interval_min"] * 60, agent["id"], agent["revision"], now),
            ).rowcount
        if not claimed:
            return
        try:
            if self.deps.provider.budget_status().exhausted_background:
                raise RuntimeError("background_budget_exhausted")
            snapshot = self.deps.provider.get_universe()
            if now - snapshot.as_of.timestamp() > self.max_snapshot_age:
                raise RuntimeError("stale_market_snapshot")
            result = self.executor.execute(Query.model_validate_json(agent["query"]))
            # Never notify on unknown hard conditions.
            matches = [m for m in result.matches if m.status == "match"]
            addresses = {m.pool_address for m in matches}
            previous = set(json.loads(agent["last_matches"]))
            with self.store.transaction() as db:
                current = db.execute("SELECT active,revision,push_enabled FROM agents WHERE id=?", (agent["id"],)).fetchone()
                if current is None or not current["active"] or current["revision"] != agent["revision"]:
                    return
                db.execute(
                    "INSERT INTO runs VALUES(?,?,?,?,?,?,?)",
                    (str(uuid.uuid4()), agent["id"], now, "ok", len(matches), None, result.model_dump_json()),
                )
                for match in matches:
                    if not agent["baseline_ready"] or match.pool_address in previous:
                        continue
                    last = db.execute(
                        "SELECT at FROM cooldowns WHERE agent_id=? AND pool=?", (agent["id"], match.pool_address)
                    ).fetchone()
                    if last and now - last["at"] < agent["cooldown_min"] * 60:
                        continue
                    nid = str(uuid.uuid4())
                    similarity = match.pattern_similarity
                    payload = {
                        "notification_id": nid,
                        "agent_id": agent["id"],
                        "agent_name": agent["name"],
                        "symbol": match.symbol,
                        "pool_address": match.pool_address,
                        "similarity": similarity,
                        "source": ", ".join(result.data_sources),
                        "timeframe": match.patterns[0].timeframe if match.patterns else "15m",
                        "match": match.model_dump(mode="json"),
                        "query": result.query.model_dump(mode="json"),
                    }
                    db.execute(
                        "INSERT INTO notifications VALUES(?,?,?,?,?,?)",
                        (nid, agent["owner"], agent["id"], match.pool_address, now, json.dumps(payload)),
                    )
                    db.execute("INSERT OR REPLACE INTO cooldowns VALUES(?,?,?)", (agent["id"], match.pool_address, now))
                    if not current["push_enabled"]:
                        continue
                    for device in db.execute("SELECT token FROM devices WHERE owner=?", (agent["owner"],)).fetchall():
                        db.execute(
                            "INSERT INTO deliveries(id,notification_id,token,state,next_try) VALUES(?,?,?,?,?)",
                            (str(uuid.uuid4()), nid, device["token"], "pending", now),
                        )
                # Partial/budget-limited searches cannot prove that a previous match disappeared.
                complete = not result.not_evaluated_budget and len(result.matches) < result.query.limit
                remembered = addresses if complete else addresses | previous
                db.execute(
                    "UPDATE agents SET last_run_at=?,last_match_count=?,last_matches=?,baseline_ready=1 WHERE id=?",
                    (now, len(matches), json.dumps(sorted(remembered)), agent["id"]),
                )
                # Bounded per-agent history; market data remains in Core's cache only.
                db.execute(
                    "DELETE FROM runs WHERE agent_id=? AND id NOT IN "
                    "(SELECT id FROM runs WHERE agent_id=? ORDER BY at DESC LIMIT 100)",
                    (agent["id"], agent["id"]),
                )
        except Exception as exc:
            detail = str(exc) if isinstance(exc, RuntimeError) else "core_temporarily_unavailable"
            log.warning("Agent run failed: %s", type(exc).__name__)
            with self.store.transaction() as db:
                if db.execute("SELECT 1 FROM agents WHERE id=?", (agent["id"],)).fetchone():
                    db.execute(
                        "INSERT INTO runs VALUES(?,?,?,?,?,?,?)",
                        (str(uuid.uuid4()), agent["id"], now, "error", 0, detail, None),
                    )
                    db.execute("UPDATE agents SET last_run_at=? WHERE id=?", (now, agent["id"]))
