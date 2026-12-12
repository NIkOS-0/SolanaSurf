from contextlib import contextmanager
from decimal import Decimal
import httpx
from sol_core.errors import UniverseNotReady

TOKEN_PROGRAMS = ("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb")


def get_token_balances(owner, rpc_url, client=None):
    amounts, errors = {}, []
    with httpx.Client(timeout=15) if client is None else _borrow(client) as http:
        for program in TOKEN_PROGRAMS:
            try:
                r = http.post(
                    rpc_url,
                    json={
                        "jsonrpc": "2.0",
                        "id": 1,
                        "method": "getTokenAccountsByOwner",
                        "params": [
                            owner,
                            {"programId": program},
                            {"encoding": "jsonParsed", "commitment": "confirmed"},
                        ],
                    },
                )
                r.raise_for_status()
                body = r.json()
                if body.get("error"):
                    raise ValueError("RPC error")
                for account in body["result"]["value"]:
                    info = account["account"]["data"]["parsed"]["info"]
                    token = info["tokenAmount"]
                    amount = Decimal(token["amount"]) / (Decimal(10) ** int(token["decimals"]))
                    if amount > 0:
                        amounts[info["mint"]] = amounts.get(info["mint"], Decimal(0)) + amount
            except (httpx.HTTPError, ValueError, KeyError, TypeError):
                errors.append(f"Could not load token accounts for {program}")
    return amounts, "; ".join(errors) or None


def get_holdings(owner, rpc_url, provider, client=None):
    amounts, rpc_error = get_token_balances(owner, rpc_url, client)
    snapshot_error = None
    try:
        pools = provider.get_universe().pools
    except UniverseNotReady:
        pools = ()
        snapshot_error = "The market snapshot is not ready. Pool details are temporarily unavailable."
    by_mint = {}
    for pool in pools:
        old = by_mint.get(pool.base_token_mint)
        if old is None or (pool.liquidity_usd or 0) > (old.liquidity_usd or 0):
            by_mint[pool.base_token_mint] = pool
    return {
        "holdings": [
            {
                "mint": mint,
                "amount": str(amount),
                "pool_address": by_mint[mint].pool_address if mint in by_mint else None,
                "symbol": by_mint[mint].symbol if mint in by_mint else None,
            }
            for mint, amount in amounts.items()
        ],
        "rpc_error": rpc_error,
        "snapshot_error": snapshot_error,
    }


@contextmanager
def _borrow(client):
    yield client
