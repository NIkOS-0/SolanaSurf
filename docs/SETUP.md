# Solana Surf

Search the Solana pool snapshot by describing token behavior, selecting a library pattern or drawing a shape. Review the query, inspect the evidence for each match and turn the search into a server-side agent. This checkout contains the English Android app and its FastAPI backend. The backend mounts the Scope Core router and shares its market cache and budget across interactive searches and background checks.

## Start the backend

Use Python 3.12+ and Git. On macOS or Linux, run from the project root.

```sh
cd backend
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

On Windows, use PowerShell from the project root.

```powershell
Set-Location backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# After configuring .env, start the API
.\.venv\Scripts\python.exe -m uvicorn surf.app:create_app --factory --workers 1 --host 127.0.0.1 --port 8000
```

Set `COINGECKO_API_KEY` in `backend/.env` to a CoinGecko Pro key with on-chain access. Text compilation also needs `LLM_API_KEY`, `LLM_MODEL` and an OpenAI-compatible `LLM_BASE_URL`. Configure `SOLANA_RPC_URL` for mainnet holdings. Set `SURF_AUTH_DOMAIN` and `SURF_AUTH_URI` to the identity shown in your wallet’s sign-in prompt. Keep this file on the server.

```sh
uvicorn surf.app:create_app --factory --workers 1 --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/docs` for the API. Use `/livez` for a public process check. Sign in with your wallet and send `Authorization: Bearer <session token>` to all Core routes and the query schema. Check `/api/v1/health` for an `ok` status, a fresh timestamp and a positive pool count. A new server loads the snapshot in the background. Keep the server running for agent monitoring. Use a persistent volume for both SQLite files and HTTPS for a remote deployment.

The server accepts 30 Core requests per wallet per rolling minute. Core and sign-in requests share a limit of 120 per IP per minute. A rate-limited response includes `Retry-After` in seconds. Configure Uvicorn to trust forwarded client addresses only from your HTTPS proxy.

## Username and password accounts

Besides wallet sign-in, the app accepts accounts with a username and password. There is no public sign-up: the operator creates them on the server. The command asks for the password twice and stores only a salted scrypt hash in `SURF_DB`:

```sh
python -m surf.users add tester              # local
docker exec -it surf-api python -m surf.users add tester   # hosted container
python -m surf.users list
python -m surf.users remove tester           # also ends its sessions
```

Usernames are 3–32 characters (`a-z 0-9 _ . -`, case-insensitive); passwords are 8–128 characters. Running `add` again for an existing name resets its password. In the app, open **Account** and sign in with the form. `POST /api/v1/auth/login` with `{"username","password"}` returns the same session as wallet sign-in, with `kind: "password"` and the account id `user:<name>`. Five wrong passwords lock the name for 15 minutes (HTTP 429). Search, agents and alerts work for password accounts; wallet holdings and holdings agents answer `409 wallet_required`.

## Hosted backend

Build with `docker build -t solana-surf-api backend` from the repository root. Deploy one container behind HTTPS with a persistent writable volume at `/data` (UID 10001). Supply `COINGECKO_API_KEY` as a server secret and set `SURF_AUTH_DOMAIN` and `SURF_AUTH_URI` to the public host and HTTPS origin. The container reads `PORT` (default 8000). Check `/livez`, then verify the signed-in health response and a search before distributing an APK.

Set `EXPO_PUBLIC_API_URL` to the public HTTPS endpoint ending in `/api/v1`, set the wallet identity URI, and unset `SURF_ALLOW_CLEARTEXT`. From `app/`, run `npx eas-cli build --platform android --profile hosted`. The hosted APK and production profiles reject HTTP and local loopback API URLs.

## Run on Android or Seeker

Use Node 24, a JDK supported by Gradle, the Android SDK and an Android device with USB debugging enabled. Open a second terminal in the repository root.

```sh
cd app
npm ci
cp .env.example .env
```

For the Android emulator use `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000/api/v1`. For a USB-connected Seeker set `EXPO_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1` and run `adb reverse tcp:8000 tcp:8000`. Set `EXPO_PUBLIC_APP_IDENTITY_URI` to your app’s HTTPS identity URL. Local HTTP requires `SURF_ALLOW_CLEARTEXT=1` at prebuild. For a hosted server use its HTTPS URL and disable cleartext.

```sh
npx expo prebuild --platform android
npm run android
```

The development build uses Metro. On subsequent launches run `npm start`. Use a compatible Android wallet to connect and sign the exact message returned by the server. The wallet screen lists positive SPL and Token-2022 balances, including tokens outside the current pool snapshot. To create a holdings agent, review a query and then select **Create agent for my holdings** in Wallet.

## Try a search without service credentials

For a local Android walkthrough, install the backend dependencies above and clone the audited Core repository with its recorded pool snapshot. From the project root run:

```sh
git clone https://github.com/NIkOS-0/sol-core.git /tmp/surf-demo-core
git -C /tmp/surf-demo-core checkout cfe8d28fa6b4e7e1477fbe35f5111309421e201164319fabe0e307e55d4c0025
backend/.venv/bin/python scripts/core-smoke.py /tmp/surf-demo-core --serve
```

Keep this process running. In a second terminal run `adb reverse tcp:8000 tcp:8000` for a USB device or emulator using a build configured with `http://127.0.0.1:8000/api/v1`. In the app, connect your wallet and sign the challenge, then open **Patterns**, tap a template, review the query, then tap **Find matching tokens**. This test server executes the real Core search engine on its recorded dataset. Wallet sessions and agent definitions use a temporary database. Text compilation, scheduled checks and push delivery require the normal backend for this walkthrough.

## Build an installable APK

Set the public API and wallet identity values before building. For a standalone APK with embedded JavaScript, run from the app directory. The local Expo template uses development signing for this demo artifact.

```sh
npx expo prebuild --platform android
cd android
NODE_ENV=production ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

For a signed internal APK, link your own EAS project, set its public build environment, then run `npx eas-cli build --platform android --profile preview`. The `development` profile builds a dev client and the `production` profile builds an AAB. Use your distribution signing credentials for publication.

Download [Solana Surf for ARM64](https://github.com/NIkOS-0/SolanaSurf/releases/download/v0.1.0-demo.3/Solana-Surf-arm64.apk) from GitHub Releases. It contains the JavaScript bundle, uses development signing and connects to `http://127.0.0.1:8000/api/v1`. With the backend running on port 8000, connect the device and run these commands from the APK download directory:

```sh
adb install -r Solana-Surf-arm64.apk
adb reverse tcp:8000 tcp:8000
```

## Enable push

Register Android package `com.solanasurf.app` in Firebase. Set `GOOGLE_SERVICES_JSON` to its Android configuration file at build time, set `EXPO_PUBLIC_EAS_PROJECT_ID` to your EAS project UUID and configure FCM v1 credentials in that EAS project. Rebuild and install, connect the wallet and turn on **Push notifications** under **Wallet → Notification settings**. To switch wallets, disable push or disconnect with the original wallet first. The API rejects registration of another wallet’s token with HTTP 409. A new eligible match adds an inbox entry and queues a device notification. Tapping the notification opens the pool. The server checks Expo receipts and removes tokens reported as `DeviceNotRegistered`. See [Expo Android push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/).

## Verification

The ARM64 release build passed Android Lint and APK v2 signature verification. On an Android 15 emulator, the app loaded Core’s pattern library, executed a search against the recorded snapshot and displayed Results. Solana Mobile Fake Wallet signed the backend challenge. The app opened the authenticated session, created a five-minute agent and paused it. The test wallet reported that the demo identity domain was unverified. Production wallet identity verification requires a domain controlled by the app publisher.

All 23 mobile tests and 17 backend tests passed, alongside TypeScript and Ruff checks. The final npm audit reported 11 moderate dependency findings, zero high and zero critical. The HTTP smoke test returned 10 analytics matches, one drawn match with an overlay and one library match. Core reported 60 pools skipped by the library search budget. Testing on a physical Seeker, live CoinGecko and LLM services, and closed-app push delivery remain pending.

```sh
cd app
npm run check
npm run export:android
cd ../backend
.venv/bin/ruff check .
.venv/bin/pytest -q
```

Offline tests use isolated databases and test providers. The application startup path uses the real Core provider. For a device acceptance run, compile and execute a text query, draw a shape, compare a returned overlay, sign in and create a five-minute agent. Close the app normally, wait for a new match, tap the alert, inspect the corresponding run and pause the agent. This requires live credentials, a continuously running server and a physical device.

## Behavior and limits

- Core reports a bounded CoinGecko pool snapshot, data coverage and candidates skipped by the OHLCV budget. Missing values are shown as N/A. Pattern similarity measures agreement with the requested shape.
- Agent checks use one server process. Stale snapshots and exhausted background budgets produce failed checks without alerts. The first successful check after creation or a query change records a baseline in run history without alerts. The cooldown is 1–10,080 minutes with a 30-minute default. Existing zero values migrate to one minute. Wallet holdings are captured when creating an agent.
- An alert is created once per newly matching pool, subject to cooldown. Expo ticket receipt confirms handoff to the push provider. End-to-end device delivery depends on FCM and Android. When a send may have succeeded but its acknowledgement is lost, Surf keeps the inbox entry and suppresses an ambiguous retry.
- Live CoinGecko, LLM, wallet and closed-app push acceptance require configured services. The optional risk scoring and on-chain analytics from the brief are outside this MVP.

[API contracts and endpoint inventory](CORE_AUDIT.md) · [Source file inventory](FILES.md) · [Mobile Wallet Adapter](https://docs.solanamobile.com/react-native/using_mobile_wallet_adapter)

For a repeatable HTTP smoke test using Core’s recorded CoinGecko snapshot, run `backend/.venv/bin/python scripts/core-smoke.py /path/to/sol-core` from the project root. It exercises the actual compiler with a controlled LLM response, executes the compiled query, fetches trading history, and checks drawn and library searches. The recorded snapshot is only used by this test command.

Open **Notification settings** from Wallet or the notification inbox. **Test notification** sends a local preview through the Pattern matches channel. **Sound, vibration & permissions** opens Android settings. Each agent has a separate push switch shared across the wallet’s devices. Muted agents keep monitoring and saving matches in the inbox.
