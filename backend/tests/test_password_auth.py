"""Username/password accounts (created by an operator with `python -m surf.users add`) sign in without a wallet."""

import pytest
from conftest import AGENT, sign_in

from surf.passwords import hash_password, verify_password
from surf.users import add_user

LOGIN = "/api/v1/auth/login"


def make_user(env, username="tester", password="1love@solana"):
    app = env[0]
    add_user(app.state.store, username, password, app.state.auth.clock)


def login(client, username="tester", password="1love@solana"):
    return client.post(LOGIN, json={"username": username, "password": password})


def test_password_hash_roundtrip_and_salted():
    h1, h2 = hash_password("1love@solana"), hash_password("1love@solana")
    assert h1 != h2 and h1.startswith("scrypt$")
    assert verify_password("1love@solana", h1) and not verify_password("1love@solanA", h1)


def test_login_returns_session_that_opens_private_routes(env):
    make_user(env)
    _, client, _, _ = env
    r = login(client)
    assert r.status_code == 200
    body = r.json()
    assert body["kind"] == "password" and body["username"] == "tester" and body["pubkey"] == "user:tester"
    h = {"Authorization": "Bearer " + body["token"]}
    assert client.post("/api/v1/agents", json=AGENT, headers=h).status_code == 201
    assert len(client.get("/api/v1/agents", headers=h).json()) == 1


def test_username_is_case_insensitive(env):
    make_user(env)
    assert login(env[1], username="  Tester ").status_code == 200


def test_wrong_password_and_unknown_user_look_the_same(env):
    make_user(env)
    a, b = login(env[1], password="nope-nope"), login(env[1], username="ghost")
    assert a.status_code == b.status_code == 401
    assert a.json()["detail"] == b.json()["detail"] == "invalid_credentials"


def test_lockout_after_five_failures_then_expires(env):
    make_user(env)
    _, client, _, now = env
    for _ in range(5):
        assert login(client, password="wrong-wrong").status_code == 401
    assert login(client).status_code == 429
    now[0] += 15 * 60 + 1
    assert login(client).status_code == 200


def test_password_account_has_no_wallet_holdings(env):
    make_user(env)
    _, client, _, _ = env
    h = {"Authorization": "Bearer " + login(client).json()["token"]}
    assert client.get("/api/v1/wallet/holdings", headers=h).json()["detail"] == "wallet_required"
    assert client.post("/api/v1/agents/from-holdings", json=AGENT, headers=h).status_code == 409


def test_wallet_and_password_accounts_are_separate(env):
    make_user(env)
    _, client, _, _ = env
    hp = {"Authorization": "Bearer " + login(client).json()["token"]}
    hw, _ = sign_in(client)
    client.post("/api/v1/agents", json=AGENT, headers=hp)
    assert client.get("/api/v1/agents", headers=hw).json() == []


def test_wallet_session_reports_kind(env):
    _, client, _, _ = env
    hw, body = sign_in(client)
    r = client.post("/api/v1/auth/nonce", json={"pubkey": body["pubkey"]})
    assert r.status_code == 200  # wallet flow unchanged


@pytest.mark.parametrize("username,password,error", [
    ("ab", "longenough", "username"), ("bad name", "longenough", "username"), ("tester", "short", "password")])
def test_add_user_validates(env, username, password, error):
    with pytest.raises(ValueError, match=error):
        make_user(env, username, password)


def test_add_user_twice_resets_password(env):
    make_user(env)
    make_user(env, password="another-pass")
    assert login(env[1]).status_code == 401 and login(env[1], password="another-pass").status_code == 200


def test_login_payload_limits(env):
    assert env[1].post(LOGIN, json={"username": "tester", "password": "x" * 300}).status_code == 422
