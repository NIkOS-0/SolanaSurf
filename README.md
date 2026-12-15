<p align="center"><img src="app/assets/solana-surf-icon.png" alt="Solana Surf logo" width="96" height="96"></p>
<h1 align="center">Solana Surf</h1>

Draw a price pattern or describe a market condition, compare matching Solana pools, and save your search as a monitoring agent. Solana Surf is a native Android app for Solana Seeker and other Android phones.

[![Solana Surf on Seeker: draw a price pattern, compare matching pools and create a monitoring agent](docs/demo/solana-surf-launch.webp)](https://github.com/NIkOS-0/SolanaSurf/releases/download/v0.1.0-demo.6/solana-scope-surf-launch.mp4)

[Download the launch film with sound (MP4, 34 seconds, 1080p60)](https://github.com/NIkOS-0/SolanaSurf/releases/download/v0.1.0-demo.6/solana-scope-surf-launch.mp4)

**[Download Demo 6 for Android (ARM64 APK)](https://github.com/NIkOS-0/SolanaSurf/releases/download/v0.1.0-demo.6/Solana-Surf-Demo6-arm64.apk)** · [Release notes for v0.1.0-demo.6](https://github.com/NIkOS-0/SolanaSurf/releases/tag/v0.1.0-demo.6) · [Install on Seeker](#install-on-seeker)

[Watch the walkthrough](#android-demo) · [Notification settings](#notification-settings-demo) · [Screenshots](#screenshots)

**Try it on Android.** Demo 6 connects to the hosted Surf backend over HTTPS. Sign in with the test account to search live CoinGecko data and create agents, or connect a compatible Solana wallet to see holdings. The walkthroughs below were recorded with Demo 3 and a recorded market snapshot on an Android 15 emulator.

## Screenshots

| Explore | Draw a pattern | Search results |
| --- | --- | --- |
| [![Explore](docs/demo/screenshots/01-home.png)](docs/demo/screenshots/01-home.png) | [![Draw a pattern](docs/demo/screenshots/02-draw.png)](docs/demo/screenshots/02-draw.png) | [![Search results](docs/demo/screenshots/04-results.png)](docs/demo/screenshots/04-results.png) |

<details>
<summary>View sign-in, wallet, charts, agent controls and alerts</summary>

| Sign in | Connected wallet | Pattern library |
| --- | --- | --- |
| [![Sign in](docs/demo/screenshots/00-sign-in.png)](docs/demo/screenshots/00-sign-in.png) | [![Connected wallet](docs/demo/screenshots/08-wallet.png)](docs/demo/screenshots/08-wallet.png) | [![Pattern library](docs/demo/screenshots/07-patterns.png)](docs/demo/screenshots/07-patterns.png) |

| Review the sketch | Pool details | Compare the curves |
| --- | --- | --- |
| [![Review the sketch](docs/demo/screenshots/03-review.png)](docs/demo/screenshots/03-review.png) | [![Pool details](docs/demo/screenshots/05-token.png)](docs/demo/screenshots/05-token.png) | [![Compare the curves](docs/demo/screenshots/06-overlay.png)](docs/demo/screenshots/06-overlay.png) |

| Monitoring interval | Active agent | Paused agent |
| --- | --- | --- |
| [![Monitoring interval](docs/demo/screenshots/11-editor.png)](docs/demo/screenshots/11-editor.png) | [![Active agent](docs/demo/screenshots/09-agent.png)](docs/demo/screenshots/09-agent.png) | [![Paused agent](docs/demo/screenshots/10-paused.png)](docs/demo/screenshots/10-paused.png) |

| Agent alerts | Android channel | Test notification |
| --- | --- | --- |
| [![Agent alerts](docs/demo/screenshots/agent-settings.png)](docs/demo/screenshots/agent-settings.png) | [![Android channel](docs/demo/screenshots/android-channel.png)](docs/demo/screenshots/android-channel.png) | [![Test notification](docs/demo/screenshots/android-preview.png)](docs/demo/screenshots/android-preview.png) |

</details>

## Android demo

After a sped-up wallet sign-in, sketch a rising price curve and review the similarity threshold. Open the UBF / SOL result to compare its chart with the sketch. The walkthrough ends by creating and pausing a five-minute agent.

[Watch the full-resolution MP4 · 55 s · 720 × 1560](docs/demo/Solana-Surf-Android.mp4)

![Wallet sign-in, pattern search, pool comparison and agent controls](docs/demo/walkthrough.gif)

## Notification settings demo

Open the bell, choose **Notification settings** and switch alerts on or off for an agent. The video shows the Android channel controls and a local test notification. Remote push requires a build configured with Expo and Firebase.

[Watch the full-resolution MP4 · 22 s · 720 × 1560](docs/demo/Solana-Surf-Notifications.mp4)

![Agent switches, Android notification settings and a test alert](docs/demo/notification-settings.gif)

## Install on Seeker

1. Download the ARM64 APK above on your Seeker or other ARM64 Android phone. Tap **Install**, or **Update** if Demo 5 is installed.
2. Open **Account**. The backend address is `https://45-80-208-88.sslip.io/api/v1`.
3. Sign in, then open **Search** to describe a condition, draw a pattern or choose one from the library. Review the matches or save the search as an agent.

### Test account

Enter `tester` and the password provided with the judging materials. For wallet holdings, choose **Connect wallet** and sign the one-time login message in a compatible Android wallet.

Demo 6 uses the same development signing certificate as Demo 5. The [release notes](https://github.com/NIkOS-0/SolanaSurf/releases/tag/v0.1.0-demo.6) include the APK checksum.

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

## Built during the hackathon

Built for the CoinGecko × Superteam Long Tail hackathon, Seeker Mobile Apps track. The backend uses [sol-core](https://github.com/NIkOS-0/sol-core), our open-source behavioral search library.

## Limitations

- Agents run on the server every 5–60 minutes, so alerts are not tick-by-tick.
- Match scores measure similarity to your query. They are **not** a probability of price increase.

## Attribution & license

Market data by [CoinGecko](https://www.coingecko.com/en/api). MIT, see [LICENSE](LICENSE).
