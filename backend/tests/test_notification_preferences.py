from conftest import AGENT, sign_in, seed_empty_baseline
from surf.store import Store


def test_agent_mute_preserves_schedule_inbox_and_other_agents(env):
    app, client, _, _ = env
    owner, _ = sign_in(client)
    stranger, _ = sign_in(client)
    token = {"expo_token": "ExponentPushToken[settings]"}
    assert client.post("/api/v1/devices", headers=owner, json=token).status_code == 204
    muted, live = [
        client.post("/api/v1/agents", headers=owner, json={**AGENT, "name": name}).json()
        for name in ("Quiet", "Live")
    ]
    assert muted["push_enabled"] is True
    path = "/api/v1/agents/" + muted["id"]
    assert client.patch(path, headers=stranger, json={"push_enabled": False}).status_code == 404
    result = client.patch(path, headers=owner, json={"push_enabled": False}).json()
    assert result["active"] and not result["push_enabled"]
    assert result["next_run_at"] == muted["next_run_at"]
    seed_empty_baseline(env)
    app.state.scheduler.tick()
    inbox = client.get("/api/v1/notifications", headers=owner).json()
    assert {n["agent_id"] for n in inbox} == {muted["id"], live["id"]}
    assert len(client.get(path + "/runs", headers=owner).json()) == 2
    assert app.state.store.rows("SELECT state FROM deliveries") == [{"state": "pending"}]
    live_path = "/api/v1/agents/" + live["id"]
    for enabled in (False, True):
        result = client.patch(live_path, headers=owner, json={"push_enabled": enabled}).json()
        assert result["push_enabled"] is enabled
    assert app.state.store.rows("SELECT state FROM deliveries") == [{"state": "cancelled"}]


def test_unregister_only_own_token_and_cancel_before_reregistration(env):
    app, client, _, _ = env
    owner, _ = sign_in(client)
    stranger, _ = sign_in(client)
    path = "/api/v1/devices"
    token = {"expo_token": "ExponentPushToken[settings]"}
    assert client.post(path + "/status", json=token).status_code == 401
    client.post(path, headers=owner, json=token)
    client.post("/api/v1/agents", headers=owner, json=AGENT)
    seed_empty_baseline(env)
    app.state.scheduler.tick()
    assert client.post(path + "/status", headers=stranger, json=token).json() == {"registered": False}
    client.request("DELETE", path, headers=stranger, json=token)
    assert client.post(path + "/status", headers=owner, json=token).json() == {"registered": True}
    assert app.state.store.rows("SELECT state FROM deliveries") == [{"state": "pending"}]
    client.request("DELETE", path, headers=owner, json=token)
    assert client.post(path + "/status", headers=owner, json=token).json() == {"registered": False}
    client.post(path, headers=owner, json=token)
    assert app.state.store.rows("SELECT state FROM deliveries") == [{"state": "cancelled"}]


def test_existing_agent_keeps_push_enabled_after_upgrade(tmp_path):
    import sqlite3

    path = tmp_path / "surf.sqlite"
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE agents(id TEXT PRIMARY KEY, owner TEXT, last_matches TEXT, cooldown_min INTEGER)")
        db.execute("INSERT INTO agents VALUES('old', 'wallet', '[]', 0)")
    upgraded = Store(path)
    assert upgraded.rows("SELECT cooldown_min FROM agents") == [{"cooldown_min": 1}]
    assert upgraded.rows("SELECT push_enabled FROM agents") == [{"push_enabled": 1}]
    with upgraded.transaction() as db:
        db.execute("UPDATE agents SET push_enabled=0")
    upgraded.db.close()
    reopened = Store(path)
    assert reopened.rows("SELECT push_enabled FROM agents") == [{"push_enabled": 0}]
    reopened.db.close()
