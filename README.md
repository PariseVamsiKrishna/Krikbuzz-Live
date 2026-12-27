# Krikbuzz Live

Real-time cricket match centre with AI commentary, over predictions, moderated fan chat, and grounded match Q&A.

**Live app:** https://krikbuzz-live-gules.vercel.app  |  **API:** https://krikbuzz-live-mn7x.onrender.com  |  **Demo match id:** `demo`  |  **Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)

> **Test Admin Credentials (for evaluation):**
> - **Email:** `admin@krikbuzz.com`
> - **Password:** `krikbuzzLive`
> - *(Fan accounts can be created anytime from Sign Up on the login screen.)*

## Features
- **Auth & roles:** Sign up and log in with stateless HS512 JWT and BCrypt hashing; `fan` and `admin` roles enforced server-side (`401` unauthenticated, `403` fan on admin routes).
- **Live scoreboard & replay:** Sequenced ball-by-ball feed, legal-ball overs (`0.1`–`0.6`), bye/leg-bye excluded from bowler runs, full both-innings scorecard/stats (`dotBalls`), highlights (centuries, half-centuries, wickets, catch-outs, boundaries), and gap-free replay after reconnect.
- **Predictions & leaderboard:** Predict next over's runs bucket (`0-5`, `6-10`, `11+`), locked once the over starts, one prediction per fan per over, scored after the over (`+10` exact, `+3` adjacent), with live WebSocket leaderboard updates.
- **Fan chat:** Realtime chat per match with a sliding-window rate limit (`5` messages / `10 s` → `429` + `Retry-After`) and 2-layer moderation (obfuscation-aware regex + LLM harassment check → `422`). Closed with `409` on completed matches.
- **AI features:** Non-blocking 1-line commentary per ball (`@Async` `AFTER_COMMIT`, skipped when 0 viewers are connected), grounded "Ask the match" Q&A, and 3-highlight AI innings summaries at the end of each innings (G2).
- **Leagues & Admin Studio:** T20 / ODI / WTC points tables with SVG country flags, 1-year expired-league cleanup, match creator (custom `1–500` overs), toss flow, 1-tap live scorer, commentary desk, and **4. Demo Simulator** tab (`Simulate 1 Ball`, `Pause/Resume Auto`, `End/Reopen`).
- **Status-aware UI & bonuses:** Tailored tabs per status (`UPCOMING`: Team & Ask AI; `LIVE`: all tabs; `COMPLETED`: hides Fan Chat and lazy-loads Leaderboard), PWA offline scorecard (`manifest.json`, `sw.js`, `localStorage` cache), foreground wicket notifications, and Voice "Ask the match" (`SpeechRecognition`).

## Feature status
| Requirement | Status | Notes |
|---|---|---|
| **M1** Auth & roles (`fan` / `admin`) | Done | Stateless HS512 JWT, BCrypt, server-side `401` / `403`, fail-closed `JWT_SECRET` |
| **M2** Live feed & scoreboard | Done | Monotonic `seq`, legal-ball overs, bye/leg-bye excluded from bowler runs, full both-innings stats/scorecard |
| **M3** Realtime WS & zero-gap replay | Done | Raw `TextWebSocketHandler`, Buffer-Replay-Switch, `50/50` cold open, `40–109 ms` spread, `5/5` exact replay |
| **M4** Predictions & leaderboard | Done | Locked `409`, dup `409`, `+10` / `+3` scoring, live WS `leaderboard_update`, lazy-loaded on completed matches |
| **M5** Fan chat, rate limit & AI moderation | Done | Realtime WS, `5/10 s` sliding window (`429` + `Retry-After`), regex + Gemini moderation (`422`), closed `409` on completed matches |
| **M6** AI commentary & "Ask the match" | Done | Non-blocking `@Async` 1-line commentary, DB-grounded Q&A with pre-computed `topScorer` / `bestBowler` & strict refusals |
| **M7** Product quality & accessibility | Done | Responsive mobile-first Obsidian UI, status-aware tabs, loading/empty/error states, keyboard & `aria-live` basics |
| **G1** Redis Pub/Sub multi-instance scaling | Implemented (off on single instance) | `RedisRealtimeEventBus`, `RedisEventSubscriber`, and Redis simulator lock ready behind `REDIS_ENABLED=true` |
| **G2** AI innings summary (3 highlights) | Done | Persisted in `innings_summaries`, broadcast over WS after each innings, rendered in Live & Highlights |
| **Bonus** Wicket notifications | Partial | Foreground browser `Notification` API (no background VAPID Web Push when tab is closed) |
| **Bonus** PWA offline scorecard | Done | `manifest.json`, `icon.svg`, `sw.js`, and `localStorage` scorecard/balls cache |
| **Bonus** Voice "Ask the match" | Done | Browser `SpeechRecognition` / `webkitSpeechRecognition` mic input in `AskAiView` |

## Tech stack
| Layer | Tools |
|---|---|
| Frontend | Next.js 15, TypeScript, Tailwind CSS, Framer Motion |
| Backend | Java 21 (virtual threads), Spring Boot 3.3.11, Spring Security, stateless HS512 JWT |
| Realtime | Native WebSocket (`TextWebSocketHandler`), bounded RAM replay cache, Redis Pub/Sub bridge (optional) |
| Database | PostgreSQL (Supabase), Flyway (`V1`–`V8`) |
| AI | Google Gemini (`gemini-3.5-flash-lite`, OpenAI-compatible endpoint; also supports `groq` / `openai`) |
| Hosting | Vercel (frontend), Render (backend Docker), Supabase (PostgreSQL) |

## How it works
`DemoMatchSimulator` (or Admin manual scorer) → pessimistic lock on `matches` → persist ball with monotonic `seq` → recalculate scorecard/stats → `AFTER_COMMIT` publish → RAM replay cache (or Redis Pub/Sub when `REDIS_ENABLED=true`) → WebSocket fan-out to connected fans.

AI commentary (`BallCommentaryService`) and innings summaries (`InningsSummaryService`) run asynchronously after the database commit, so the LLM never delays the live ball feed.

### Reconnect (Buffer-Replay-Switch)
1. Client connects to `/ws?matchId=<id>&since=<lastSeq>`.
2. Server wraps the socket in `ConcurrentWebSocketSessionDecorator` (slow-client protection) and registers it in `BUFFERING` state **before** querying history.
3. Missed deliveries (`seq > since`) are sent from the in-memory `BallReplayCache` (or PostgreSQL fallback; `knownEmptyMatches` avoids DB hits on 0-ball matches).
4. Under the session lock, buffered live events with `seq <= lastSentSeq` are deduplicated, remaining events are drained in order, and the session switches atomically to `LIVE`.
5. On the frontend, reconnecting clients pace missed balls with a catch-up queue and provide a **Skip to Live** button.

### Keeping AI answers grounded
- `AskMatchService` always queries PostgreSQL server-side to build a `MatchFactsSnapshot` (any client-supplied `matchContext` is ignored).
- Rankings (`topScorer`, `bestBowler`) and match result are pre-computed in Java so the model reads exact facts instead of doing math or tie-breaking.
- Calls run with `temperature = 0.0`, wrap user input inside `<question>` tags against prompt injection, short-circuit obvious out-of-scope topics (weather, salary, career stats, odds, etc.) before calling the LLM, and fall back to deterministic Java templates on errors/timeouts.

*(Note: there is not yet a post-generation numeric regex check on the LLM's reply; grounding currently relies on the server-side facts snapshot, pre-computed leaders, `temperature = 0.0`, and strict refusal prompt.)*

### At 100,000 fans
**What breaks first:** A single free-tier Render instance (512 MB RAM, 1 JVM) runs out of memory/file descriptors from concurrent WebSocket sessions, and Supabase's small connection pool (`DB_POOL_SIZE: 5`) saturates on thundering-herd reconnects/scorecard reads.

**How to fix it:**
1. Run multiple stateless backend instances behind a load balancer with `REDIS_ENABLED=true` so Redis Pub/Sub bridges events across nodes (already implemented in `RedisRealtimeEventBus` / `RedisEventSubscriber`).
2. Keep `BallReplayCache` (or move replay cache to Redis Streams/Sorted Sets) in front of PostgreSQL so reconnect storms never hit the DB.
3. Add PgBouncer / read replicas and cache `GET /api/matches` + `/stats` briefly at a CDN/Redis layer.
4. Decouple chat moderation/LLM work behind a queue and shard matches onto dedicated WebSocket hubs at extreme single-match concurrency.

See [ARCHITECTURE.md](ARCHITECTURE.md) for system and sequence diagrams, full `V1`–`V8` data model, and engineering trade-offs.

## Run locally
Needs Java 21, Node 18+, and PostgreSQL (Redis is optional; leave `REDIS_ENABLED=false` locally). Copy the example env files first: [`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example).

```bash
# Backend: set variables from backend/.env.example first
cd backend && ./mvnw spring-boot:run

# Frontend: copy frontend/.env.example -> frontend/.env.local
cd frontend && npm install && npm run dev
```

On Windows PowerShell, use `.\mvnw.cmd spring-boot:run`.

## Environment variables
| Name | Purpose |
|---|---|
| `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` | PostgreSQL connection (JDBC or Supabase `postgresql://` URL, auto-normalized) |
| `DB_POOL_SIZE` | HikariCP max pool size (default `5`) |
| `JWT_SECRET` | **Required**, at least 32 characters (app fails closed on startup if missing/weak) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Seeds the admin account on startup when `ADMIN_PASSWORD` is set (`ADMIN_EMAIL` defaults to `admin@krikbuzz.live`) |
| `CORS_ALLOWED_ORIGINS` | Allowed frontend origins (defaults to localhost + `https://*.vercel.app`) |
| `SEED_DEMO_MATCH`, `SIMULATOR_ENABLED` | Set `true` to seed and auto-tick `demo` |
| `SIMULATOR_RATE_MS`, `SIMULATOR_OVERS_PER_INNINGS` | Simulator cadence (`3000`) and overs per innings (`5`) |
| `REDIS_ENABLED`, `REDIS_URL` | Optional multi-instance Pub/Sub & distributed simulator lock (default `REDIS_ENABLED=false`) |
| `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_TIMEOUT_MS` | AI provider (`gemini`, `groq`, `openai`), key, optional model override (`gemini-3.5-flash-lite` default for Gemini), timeout (`4000` ms) |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`, `NEXT_PUBLIC_USE_MOCK` | Frontend API/WS base URLs; set `NEXT_PUBLIC_USE_MOCK=false` for live backend |

## API
| Method & Path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | Public | `{ "status": "ok" }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` → `201` `{ token, user }` |
| `POST /api/auth/login` | Public | `{ email, password }` → `200` `{ token, user }` |
| `GET /api/matches` | Public | List all matches with current scorecard & summaries (batch-loaded) |
| `GET /api/matches/category/{category}?page=&size=` | Public | Paginated `live`, `upcoming`, or `completed` matches + counts |
| `GET /api/matches/{id}/balls?since=<seq>` | Public | Deliveries after `seq` (`since=0` bounded to latest 500) |
| `GET /api/matches/{id}/stats`, `.../scorecard` | Public | Full both-innings stats, overs, `dotBalls`, and categorized highlights |
| `GET /api/matches/{id}/leaderboard` | Public | Prediction leaderboard computed from `predictions` |
| `GET /api/matches/{id}/chat` | Public | Latest 50 chat messages (chronological) |
| `GET /api/leagues`, `GET /api/leagues/{id}` | Public | Active leagues, matches, and standings (`PCT`, `Points`, etc.) |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Native WebSocket stream (`ball`, `commentary`, `chat`, `leaderboard_update`, `innings_summary`, `match_status`) |
| `POST /api/matches/{id}/predictions` | User | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) |
| `GET /api/matches/{id}/predictions/me` | User | Current user's predictions for the match |
| `POST /api/matches/{id}/chat` | User | `{ text }` (max 300 chars, 5/10 s → `429`, moderation → `422`, completed → `409`) |
| `POST /api/matches/{id}/ask` | User | `{ question }` → `{ answer }` grounded in DB facts |
| `POST /api/matches/{id}/simulate` | Admin | `{}` auto-simulates, or manual ball payload (+ optional `commentary`) |
| `GET / POST /api/admin/matches`, `PATCH /api/admin/matches/{id}` | Admin | List/create/update matches (`1–500` overs, status, toss, pause/resume) |
| `POST /api/admin/matches/{id}/balls` | Admin | Alias for manual ball scoring |
| `PATCH /api/admin/matches/{id}/balls/{seq}/commentary` | Admin | Override commentary on a delivery and broadcast live |
| `POST /api/admin/matches/{id}/balls/{seq}/commentary/ai` | Admin | Regenerate AI commentary for a delivery |
| `POST /api/admin/leagues`, `PATCH /api/admin/leagues/{id}` | Admin | Create leagues and update status (`ACTIVE` / `COMPLETED`) |

## Testing
```bash
# Backend unit & contract tests (H2 PostgreSQL mode)
cd backend && ./mvnw test

# Frontend checks
cd frontend && npx tsc --noEmit && npm run lint && npm run build

# 50-client realtime & reconnect benchmark
cd load-test && npm install && WS_URL=wss://krikbuzz-live-mn7x.onrender.com/ws?matchId=demo node verify-realtime.mjs
```

**Verified results (Dec 27, 2026):**
- **Backend (`./mvnw test`):** `37/37` passing (Flyway `V1`–`V8`, RBAC, scoring, replay cache, leagues, moderation, Ask AI, G2 summaries, completed-match guards).
- **Frontend (`tsc` / `eslint` / `next build`):** `0` errors, `0` warnings.
- **Live 50-client E2E & load test (Render + Supabase):**
  - `50/50` cold-start WebSocket connections on a 0-ball match.
  - **`40–109 ms`** fan-out spread across all 19 deliveries (well under the `1,000 ms` target).
  - **`5/5`** dropped clients replayed missed deliveries in strict order with zero gaps or duplicates.
  - Verified live Gemini commentary (`50/50`), both 3-highlight G2 innings summaries (`45/45`), Layer 2 harassment moderation (`422`), obfuscated profanity (`422`), rate limit (`429` + `Retry-After`), predictions (`+10`/`+3`, live `leaderboard_update`), completed-match guards (`409`), Ask AI (`topScorer`, `bestBowler`, `whoWon`, out-of-scope refusal), `450`-over match creation (`501` → `400`), and WTC 4-team standings (`Win`/`Loss`/`Draw`).

## AI usage log
### Runtime AI (inside the app)
- **Provider & model:** Google Gemini (`gemini-3.5-flash-lite` via OpenAI-compatible endpoint; configurable for `groq` / `openai`).
- **Live ball commentary:** `@Async` `AFTER_COMMIT` on a single delivery JSON; skipped when no WS viewer is connected to conserve quota; never overwrites manual admin commentary.
- **Innings summaries (G2):** Generates 3 highlights at innings end, persisted in `innings_summaries` and broadcast live.
- **Ask the match:** Uses server-side `MatchFactsSnapshot` (ignores client `matchContext`), pre-computed `topScorer` / `bestBowler`, `temperature = 0.0`, `<question>` injection fence, and out-of-scope short-circuiting.
- **Chat moderation (Layer 2):** Runs only after the local regex filter passes; returns JSON `{ allowed, reason }` (`422` when blocked), fails open on LLM timeout/429.

### AI-assisted development
- **Tool:** Google Antigravity coding assistant (Gemini) used for iterative architecture design, Milestone 2–4 & Admin Studio implementation, Flyway migrations (`V1`–`V8`), code review/bug audits (including N+1 batch loading, replay cache, moderation obfuscation, and `gemini-2.0-flash` retirement fix), automated test authoring, and live 50-client verification scripts.
- **Verification:** All generated code was verified with `./mvnw test` (`37/37`), `tsc`/`eslint`/`next build`, and live end-to-end API/WebSocket tests against Render + Supabase before pushing.

## Known limitations
- **Render free-tier cold starts:** Backend sleeps when idle (~2–3 min wake-up on the first request after inactivity).
- **Single-instance deployment:** Redis Pub/Sub (G1) is implemented and wired, but disabled by default on the single Render free instance (`REDIS_ENABLED=false`).
- **2-innings match model:** Custom overs up to `500` and `DRAW` results are supported, but true 4-innings Test cricket (declarations, follow-on, cumulative 4-innings result) is not modeled.
- **Chat & AI latency:** Occasional Gemini free-tier spikes (`4–6.5 s`) sit close to the frontend's `7 s` non-auth REST timeout; moderation fails open on LLM timeout/429 after passing local regex checks.
- **Foreground notifications:** Wicket alerts use the browser `Notification` API while the tab is open (not background Web Push with VAPID).
- **Demo chat pruning:** Nightly cleanup prunes old `demo` cycles from `balls`, `predictions`, and `innings_summaries`, but not `chat_messages` yet.
