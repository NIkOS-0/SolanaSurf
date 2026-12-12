# Scope Core integration

The initial mobile repository contains the product specification and setup notes. The Android client and Surf API are added on top of that revision. The implementation in this checkout targets Core 0.1.0 at `cfe8d28fa6b4e7e1477fbe35f5111309421e201164319fabe0e307e55d4c0025`. See the [Core router](https://github.com/NIkOS-0/sol-core/blob/main/sol_core/api/router.py), [response models](https://github.com/NIkOS-0/sol-core/blob/main/sol_core/engine/results.py) and [mobile repository](https://github.com/NIkOS-0/SolanaSurf).

| Method and route under `/api/v1` | Actual contract or owner |
|---|---|
| POST `/search/compile` | Core accepts `text` of 3–1000 characters and returns a nullable `query`, assumptions, unresolved concepts, errors and model. |
| POST `/search/execute` | Core accepts `{query}` and returns ranked matches, evidence, stages, coverage, timestamps and budget exclusions. |
| GET `/metrics`, `/patterns` | Both return arrays. Catalog entries specify parameter defaults and bounds. Templates include points, status, description and default series/timeframe. |
| GET `/pools/{address}?tf=15m` | Core returns `snapshot` plus nullable `ohlcv`. OHLCV contains parallel arrays of Unix timestamps, prices and volume. |
| GET `/health` | Core returns snapshot freshness, size and budget. |
| GET `/schema/query` | Surf exposes Core’s generated JSON Schema. |
| POST `/auth/nonce`, `/auth/verify` | Surf issues a five-minute challenge bound to the wallet, verifies Ed25519 and returns a seven-day session. |
| DELETE `/auth/session` | Surf invalidates the current bearer token. |
| GET `/wallet/holdings` | Surf queries both token programs and associates each balance with its most liquid available Core pool. Partial RPC failures are explicit. RPC failures appear in `rpc_error` and a missing market snapshot in `snapshot_error`. |
| POST, GET `/agents` | Surf owns rules, limits each wallet to three agents by default and accepts intervals 5, 15 or 60 minutes. |
| PATCH, DELETE `/agents/{id}` | Surf enforces ownership. Pausing or editing invalidates an in-flight result. |
| GET `/agents/{id}/runs` | Returns recent checks with results or error detail. |
| POST `/agents/from-holdings` | Creates a rule from the submitted DSL and a snapshot of current wallet mints. |
| POST `/devices/status` | Check whether this wallet has enrolled a device token. |
| POST, DELETE `/devices` | Register or unregister the authenticated wallet’s Expo token. |
| GET `/notifications`, `/notifications/{id}` | Wallet-scoped history and match evidence. |

All product routes from the brief are implemented in the Surf wrapper. Core owns the provider, shared SQLite market cache, compiler, budget governor and search executor. Surf keeps user rules, check history and the Expo delivery queue in a separate SQLite database. Its scheduler uses a Core executor with background priority and the same provider as interactive search. A process lock restricts each database to one worker. The phone persists preferences, a wallet-scoped rule cache and a SecureStore session.
