"""Exercise Surf HTTP routes on the audited Core checkout's recorded data. Test use only."""

import argparse
import base64
import base58
from nacl.signing import SigningKey
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient
from sol_core.api.deps import build_core_deps
from sol_core.compiler.llm import FakeLLMClient
from sol_core.data.fixtures import FixtureProvider
from surf.app import create_app

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("core_checkout", type=Path)
parser.add_argument("--serve", action="store_true", help="Serve recorded data on localhost for Android testing")
args = parser.parse_args()
fixtures = args.core_checkout / "fixtures"
if args.serve:
    import uvicorn

    deps = build_core_deps(FixtureProvider(fixtures), None)
    with TemporaryDirectory() as tmp:
        print("Serving the recorded Core snapshot. Text compilation and background jobs are disabled.", flush=True)
        uvicorn.run(create_app(deps, Path(tmp) / "surf.sqlite", False), host="127.0.0.1", port=8000)
    raise SystemExit(0)

sample = json.loads((fixtures / "samples/sample_compile_result.json").read_text())
compiled = {k: sample[k] for k in ("query", "assumptions", "unresolved")}
deps = build_core_deps(FixtureProvider(fixtures), FakeLLMClient([json.dumps(compiled)]))
with (
    TemporaryDirectory() as tmp,
    TestClient(create_app(deps, Path(tmp) / "surf.sqlite", False)) as client,
):

    def post(path, body):
        response = client.post("/api/v1/" + path, json=body)
        response.raise_for_status()
        return response.json()

    key = SigningKey.generate()
    pubkey = base58.b58encode(bytes(key.verify_key)).decode()
    challenge = post("auth/nonce", {"pubkey": pubkey})
    session = post("auth/verify", {
        "pubkey": pubkey,
        "nonce": challenge["nonce"],
        "signature": base64.b64encode(key.sign(challenge["message"].encode()).signature).decode(),
    })
    client.headers["Authorization"] = "Bearer " + session["token"]

    compiled = post(
        "search/compile", {"text": "High relative volume and liquidity above 50000"}
    )
    assert compiled["query"]
    analytics = post("search/execute", {"query": compiled["query"]})
    assert analytics["matches"]
    for candidate in deps.provider.get_universe().pools:
        pool = candidate.pool_address
        detail = client.get(f"/api/v1/pools/{pool}?tf=15m").json()
        if (
            detail["ohlcv"]
            and len(detail["ohlcv"]["close"]) >= 64
            and len(set(detail["ohlcv"]["close"][-64:])) > 1
        ):
            break
    else:
        raise AssertionError("Recording needs a pool with 64 non-flat price bars")
    spec = {
        "source": "drawn",
        "points": detail["ohlcv"]["close"][-64:],
        "timeframe": "15m",
        "min_similarity": 0.8,
    }
    for pattern in [
        spec,
        {"source": "library", "library_id": "steady_uptrend", "timeframe": "15m"},
    ]:
        result = post(
            "search/execute",
            {
                "query": {
                    "mode": "pattern",
                    "patterns": [pattern],
                    "limit": 20,
                    **(
                        {"universe_filter": {"pool_addresses": [pool]}}
                        if pattern["source"] == "drawn"
                        else {}
                    ),
                }
            },
        )
        print(
            pattern["source"],
            len(result["matches"]),
            "matches,",
            result["not_evaluated_budget"],
            "not evaluated",
        )
        if pattern["source"] == "drawn":
            assert any(m["patterns"][0]["matched_series"] for m in result["matches"])
    print(len(analytics["matches"]), "analytics matches in the recorded snapshot")
