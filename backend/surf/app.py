import asyncio
from contextlib import asynccontextmanager
import sqlite3
import json
import logging
import os
import time
from fastapi import FastAPI, Depends, Header, HTTPException, Query as Q, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from sol_core.api.deps import build_core_deps
from sol_core.api.router import build_core_router
from sol_core.compiler.llm import llm_from_env
from sol_core.data.coingecko import provider_from_env
from sol_core.errors import ProviderError, BudgetExhausted, UniverseNotReady
from sol_core.dsl.schema import query_json_schema
from .auth import PASSWORD_PREFIX, Auth, iso, token_hash
from .agents import Agents, agent_out
from .holdings import get_holdings, get_token_balances
from .limits import RequestLimit
from .models import NonceIn, VerifyIn, LoginIn, AgentIn, AgentPatch, DeviceIn
from .store import Store
from .scheduler import Scheduler
from .push import Push

log = logging.getLogger(__name__)


def create_app(deps=None, db_path=None, run_worker=True, clock=time.time):
    load_dotenv()
    if deps is None:
        deps = build_core_deps(provider_from_env(), llm_from_env())
    path = db_path or os.getenv("SURF_DB", "./surf.sqlite")
    rpc_url = os.getenv("SOLANA_RPC_URL", "https://api.mainnet-beta.solana.com")
    store = Store(path)
    auth = Auth(
        store, os.getenv("SURF_AUTH_DOMAIN", "localhost"), os.getenv("SURF_AUTH_URI", "http://localhost:8000"), clock
    )
    agents = Agents(store, deps, int(os.getenv("SURF_MAX_AGENTS", "3")), clock)
    scheduler = Scheduler(store, deps, clock, int(os.getenv("SURF_MAX_SNAPSHOT_AGE_SEC", "1800")))
    push = Push(store, os.getenv("EXPO_ACCESS_TOKEN", ""), clock)

    stopping = asyncio.Event()

    async def worker():
        refresh_at = 0
        while not stopping.is_set():
            try:
                if clock() >= refresh_at:
                    refresh_at = clock() + int(os.getenv("UNIVERSE_REFRESH_SEC", "600"))
                    if hasattr(deps.provider, "refresh_universe"):
                        await asyncio.to_thread(deps.provider.refresh_universe)
                await asyncio.to_thread(scheduler.tick)
                await asyncio.to_thread(push.tick)
            except Exception as exc:
                log.warning("Background service error: %s", type(exc).__name__)
            try:
                await asyncio.wait_for(stopping.wait(), timeout=5)
            except TimeoutError:
                pass

    @asynccontextmanager
    async def lifespan(app):
        worker_lock = None
        task = None
        try:
            if run_worker:
                # A dedicated SQLite file gives Windows and Unix the same OS-backed process lock.
                worker_lock = sqlite3.connect(str(path) + ".worker.lock", timeout=0)
                try:
                    worker_lock.execute("BEGIN EXCLUSIVE")
                except sqlite3.OperationalError as exc:
                    if exc.sqlite_errorcode != sqlite3.SQLITE_BUSY:
                        raise
                    raise RuntimeError("Surf requires one process per database; use --workers 1") from exc
                task = asyncio.create_task(worker())
            yield
        finally:
            stopping.set()
            try:
                if task:
                    await task
            finally:
                if worker_lock:
                    worker_lock.close()
                push.client.close()
                store.db.close()

    app = FastAPI(title="Solana Surf", version="0.1.0", lifespan=lifespan)
    app.state.store, app.state.scheduler, app.state.auth = store, scheduler, auth
    app.state.deps = deps
    origins = [x for x in os.getenv("SURF_CORS_ORIGINS", "").split(",") if x]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    async def core_error(request, exc):
        code = 429 if isinstance(exc, BudgetExhausted) else 503
        return JSONResponse({"detail": "budget_exhausted" if code == 429 else "core_unavailable"}, status_code=code)

    for error in (ProviderError, BudgetExhausted, UniverseNotReady):
        app.add_exception_handler(error, core_error)

    def owner(authorization: str | None = Header(default=None)):
        return auth.owner(authorization)

    by_ip = RequestLimit(120, clock)
    by_wallet = RequestLimit(30, clock)

    def limit_ip(request: Request):
        by_ip.check(request.client.host if request.client else "unknown")

    def core_access(_=Depends(limit_ip), user=Depends(owner)):
        by_wallet.check(user)

    @app.get("/livez")
    def live():
        return {"status": "ok"}

    app.include_router(build_core_router(deps), prefix="/api/v1", dependencies=[Depends(core_access)])

    @app.get("/api/v1/schema/query", dependencies=[Depends(core_access)])
    def schema():
        return query_json_schema()

    @app.post("/api/v1/auth/nonce", dependencies=[Depends(limit_ip)])
    def nonce(req: NonceIn):
        return auth.nonce(req.pubkey)

    @app.post("/api/v1/auth/verify", dependencies=[Depends(limit_ip)])
    def verify(req: VerifyIn):
        return auth.verify(req)

    @app.post("/api/v1/auth/login", dependencies=[Depends(limit_ip)])
    def login(req: LoginIn):
        return auth.login(req.username, req.password)

    def wallet_owner(user=Depends(owner)):
        if user.startswith(PASSWORD_PREFIX):
            raise HTTPException(409, "wallet_required")
        return user

    @app.delete("/api/v1/auth/session", status_code=204)
    def logout(authorization: str = Header(), user=Depends(owner)):
        with store.transaction() as db:
            db.execute("DELETE FROM sessions WHERE hash=?", (token_hash(authorization[7:]),))
        return Response(status_code=204)

    @app.get("/api/v1/agents")
    def list_agents(user=Depends(owner)):
        return [agent_out(r) for r in store.rows("SELECT * FROM agents WHERE owner=? ORDER BY rowid DESC", (user,))]

    @app.post("/api/v1/agents", status_code=201)
    def create(req: AgentIn, user=Depends(owner)):
        return agents.create(user, req)

    @app.patch("/api/v1/agents/{agent_id}")
    def patch(agent_id: str, req: AgentPatch, user=Depends(owner)):
        return agents.patch(user, agent_id, req)

    @app.delete("/api/v1/agents/{agent_id}", status_code=204)
    def delete(agent_id: str, user=Depends(owner)):
        agents.get(user, agent_id)
        with store.transaction() as db:
            db.execute("DELETE FROM agents WHERE id=? AND owner=?", (agent_id, user))
        return Response(status_code=204)

    @app.get("/api/v1/agents/{agent_id}/runs")
    def runs(agent_id: str, limit: int = Q(30, ge=1, le=100), user=Depends(owner)):
        agents.get(user, agent_id)
        rows = store.rows("SELECT * FROM runs WHERE agent_id=? ORDER BY at DESC LIMIT ?", (agent_id, limit))
        return [{**r, "at": iso(r["at"]), "result": json.loads(r["result"]) if r["result"] else None} for r in rows]

    @app.get("/api/v1/wallet/holdings")
    def holdings(user=Depends(wallet_owner)):
        return get_holdings(user, rpc_url, deps.provider)

    @app.post("/api/v1/agents/from-holdings", status_code=201)
    def from_holdings(req: AgentIn, user=Depends(wallet_owner)):
        amounts, rpc_error = get_token_balances(user, rpc_url)
        if rpc_error:
            raise HTTPException(503, "wallet_rpc_unavailable")
        mints = list(amounts)
        if not mints:
            raise HTTPException(422, "no_token_holdings")
        from sol_core.dsl.models import UniverseFilter

        existing = req.query.universe_filter
        if existing and existing.mints is not None:
            mints = sorted(set(mints) & set(existing.mints))
        req.query.universe_filter = UniverseFilter(
            mints=mints, pool_addresses=existing.pool_addresses if existing else None
        )
        return agents.create(user, req)

    @app.post("/api/v1/devices/status")
    def device_status(req: DeviceIn, user=Depends(owner)):
        return {"registered": bool(store.rows("SELECT 1 FROM devices WHERE token=? AND owner=?", (req.expo_token, user)))}

    @app.post("/api/v1/devices", status_code=204)
    def device(req: DeviceIn, user=Depends(owner)):
        with store.transaction() as db:
            existing = db.execute("SELECT owner FROM devices WHERE token=?", (req.expo_token,)).fetchone()
            if existing and existing["owner"] != user:
                raise HTTPException(409, "device_already_registered")
            if not existing:
                db.execute("INSERT INTO devices VALUES(?,?)", (req.expo_token, user))
        return Response(status_code=204)

    @app.delete("/api/v1/devices", status_code=204)
    def remove_device(req: DeviceIn, user=Depends(owner)):
        with store.transaction() as db:
            db.execute("DELETE FROM devices WHERE token=? AND owner=?", (req.expo_token, user))
            db.execute(
                "UPDATE deliveries SET state='cancelled' WHERE token=? AND state IN ('pending','sending') "
                "AND notification_id IN (SELECT id FROM notifications WHERE owner=?)",
                (req.expo_token, user),
            )
        return Response(status_code=204)

    @app.get("/api/v1/notifications")
    def notifications(limit: int = Q(30, ge=1, le=100), before: float | None = None, user=Depends(owner)):
        rows = store.rows(
            "SELECT * FROM notifications WHERE owner=? AND at<? ORDER BY at DESC LIMIT ?",
            (user, before if before is not None else clock() + 1, limit),
        )
        return [{**json.loads(r["payload"]), "id": r["id"], "created_at": iso(r["at"])} for r in rows]

    @app.get("/api/v1/notifications/{notification_id}")
    def notification(notification_id: str, user=Depends(owner)):
        rows = store.rows("SELECT * FROM notifications WHERE id=? AND owner=?", (notification_id, user))
        if not rows:
            raise HTTPException(404, "notification_not_found")
        row = rows[0]
        return {**json.loads(row["payload"]), "id": row["id"], "created_at": iso(row["at"])}

    return app
