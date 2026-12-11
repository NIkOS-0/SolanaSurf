import base64
from concurrent.futures import ThreadPoolExecutor
from conftest import AGENT, QUERY, sign_in


def test_core_contracts_and_missing_data(env):
    app, c, _, _ = env
    assert len(c.get("/api/v1/patterns").json()) == 10
    assert any(m["id"] == "market_cap_usd" for m in c.get("/api/v1/metrics").json())
    assert c.get("/api/v1/schema/query").json()["title"] == "Query"
    result = c.post("/api/v1/search/execute", json={"query": QUERY})
    assert result.status_code == 200, result.text
    m = result.json()["matches"][0]
    assert m["key_metrics"]["market_cap_usd"] is None
    assert m["key_metrics"]["fdv_usd"] == 10000000
    assert c.post("/api/v1/search/compile", json={"text": "Find rising tokens"}).status_code == 503
    assert c.get("/api/v1/pools/" + "A" * 32 + "?tf=5m").json()["ohlcv"] is None


def test_semantic_validation_rejects_bad_metric(env):
    _, c, _, _ = env
    invalid = {"mode": "analytics", "filters": {"op": "AND", "items": [{"metric": "made_up", "op": "gte", "value": 1}]}}
    headers, _ = sign_in(c)
    assert c.post("/api/v1/agents", headers=headers, json={**AGENT, "query": invalid}).status_code == 422


def test_nonce_signature_replay_expiry_and_logout(env):
    app, c, _, now = env
    headers, body = sign_in(c)
    assert c.post("/api/v1/auth/verify", json=body).status_code == 401
    assert c.get("/api/v1/agents", headers=headers).status_code == 200
    token = headers["Authorization"][7:]
    assert token not in str(app.state.store.rows("SELECT * FROM sessions"))
    assert c.delete("/api/v1/auth/session", headers=headers).status_code == 204
    assert c.get("/api/v1/agents", headers=headers).status_code == 401
    headers, _ = sign_in(c)
    now[0] += 8 * 86400
    assert c.get("/api/v1/agents", headers=headers).status_code == 401


def test_signature_must_be_valid_and_bound_to_nonce(env):
    from nacl.signing import SigningKey
    import base58

    _, c, _, now = env
    key = SigningKey.generate()
    pubkey = base58.b58encode(bytes(key.verify_key)).decode()
    n = c.post("/api/v1/auth/nonce", json={"pubkey": pubkey}).json()
    bad = {"pubkey": pubkey, "nonce": n["nonce"], "signature": base64.b64encode(b"0" * 64).decode()}
    assert c.post("/api/v1/auth/verify", json=bad).status_code == 401
    good = {**bad, "signature": base64.b64encode(key.sign(n["message"].encode()).signature).decode()}
    now[0] += 301
    assert c.post("/api/v1/auth/verify", json=good).status_code == 401


def test_agents_crud_limit_and_owner_isolation(env):
    _, c, _, _ = env
    a, _ = sign_in(c)
    b, _ = sign_in(c)
    assert c.post("/api/v1/agents", json=AGENT).status_code == 401
    ids = [c.post("/api/v1/agents", json=AGENT, headers=a).json()["id"] for _ in range(3)]
    assert c.post("/api/v1/agents", json=AGENT, headers=a).status_code == 409
    assert c.get("/api/v1/agents", headers=b).json() == []
    for method, path, body in [
        ("patch", f"/api/v1/agents/{ids[0]}", {"active": False}),
        ("delete", f"/api/v1/agents/{ids[0]}", None),
        ("get", f"/api/v1/agents/{ids[0]}/runs", None),
    ]:
        assert c.request(method, path, headers=b, **({"json": body} if body else {})).status_code == 404
    assert c.patch("/api/v1/agents/" + ids[0], json={"active": False}, headers=a).json()["active"] is False
    assert c.patch("/api/v1/agents/" + ids[0], json={"query": None}, headers=a).status_code == 422
    assert c.delete("/api/v1/agents/" + ids[0], headers=a).status_code == 204
    assert c.post("/api/v1/agents", json=AGENT, headers=a).status_code == 201


def test_atomic_agent_limit(env):
    _, c, _, _ = env
    h, _ = sign_in(c)
    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = list(pool.map(lambda _: c.post("/api/v1/agents", headers=h, json=AGENT).status_code, range(6)))
    assert statuses.count(201) == 3
    assert statuses.count(409) == 3


def test_devices_and_private_notifications(env):
    app, c, _, _ = env
    a, _ = sign_in(c)
    b, _ = sign_in(c)
    token = {"expo_token": "ExponentPushToken[testing]"}
    assert c.post("/api/v1/devices", headers=a, json=token).status_code == 204
    assert c.post("/api/v1/devices", headers=b, json=token).status_code == 204
    assert len(app.state.store.rows("SELECT * FROM devices")) == 1
    assert c.request("DELETE", "/api/v1/devices", headers=a, json=token).status_code == 204
    assert len(app.state.store.rows("SELECT * FROM devices")) == 1
    assert c.get("/api/v1/notifications").status_code == 401
