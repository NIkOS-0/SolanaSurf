from datetime import UTC, datetime
import base64
import base58
import pytest
from fastapi.testclient import TestClient
from nacl.signing import SigningKey
from sol_core.api.deps import build_core_deps
from sol_core.data.types import BudgetStatus, PoolSnapshot, Universe
from surf.app import create_app

NOW = 1797000000.0


class Provider:
    def __init__(self):
        pool = PoolSnapshot(
            pool_address="A" * 32,
            base_token_mint="B" * 32,
            quote_token_mint="C" * 32,
            symbol="TEST",
            name="Test token",
            dex="test",
            price_usd=1,
            market_cap_usd=None,
            fdv_usd=10000000,
            liquidity_usd=60000,
            volume_usd={"h24": 1000},
            price_change_pct={},
            buys={"h24": None},
            sells={"h24": None},
            buyers={"h24": None},
            sellers={"h24": None},
            pool_created_at=None,
            as_of=datetime.fromtimestamp(NOW, UTC),
            extra={},
        )
        self.universe = Universe("solana", pool.as_of, (pool,), "test-only")
        self.exhausted = False

    def get_universe(self):
        return self.universe

    def get_ohlcv(self, *args, **kwargs):
        return None

    def get_token_info(self, *args, **kwargs):
        return None

    def budget_status(self):
        return BudgetStatus(0, 9000, 0.2, 450, self.exhausted, self.exhausted)


@pytest.fixture
def env(tmp_path):
    now = [NOW]
    provider = Provider()
    app = create_app(build_core_deps(provider, None), tmp_path / "test.sqlite", False, lambda: now[0])
    with TestClient(app) as client:
        yield app, client, provider, now


def sign_in(client, key=None):
    key = key or SigningKey.generate()
    pubkey = base58.b58encode(bytes(key.verify_key)).decode()
    challenge = client.post("/api/v1/auth/nonce", json={"pubkey": pubkey}).json()
    body = {
        "pubkey": pubkey,
        "nonce": challenge["nonce"],
        "signature": base64.b64encode(key.sign(challenge["message"].encode()).signature).decode(),
    }
    response = client.post("/api/v1/auth/verify", json=body)
    assert response.status_code == 200, response.text
    return {"Authorization": "Bearer " + response.json()["token"]}, body


QUERY = {
    "mode": "analytics",
    "filters": {"op": "AND", "items": [{"metric": "liquidity_usd", "op": "gte", "value": 50000}]},
    "limit": 20,
}
AGENT = {"name": "Test monitor", "query": QUERY, "interval_min": 5, "cooldown_min": 30}


def seed_empty_baseline(env):
    """Establish a known empty match set before a test simulates a new arrival."""
    from dataclasses import replace

    app, _, provider, now = env
    original = provider.universe
    provider.universe = replace(original, pools=())
    app.state.scheduler.tick()
    provider.universe = original
    now[0] += AGENT["interval_min"] * 60
