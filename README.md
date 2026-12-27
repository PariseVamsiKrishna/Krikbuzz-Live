# Krikbuzz Live

Real-time, mobile-first cricket match centre with AI ball commentary, grounded Q&A, over predictions, moderated fan chat, leagues/points tables, and sub-second WebSocket fan-out.

- **Frontend (Vercel):** https://krikbuzz-live-gules.vercel.app
- **Backend (Render):** https://krikbuzz-live-mn7x.onrender.com
- **Database:** Supabase PostgreSQL (Flyway `V1`–`V7`)

## Monorepo Layout

```text
├── backend/     # Spring Boot 3.3.11 (Java 21 Virtual Threads, JWT, raw WebSocket, JPA, Flyway, Redis-ready)
├── frontend/    # Next.js 15 (App Router, TypeScript, Tailwind CSS, Framer Motion, PWA)
├── load-test/   # Node.js script verifying 50 concurrent WS clients + 10s disconnect replay
└── render.yaml  # Render Blueprint for backend Docker deployment
```

## Features Implemented
- **M1 — Auth & Roles:** BCrypt password hashing, stateless HS512 JWT, server-enforced `fan`/`admin` roles (`POST /api/auth/signup` always assigns `"fan"`; `/api/admin/**` and `/simulate` require `ADMIN`). Fail-closed startup if `JWT_SECRET` is blank, `<32` bytes, or matches the old dev placeholder.
- **M2 — Live Feed & Scorecard:** Pessimistic-locked monotonic `seq`, legal-balls-only overs and run rate, byes/leg-byes excluded from bowler economy, full both-innings scorecard/stats endpoints, and `match_highlights` (`FOUR`, `SIX`, `HALF_CENTURY`, `CENTURY`, `CATCH_OUT` incl. `CAUGHT_BEHIND`, `WICKET`). Always-live looping `demo` match (3s cadence, cycle increments without resetting `seq`).
- **M3 — Zero-Gap Realtime WebSocket:** Raw `TextWebSocketHandler` on `/ws?matchId=<id>&since=<seq>` using Buffer-Replay-Switch, `AFTER_COMMIT` publishing, `BallReplayCache` (300 balls/match in RAM, known-empty match fast-path, `pendingCommentary` race guard, evicted on `COMPLETED`), bounded 500-row DB fallback on `since=0`, and frontend auto-reconnect with 30s catch-up replay + `Skip to Live`.
- **M4 — Predictions & Leaderboard:** `0-5` / `6-10` / `11+` buckets locked before the over starts (pessimistic lock + DB unique constraint), automatic `+10` exact / `+3` adjacent scoring on over completion and truncated final overs, and live `leaderboard_update` WS push.
- **M5 — Moderated Fan Chat:** Realtime `chat` WS broadcast, client + server `5 msgs / 10s` sliding-window rate limiter (Redis Lua script with atomic in-memory fallback, `HTTP 429` + `Retry-After`), and 2-layer synchronous moderation (normalized regex pre-filter for leetspeak/punctuation/space tricks + optional LLM JSON check, returning `HTTP 422` without persisting or broadcasting).
- **M6 — Grounded AI:**
  - **(a) Ball commentary:** `@Async` `AFTER_COMMIT` (never blocks live feed), single-ball JSON only, OpenAI-compatible provider (`gemini`/`groq`/`openai`/OpenRouter) with timeout & deterministic fallback.
  - **(b) Ask the match:** `POST /api/matches/{id}/ask` computes a compact server-side `MatchFactsSnapshot` from PostgreSQL (ignores any client-supplied context), short-circuits out-of-scope questions, enforces strict refusal prompt, and falls back deterministically.
- **M7 — Product Quality:** Responsive Obsidian Liquid-Glass desktop + mobile UI, skeletons, empty/error states, `aria-live`, `⌘K` quick palette, Escape/focus handling, mobile quick-access pills for `Leaderboard`, `Highlights`, and `Team`.
- **G1 — Multi-Instance Redis Pub/Sub:** Spring code wired behind `REDIS_ENABLED=true` (`krikbuzz:match:*` pub/sub + 2.5s simulator leader lock + Redis Lua chat limiter).
- **G2 — AI Innings Summary:** Async `InningsCompletedEvent` listener persists 3 highlights in `innings_summaries`, broadcasts `innings_summary` over WS, returns them in `GET /api/matches`, and renders them in both `Live` and `Highlights`.
- **Bonuses:** In-tab wicket notifications (`Notification` API), offline PWA scorecard (`manifest.json` + `sw.js` + `localStorage` cache), and voice input (`SpeechRecognition`) in Ask AI.
- **Extras:** Leagues with WTC/T20/ODI/Custom points tables (`PCT`), 1-year expired-league cleanup + daily `demo` cycle pruning, inline SVG country flags (24 cricket nations), and Admin Studio live scorer & commentary desk.

## API Contract
| Method & Path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | Public | `{"status":"ok"}` |
| `POST /api/auth/signup` | Public | Signup (`role="fan"` enforced, `409` duplicate) |
| `POST /api/auth/login` | Public | Login (`token` + `user`, `401` invalid) |
| `GET /api/matches` | Public | Matches with live scorecard & `inningsSummaries` |
| `GET /api/matches/category/{category}` | Public | Paginated `live` / `upcoming` / `completed` matches |
| `GET /api/matches/{id}/balls?since=<seq>` | Public | Strict `seq > since` ascending (latest 500 cap on `since=0`) |
| `GET /api/matches/{id}/stats` \| `/scorecard` | Public | Full both-innings stats, `dotBalls`, & highlights |
| `POST /api/matches/{id}/predictions` | Fan/Admin | Predict next over (`0-5`/`6-10`/`11+`, `409` locked/dup) |
| `GET /api/matches/{id}/predictions/me` | Fan/Admin | Current user's predictions for current match cycle |
| `GET /api/matches/{id}/leaderboard` | Public | Ranked leaderboard for current match cycle |
| `GET /api/matches/{id}/chat` | Public | Latest 50 chat messages (chronological) |
| `POST /api/matches/{id}/chat` | Fan/Admin | Send message (`400` invalid, `429` rate limit, `422` moderated) |
| `POST /api/matches/{id}/ask` | Fan/Admin | Grounded Q&A (`{"answer":"..."}`) |
| `POST /api/matches/{id}/simulate` | Admin | Record next simulated or manual delivery (`403` fan, `409` completed) |
| `GET /api/leagues`, `GET /api/leagues/{id}` | Public | Active/recent leagues & ranked points table |
| `/api/admin/matches/**`, `/api/admin/leagues/**` | Admin | Create/update matches, edit/regenerate commentary, manage leagues |
| `WS /ws?matchId=<id>&since=<seq>` | Optional (`WS_REQUIRE_AUTH`) | Events: `ball`, `commentary`, `chat`, `leaderboard_update`, `innings_summary`, `match_status` |

## Environment Variables

### Backend (Render)
| Key | Value / Notes |
|---|---|
| `DATABASE_URL` | Supabase Session pooler IPv4 URI (port **`5432`**) |
| `DATABASE_USERNAME` | `postgres.<project-ref>` |
| `DATABASE_PASSWORD` | Supabase DB password |
| `JWT_SECRET` | Strong random secret (`>= 32` chars; refuses startup if weak/missing) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000,https://*.vercel.app` |
| `LLM_PROVIDER` | `gemini` \| `groq` \| `openai` |
| `LLM_API_KEY` | Provider API key (blank → deterministic fallbacks) |
| `LLM_MODEL` | Optional (auto-defaults: `gemini-2.0-flash`, `llama-3.1-8b-instant`, `gpt-4o-mini`) |
| `LLM_BASE_URL` | Optional (e.g., OpenRouter endpoint override) |
| `LLM_TIMEOUT_MS` | `4000` (default) |
| `SEED_DEMO_MATCH` | `true` to seed `demo` |
| `SIMULATOR_ENABLED` | `true` to tick `demo` every 3s forever |
| `REDIS_ENABLED` / `REDIS_URL` | `false` on single instance; `true` + Redis URL for multi-instance G1 |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Optional initial admin seeding (skipped if `ADMIN_PASSWORD` is blank) |
| `WS_REQUIRE_AUTH` | `false` (allows anonymous `/ws` replay/load tests) |

### Frontend (Vercel — Root Directory: `frontend`)
- `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com`
- `NEXT_PUBLIC_WS_URL=wss://<your-render-service>.onrender.com` *(optional — auto-derived)*
- `NEXT_PUBLIC_USE_MOCK=false`

## Walkthrough Answers

### 1. How does a reconnecting fan get every missed ball without gaps or duplicates?
Every delivery commits inside a pessimistic-locked PostgreSQL transaction with a strictly increasing `seq`, and is published only `AFTER_COMMIT`. When a client connects to `/ws?matchId=<id>&since=<lastSeq>`, `MatchWebSocketHandler` executes **Buffer-Replay-Switch**:
1. Registers the socket in `SessionRegistry` in `BUFFERING` state *before* reading history, so concurrent live balls enqueue into its bounded buffer (overflow closes the socket to force a clean reconnect rather than dropping a ball).
2. Replays every ball with `seq > since` in ascending order from `BallReplayCache` (300-ball RAM ring, zero JSON re-parsing; known 0-ball matches skip DB entirely) or falls back to PostgreSQL (capped at latest 500 on `since=0`).
3. Acquires the session lock, drains queued events skipping `seq <= lastSentSeq`, and flips atomically to `LIVE`. The frontend also tracks `lastSeqRef` in a ref and merges into a `Map<seq, Ball>` with exponential backoff.

### 2. How do you stop the AI from inventing stats?
- **No mental math:** Java (`ScorecardCalculator` + `MatchService`) pre-computes every run total, overs, run rate, batter SR, bowler economy, extras, fall of wickets, and the last 10 deliveries into a compact `matchFacts` JSON straight from PostgreSQL.
- **Server-side truth:** `AskMatchService` ignores any client-supplied `matchContext` so numbers cannot be spoofed.
- **Guardrails:** Out-of-scope questions (weather, pitch report, age, career stats, odds) short-circuit immediately to a fixed refusal; in-scope questions use a strict system prompt (`temperature=0`) forbidding guesses/external knowledge, backed by deterministic fallbacks on LLM timeout/`429`.

### 3. What breaks first at 100,000 fans?
On the current single Render instance, **outbound WS connection memory/file descriptors and CPU fan-out** break first (followed immediately by the **`DB_POOL_SIZE: 5`** HikariCP pool during simultaneous reconnect storms after a network blip). Next bottlenecks are PostgreSQL writes/reads on the single Supabase primary and LLM rate limits (`429`) during high-volume chat moderation.
- **Scale path:** Put multiple stateless WS gateway nodes behind a sticky/L7 load balancer connected via **Redis Pub/Sub** (G1 already wired behind `REDIS_ENABLED=true`) or a managed WS/SSE edge fan-out layer; cache public REST reads (`matches`, `stats`, `leaderboard`) at CDN/Redis; use PgBouncer + read replicas for replay queries; jitter client reconnects; and skip/cache LLM moderation on short harmless cheers (`"6!"`, `"gg"`, emojis).

## Local Testing & Load Verification

```bash
# Backend unit & contract tests (H2 PostgreSQL-mode)
cd backend && ./mvnw test

# Frontend typecheck, lint & production build
cd frontend && npm install && npx tsc --noEmit && npm run lint && npm run build

# 50-client live WebSocket fan-out + 5-client 10s reconnect replay test
cd load-test && npm ci
WS_URL=wss://krikbuzz-live-mn7x.onrender.com/ws?matchId=demo node verify-realtime.mjs
```

### Live Benchmarks Observed (Render Free Tier)
- Steady-state 50-client fan-out across `demo`, `ind-vs-pak-ztubtw`, and 3 `Sample World Cup` matches: **`4–79ms` spread** (SLA `<1000ms`), **`0` missing / `0` duplicates / strictly ordered** on 10s reconnect replay.
- `POST /chat` concurrent 6-message burst: `[201, 201, 201, 201, 201, 429]` with `Retry-After: 10`; obfuscated abuse blocked with `HTTP 422`.
