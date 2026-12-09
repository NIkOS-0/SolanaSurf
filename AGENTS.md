# AGENTS.md — SolanaSerf (трек Seeker Mobile Apps)

Репозиторий `SolanaSerf` (https://github.com/NIkOS-0/SolanaSerf, на диске `I:\SolanaSerf`) — нативное Android-приложение
для Seeker: постоянные поисковые агенты по поведению токенов с push-уведомлениями, вход через Mobile Wallet Adapter,
рисование паттерна пальцем, агенты по холдингам кошелька. Движок — `sol-core` (`I:\CoinGeckoHack`, импорт `sol_core`).

Перед работой прочитай:
1. `docs/superpowers/specs/2026-12-09-solanascope-design.md` (§1, §4.7).
2. `I:\SolanaSerf\docs\superpowers\plans\2026-12-09-00-master-plan.md`.
3. План своей дорожки: `I:\SolanaSerf\docs\superpowers\plans\P<N>-*.md`.

**Планы и скиллы в `.gitignore`.** В git worktree их нет — читай и отмечай чекбоксы по абсолютному пути в `I:\SolanaSerf`.

## Раскладка
```
backend/   Python-пакет `serf` (FastAPI): app, settings, scheduler, db, auth, agents, runner, push, holdings
app/       Expo-приложение из `npx solana-mobile@latest create`: src/lib, src/screens, src/components, src/wallet
```

## Правила
- Ветка `lane/<ID>` в отдельном worktree; мерж в `main` после ревью.
- Приложение — только нативное (Expo/React Native из официального шаблона). Никаких WebView-обёрток сайта.
- В APK нет ключей: всё через бэкенд (`EXPO_PUBLIC_API_URL`).
- Вход: сообщение из `POST /api/v1/auth/nonce` подписывается MWA без изменений.
- Тесты без сети: CoinGecko — `FixtureProvider`, RPC и Expo Push — `respx`, приложение — jest с моками.
- Каждый экран с рыночными данными показывает «Data: CoinGecko»; текст пуша заканчивается «via CoinGecko».
- Перед PR: `cd backend && ruff check . && pytest -q`; `cd app && npm test && npx tsc --noEmit`.
- Ключ подписи APK (`*.keystore`, `*.jks`) никогда не коммитится.
