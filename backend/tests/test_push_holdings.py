import httpx
import respx
from conftest import AGENT, sign_in
from surf.push import Push, EXPO_URL
from surf.holdings import get_holdings, TOKEN_PROGRAMS


def test_push_ticket_receipt_and_invalid_token(env):
    app, c, _, now = env
    h, _ = sign_in(c)
    c.post("/api/v1/agents", headers=h, json=AGENT)
    c.post("/api/v1/devices", headers=h, json={"expo_token": "ExponentPushToken[test]"})
    app.state.scheduler.tick()
    push = Push(app.state.store, clock=lambda: now[0])
    with respx.mock as router:
        send = router.post(EXPO_URL + "/send").mock(
            return_value=httpx.Response(200, json={"data": {"status": "ok", "id": "ticket1"}})
        )
        receipt = router.post(EXPO_URL + "/getReceipts").mock(
            return_value=httpx.Response(
                200, json={"data": {"ticket1": {"status": "error", "details": {"error": "DeviceNotRegistered"}}}}
            )
        )
        push.tick()
        push.tick()
        assert send.call_count == 1
        now[0] += 15 * 60 + 1
        push.tick()
        assert receipt.call_count == 1
        assert not app.state.store.rows("SELECT * FROM devices")
        assert app.state.store.rows("SELECT state FROM deliveries")[0]["state"] == "expired"


def test_delivery_retries_and_device_account_switch(env):
    app, c, _, now = env
    h, _ = sign_in(c)
    c.post("/api/v1/agents", headers=h, json=AGENT)
    c.post("/api/v1/devices", headers=h, json={"expo_token": "ExponentPushToken[test]"})
    app.state.scheduler.tick()
    push = Push(app.state.store, clock=lambda: now[0])
    with respx.mock as router:
        send = router.post(EXPO_URL + "/send").mock(return_value=httpx.Response(503))
        push.tick()
        assert send.call_count == 1
        push.tick()
        assert send.call_count == 1
        h2, _ = sign_in(c)
        c.post("/api/v1/devices", headers=h2, json={"expo_token": "ExponentPushToken[test]"})
        now[0] += 60
        push.tick()
        assert send.call_count == 1
        assert app.state.store.rows("SELECT state FROM deliveries")[0]["state"] == "cancelled"


def test_both_token_programs_aggregate_and_keep_unmapped(env):
    _, _, provider, _ = env
    calls = []

    def response(request):
        import json

        calls.append(json.loads(request.content)["params"][1]["programId"])
        info = {"mint": "unmapped", "tokenAmount": {"amount": "123456789012345678901", "decimals": 9}}
        return httpx.Response(200, json={"result": {"value": [{"account": {"data": {"parsed": {"info": info}}}}]}})

    with httpx.Client(transport=httpx.MockTransport(response)) as client:
        result = get_holdings("owner", "https://rpc.test", provider, client)
    assert calls == list(TOKEN_PROGRAMS)
    assert result["rpc_error"] is None
    assert result["holdings"][0]["amount"] == "246913578024.691357802"
    assert result["holdings"][0]["pool_address"] is None


def test_rpc_failure_is_not_empty_wallet(env):
    _, _, provider, _ = env
    with httpx.Client(
        transport=httpx.MockTransport(lambda _: httpx.Response(200, json={"error": {"code": -32000}}))
    ) as client:
        assert get_holdings("owner", "https://rpc.test", provider, client)["rpc_error"]


def test_ambiguous_push_response_is_not_sent_again(env):
    app, c, _, now = env
    headers, _ = sign_in(c)
    c.post("/api/v1/agents", headers=headers, json=AGENT)
    c.post("/api/v1/devices", headers=headers, json={"expo_token": "ExpoPushToken[test]"})
    app.state.scheduler.tick()
    push = Push(app.state.store, clock=lambda: now[0])
    with respx.mock as router:
        send = router.post(EXPO_URL + "/send").mock(side_effect=httpx.ReadTimeout("receipt lost"))
        push.tick()
        now[0] += 3600
        push.tick()
        assert send.call_count == 1
    assert app.state.store.rows("SELECT state FROM deliveries")[0]["state"] == "unconfirmed"
    assert len(c.get("/api/v1/notifications", headers=headers).json()) == 1


def test_holdings_agent_uses_owned_mints_and_rejects_partial_rpc(env, monkeypatch):
    _, c, _, _ = env
    headers, _ = sign_in(c)
    wallet = {"holdings": [{"mint": "B" * 32}], "rpc_error": None}
    monkeypatch.setattr("surf.app.get_holdings", lambda *args: wallet)
    response = c.post("/api/v1/agents/from-holdings", headers=headers, json=AGENT)
    assert response.status_code == 201
    assert response.json()["query"]["universe_filter"]["mints"] == ["B" * 32]
    wallet["rpc_error"] = "Token-2022 unavailable"
    assert c.post("/api/v1/agents/from-holdings", headers=headers, json=AGENT).status_code == 503
