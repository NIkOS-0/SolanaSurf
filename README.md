# SolanaSerf

<img src="app/assets/solana-surf-icon.png" alt="Solana Surf logo" width="96" height="96">

**Always-on behavioral search agents for Solana, in your pocket.**

SolanaSerf is a native Android app for Solana Seeker and other Android phones. Describe a market behavior once, or draw it with your finger, and SolanaSerf keeps watching the Solana market for it. You get a push when a new token starts matching. Sign in with your wallet via Mobile Wallet Adapter and turn on an agent that watches your own holdings for signs of distribution.

> Built for the CoinGecko × Superteam **Long Tail** hackathon — track **Seeker Mobile Apps**. 🚧 Work in progress.

- **Solana Seeker:** [Download the ARM64 demo APK](https://github.com/NIkOS-0/SolanaSurf/releases/download/v0.1.0-demo.2/Solana-Surf-arm64.apk) · [Installation instructions](#install-on-seeker)
- **Android demo:** [Watch the walkthrough](#android-demo) · [Notification settings demo](#notification-settings-demo) · [View screenshots](#screenshots)
- **Engine:** [`sol-core`](https://github.com/NIkOS-0/sol-core) (MIT), our open-source behavioral search library built during this hackathon

## Install on Seeker

1. Open the APK download link above on your Seeker. Open the downloaded file and tap **Install**. If Android prompts you, allow your browser or file manager to install this app.
2. Start the [demo backend on your computer](docs/SETUP.md#try-a-search-without-service-credentials). This build connects to `http://127.0.0.1:8000/api/v1`.
3. Enable USB debugging on the Seeker, connect it to the computer and accept the debugging prompt. Run `adb reverse tcp:8000 tcp:8000` on the computer. Keep USB connected. Open **Wallet**, connect and sign the login message, then tap **Draw a pattern** on Explore. The current backend requires a wallet session for all Core requests.

The demo uses development signing and was tested on an Android 15 ARM64 emulator. The [release notes](https://github.com/NIkOS-0/SolanaSurf/releases/tag/v0.1.0-demo.2) include the APK checksum.

## Android demo

Open Pattern studio from Explore, sketch a rising price pattern, and review the timeframe and minimum similarity. The results show UBF / SOL from the recorded December 9, 2026 CoinGecko snapshot. Open the pool to compare the market curve with your sketch. At 0:35, the recording shows sign-in with Solana Mobile Fake Wallet, followed by creating and pausing a five-minute agent.

![Android screen recording of the pattern search, chart comparison, wallet sign-in, and agent controls](docs/demo/walkthrough.gif)

[Full-resolution MP4 · 1 min 23 s · 720 × 1560](docs/demo/Solana-Surf-Android.mp4)

## Notification settings demo

Open the bell icon, tap **Notification settings**, and choose which agents can send alerts. Muted agents still record matches in the inbox. The recording opens the Android sound and vibration settings, then sends a local test notification to the notification shade.

![Android recording of per-agent alerts, channel settings and a test notification](docs/demo/notification-settings.gif)

[Watch the MP4 · 33 s · 720 × 1560](docs/demo/Solana-Surf-Notifications.mp4)

| Agent alerts | Android channel settings | Test notification |
| --- | --- | --- |
| [![Agent notification switches](docs/demo/screenshots/agent-settings.png)](docs/demo/screenshots/agent-settings.png) | [![Pattern matches channel on Android](docs/demo/screenshots/android-channel.png)](docs/demo/screenshots/android-channel.png) | [![Solana Surf test alert in the notification shade](docs/demo/screenshots/android-preview.png)](docs/demo/screenshots/android-preview.png) |

This recording uses the Android 15 emulator and the notification settings build from source. The downloadable demo.2 APK predates this screen. Server push on Seeker requires a configured Expo and Firebase project.

## Features

- **Wallet sign-in with Mobile Wallet Adapter.** Connect, then sign a one-time message. No passwords, and no keys leave the wallet.
- **Natural-language search.** Type a scenario, review and tweak the interpreted conditions, run it.
- **Draw a pattern.** Sketch a chart shape on the screen and find tokens whose 5m/15m/1h candles match it.
- **Search agents.** Save any search as an agent that re-runs every 5, 15 or 60 minutes. The first check after creation or a query change records current matches silently. Subsequent new matches trigger a push, with cooldowns so tokens that flip in and out don't spam you.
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

| Explore | Draw a pattern | Search results |
| --- | --- | --- |
| [![Explore](docs/demo/screenshots/01-home.png)](docs/demo/screenshots/01-home.png) | [![Draw a pattern](docs/demo/screenshots/02-draw.png)](docs/demo/screenshots/02-draw.png) | [![Search results](docs/demo/screenshots/04-results.png)](docs/demo/screenshots/04-results.png) |

<details>
<summary>View the other seven screens</summary>

| Review the sketch | Token details | Compare the curves |
| --- | --- | --- |
| [![Review the sketch](docs/demo/screenshots/03-review.png)](docs/demo/screenshots/03-review.png) | [![Token details](docs/demo/screenshots/05-token.png)](docs/demo/screenshots/05-token.png) | [![Compare the curves](docs/demo/screenshots/06-overlay.png)](docs/demo/screenshots/06-overlay.png) |

| Pattern library | Connected wallet | Active agent |
| --- | --- | --- |
| [![Pattern library](docs/demo/screenshots/07-patterns.png)](docs/demo/screenshots/07-patterns.png) | [![Connected wallet](docs/demo/screenshots/08-wallet.png)](docs/demo/screenshots/08-wallet.png) | [![Active agent](docs/demo/screenshots/09-agent.png)](docs/demo/screenshots/09-agent.png) |

<a href="docs/demo/screenshots/10-paused.png"><img src="docs/demo/screenshots/10-paused.png" alt="Paused five-minute agent" width="260"></a>

</details>

## Built during the hackathon

Everything in this repository and in `sol-core` was built from December 1, 2026.

## Limitations

- Agents run on the server every 5–60 minutes, so alerts are not tick-by-tick.
- Match scores measure similarity to your query. They are **not** a probability of price increase.

## Attribution & license

Market data by [CoinGecko](https://www.coingecko.com/en/api). MIT, see [LICENSE](LICENSE).
