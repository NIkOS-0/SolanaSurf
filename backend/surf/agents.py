import json
import math
import time
import uuid
from fastapi import HTTPException
from sol_core.compiler.validate import semantic_errors
from .auth import iso


def agent_out(row):
    return {
        **{k: row[k] for k in ("id", "name", "interval_min", "cooldown_min", "last_match_count")},
        "query": json.loads(row["query"]),
        "active": bool(row["active"]),
        "push_enabled": bool(row["push_enabled"]),
        "last_run_at": iso(row["last_run_at"]),
        "last_matches": json.loads(row["last_matches"]),
        "next_run_at": iso(row["next_run"]),
    }


def validate_query(query, deps):
    # Reuse Core's schema and semantic checks; explicit DSL can intentionally request FDV.
    errors = semantic_errors(query, deps.registry, deps.library, "explicit DSL FDV")

    def finite(v):
        if isinstance(v, float) and not math.isfinite(v):
            return False
        if isinstance(v, dict):
            return all(finite(x) for x in v.values())
        if isinstance(v, list):
            return all(finite(x) for x in v)
        return True

    if not finite(query.model_dump()):
        errors.append("All numeric values must be finite")
    for p in query.patterns:
        if p.source == "drawn" and max(p.points) - min(p.points) < 1e-9:
            errors.append("Drawn pattern must not be flat")
    if errors:
        raise HTTPException(422, errors)


class Agents:
    def __init__(self, store, deps, max_agents=3, clock=time.time):
        self.store, self.deps, self.max_agents, self.clock = store, deps, max_agents, clock

    def get(self, owner, agent_id):
        rows = self.store.rows("SELECT * FROM agents WHERE id=? AND owner=?", (agent_id, owner))
        if not rows:
            raise HTTPException(404, "agent_not_found")
        return rows[0]

    def create(self, owner, req):
        validate_query(req.query, self.deps)
        agent_id = str(uuid.uuid4())
        with self.store.transaction() as db:
            if db.execute("SELECT count(*) FROM agents WHERE owner=?", (owner,)).fetchone()[0] >= self.max_agents:
                raise HTTPException(409, "agent_limit_reached")
            db.execute(
                "INSERT INTO agents(id,owner,name,query,interval_min,cooldown_min,next_run) VALUES(?,?,?,?,?,?,?)",
                (
                    agent_id,
                    owner,
                    req.name,
                    req.query.model_dump_json(),
                    req.interval_min,
                    req.cooldown_min,
                    self.clock(),
                ),
            )
        return agent_out(self.get(owner, agent_id))

    def patch(self, owner, agent_id, req):
        self.get(owner, agent_id)
        fields = req.model_dump(exclude_unset=True)
        if any(v is None for v in fields.values()):
            raise HTTPException(422, "null_fields_not_allowed")
        if "name" in fields:
            fields["name"] = fields["name"].strip()
            if not fields["name"]:
                raise HTTPException(422, "name_required")
        if req.query:
            validate_query(req.query, self.deps)
            fields["query"] = req.query.model_dump_json()
        if not fields:
            return agent_out(self.get(owner, agent_id))
        with self.store.transaction() as db:
            if "query" in fields:
                current = db.execute("SELECT query FROM agents WHERE id=? AND owner=?", (agent_id, owner)).fetchone()
                if not current:
                    raise HTTPException(404, "agent_not_found")
                if json.loads(current["query"]) != json.loads(fields["query"]):
                    db.execute("UPDATE agents SET last_matches='[]',baseline_ready=0 WHERE id=?", (agent_id,))
            assignments = ",".join(f"{key}=?" for key in fields)
            values = list(fields.values())
            if fields.keys() != {"push_enabled"}:
                assignments += ",revision=revision+1,next_run=?"
                values.append(self.clock())
            db.execute(f"UPDATE agents SET {assignments} WHERE id=? AND owner=?", (*values, agent_id, owner))
            if fields.get("push_enabled") is False:
                db.execute(
                    "UPDATE deliveries SET state='cancelled' WHERE state IN ('pending','sending') "
                    "AND notification_id IN (SELECT id FROM notifications WHERE agent_id=? AND owner=?)",
                    (agent_id, owner),
                )
        return agent_out(self.get(owner, agent_id))
