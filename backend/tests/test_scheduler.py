from dataclasses import replace
import threading
from conftest import AGENT, sign_in


def create(env):
    app, c, p, now = env
    headers, _ = sign_in(c)
    agent = c.post("/api/v1/agents", json=AGENT, headers=headers).json()
    c.post("/api/v1/devices", json={"expo_token": "ExponentPushToken[test]"}, headers=headers)
    return app, c, p, now, headers, agent


def test_new_matches_only_and_cooldown(env):
    app, c, p, now, h, a = create(env)
    s = app.state.scheduler
    original = p.universe
    s.tick()
    s.tick()
    assert len(c.get("/api/v1/notifications", headers=h).json()) == 1
    now[0] += 300
    s.tick()  # same match remains present
    assert len(c.get("/api/v1/notifications", headers=h).json()) == 1
    p.universe = replace(original, pools=())
    now[0] += 300
    s.tick()
    p.universe = original
    now[0] += 300
    s.tick()  # reappears inside cooldown
    assert len(c.get("/api/v1/notifications", headers=h).json()) == 1
    p.universe = replace(original, pools=())
    now[0] += 300
    s.tick()
    now[0] += 601
    p.universe = replace(original, as_of=original.as_of.replace(hour=original.as_of.hour + 1))
    s.tick()
    assert len(c.get("/api/v1/notifications", headers=h).json()) == 2
    assert len(c.get(f"/api/v1/agents/{a['id']}/runs", headers=h).json()) == 6


def test_pause_budget_and_stale_snapshot(env):
    app, c, p, now, h, a = create(env)
    s = app.state.scheduler
    p.exhausted = True
    s.tick()
    assert c.get("/api/v1/notifications", headers=h).json() == []
    p.exhausted = False
    now[0] += 3600
    s.tick()
    assert c.get("/api/v1/notifications", headers=h).json() == []
    c.patch("/api/v1/agents/" + a["id"], headers=h, json={"active": False})
    count = len(app.state.store.rows("SELECT * FROM runs"))
    s.tick()
    assert len(app.state.store.rows("SELECT * FROM runs")) == count


def test_no_parallel_run_and_pause_during_execution(env):
    app, c, p, now, h, a = create(env)
    s = app.state.scheduler
    started = threading.Event()
    finish = threading.Event()
    calls = []
    real = s.executor.execute

    def slow(q):
        calls.append(1)
        started.set()
        finish.wait(5)
        return real(q)

    s.executor.execute = slow
    thread = threading.Thread(target=s.tick)
    thread.start()
    assert started.wait(3)
    s.tick()
    c.patch("/api/v1/agents/" + a["id"], headers=h, json={"active": False})
    finish.set()
    thread.join(5)
    assert len(calls) == 1
    assert c.get("/api/v1/notifications", headers=h).json() == []


def test_partial_search_does_not_forget_previous_matches(env):
    app, c, p, now, h, a = create(env)
    s = app.state.scheduler
    s.tick()
    real = s.executor.execute
    result = real(__import__("sol_core.dsl.models", fromlist=["Query"]).Query.model_validate(AGENT["query"]))
    s.executor.execute = lambda _: result.model_copy(update={"matches": [], "not_evaluated_budget": 1})
    now[0] += 300
    s.tick()
    assert app.state.store.rows("SELECT last_matches FROM agents")[0]["last_matches"] != "[]"
    s.executor.execute = real
    now[0] += 300
    s.tick()
    assert len(c.get("/api/v1/notifications", headers=h).json()) == 1
