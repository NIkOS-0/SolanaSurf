# SolanaSerf

**Always-on behavioral search agents for Solana, in your pocket.**

SolanaSerf is a native Android app for Solana Seeker and other Android phones. Describe a market behavior once, or draw it with your finger, and SolanaSerf keeps watching the Solana market for it. You get a push when a new token starts matching. Sign in with your wallet via Mobile Wallet Adapter and turn on an agent that watches your own holdings for signs of distribution.

> Built for the CoinGecko × Superteam **Long Tail** hackathon — track **Seeker Mobile Apps**. 🚧 Work in progress.

- **Local ARM64 demo APK:** [install and build instructions](docs/SETUP.md#build-an-installable-apk)
- **Demo video (≤ 3 min):** _TBD_
- **Engine:** [`sol-core`](https://github.com/NIkOS-0/sol-core) (MIT), our open-source behavioral search library built during this hackathon

## Features

- **Wallet sign-in with Mobile Wallet Adapter.** Connect, then sign a one-time message. No passwords, and no keys leave the wallet.
- **Natural-language search.** Type a scenario, review and tweak the interpreted conditions, run it.
- **Draw a pattern.** Sketch a chart shape on the screen and find tokens whose 5m/15m/1h candles match it.
- **Search agents.** Save any search as an agent that re-runs every 5, 15 or 60 minutes. Only genuinely new matches trigger a push, with cooldowns so tokens that flip in and out don't spam you.
- **My holdings watch.** Reads your wallet's SPL / Token-2022 balances and creates an agent that flags selling pressure on the tokens you hold.
- **Inbox.** Every alert is kept in the app, even if notifications are disabled.

## How CoinGecko API is used

- `/onchain/pools/megafilter` (Solana) → the universe of tracked pools and all snapshot metrics that agents evaluate every few minutes.
- `/onchain/networks/solana/pools/{address}/ohlcv/{timeframe}` → indicator conditions and finger-drawn pattern matching.
- All calls go through our backend, so the API key never ships in the APK. A budget governor shares cached data across all agents.
- Search and pool views identify the data source. Match notifications include CoinGecko attribution.

## How Solana Mobile is used

- **Mobile Wallet Adapter:** `authorize` + `signMessages` for sign-in; the backend verifies the ed25519 signature against the wallet's public key.
- **Wallet holdings:** `getTokenAccountsByOwner` for the SPL Token and Token-2022 programs powers the holdings agent.
- Built with Expo and React Native for Android.

## Setup and verification

See [local setup, Android build and device checks](docs/SETUP.md). The mobile source is in `app/`. The Surf API in `backend/` mounts the audited Core router. See the [endpoint inventory](docs/CORE_AUDIT.md) and [changed files](docs/FILES.md).

## Screenshots

_TBD: 2–4 screenshots / GIFs_

## Built during the hackathon

Everything in this repository and in `sol-core` was built from December 1, 2026.

## Limitations

- Agents run on the server every 5–60 minutes, so alerts are not tick-by-tick.
- Match scores measure similarity to your query. They are **not** a probability of price increase.

## Attribution & license

Market data by [CoinGecko](https://www.coingecko.com/en/api). MIT, see [LICENSE](LICENSE).
