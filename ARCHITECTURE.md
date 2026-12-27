# Krikbuzz Live — Architecture

## 1. System Diagram

```mermaid
flowchart LR
    Client["Next.js 15 Web Client (Vercel)"]
    API["Spring Boot 3.3 API + WS Hub (Render)"]
    Sim["DemoMatchSimulator (3s tick)"]
    Cache["BallReplayCache (in-memory)"]
    Bus["RealtimeEventBus (Local or Redis Pub/Sub)"]
    DB[("PostgreSQL / Supabase (Flyway V1-V8)")]
    LLM["Gemini API (gemini-3.5-flash-lite)"]

    Client -->|"REST / JWT"| API
    Client <-->|"Native WebSocket /ws?matchId=&since="| API
    Sim -->|"recordBall()"| API
    API -->|"Pessimistic lock + commit"| DB
    API -->|"AFTER_COMMIT events"| Bus
    Bus --> Cache
    Bus -->|"Fan-out pre-serialized TextMessage"| Client
    API -.->|"Async commentary, summary, moderation, Ask AI"| LLM
```

### Zero-Gap Reconnect (Buffer-Replay-Switch)

```mermaid
sequenceDiagram
    participant C as Client
    participant WS as MatchWebSocketHandler
    participant Reg as SessionRegistry
    participant Cache as BallReplayCache / Postgres

    C->>WS: Connect /ws?matchId=demo&since=42
    WS->>Reg: Register session in BUFFERING state
    WS->>Cache: Read balls where seq > 42
    Cache-->>WS: Balls 43, 44, 45
    Note over Reg: Any live ball 45, 46 arriving now is enqueued
    WS-->>C: Send replay balls 43, 44, 45
    WS->>Reg: Lock session, drop seq <= 45, drain seq 46, set LIVE
    WS-->>C: Send live ball 46
```

- **Slow-client protection:** Each session is wrapped in `ConcurrentWebSocketSessionDecorator` (`2 s` send timeout, `64 KB` buffer) so one stalled mobile socket never blocks fan-out to other viewers.
- **Overflow protection:** If a `BUFFERING` queue hits its cap (`500` events), the server closes the session rather than dropping older balls, forcing a clean replay.
- **0-ball fast path:** `BallReplayCache` tracks `knownEmptyMatches` so cold-start connects on a newly created `UPCOMING`/`LIVE` match skip repeated DB queries.

## 2. Backend Event Pipeline

Inside `BallIngestionService.recordBall(...)`:
1. Acquire pessimistic lock (`SELECT ... FOR UPDATE`) on the `matches` row.
2. Validate match status (`COMPLETED` rejects with `409`) and delivery rules via `CricketStateMachine`.
3. Increment `matches.last_seq` monotonically (never resets, even across `demo` match cycles).
4. Persist `balls`, update `match_highlights`, sync `upcoming_matches` / `live_matches` / `completed_matches`, and update `league_standings` when a league match completes.
5. Publish Spring domain events (`BallRecordedEvent`, `OverCompletedEvent`, `InningsCompletedEvent`).
6. `@TransactionalEventListener(phase = AFTER_COMMIT)` listeners run **only after PostgreSQL commits**:
   - `BallEventBroadcastListener` writes to `BallReplayCache` and broadcasts over `RealtimeEventBus` (zero DB-vs-WS inconsistency).
   - `PredictionService` scores pending over predictions (`+10` exact, `+3` adjacent) and pushes `leaderboard_update`.
   - `BallCommentaryService` (`@Async`) calls Gemini only if `activeSubscriberCount > 0`, persists via `setAiCommentaryIfBlank` (never overwrites admin edits), and broadcasts `commentary`.
   - `InningsSummaryService` (`@Async`) saves 3 highlights to `innings_summaries` and broadcasts `innings_summary`.

All event types (`ball`, `commentary`, `chat`, `leaderboard_update`, `innings_summary`, `match_status`) share the same `RealtimeEventBus` / Redis Pub/Sub pipeline.

## 3. Data Model (Flyway `V1`–`V8`)

```mermaid
erDiagram
    users ||--o{ predictions : places
    users ||--o{ chat_messages : posts
    users ||--o{ matches : creates
    leagues ||--o{ league_standings : tracks
    leagues ||--o{ matches : groups
    matches ||--o{ balls : records
    matches ||--o{ predictions : hosts
    matches ||--o{ chat_messages : hosts
    matches ||--o{ innings_summaries : summarizes
    matches ||--o{ match_highlights : highlights
    matches ||--o| upcoming_matches : status_view
    matches ||--o| live_matches : status_view
    matches ||--o| completed_matches : status_view
```

| Table | Key columns & constraints | Purpose |
|---|---|---|
| `users` | `id UUID PK`, `email UNIQUE`, `password_hash`, `name`, `role` (`fan`/`admin`) | Accounts and RBAC |
| `matches` | `id VARCHAR(64) PK`, `team_a`/`team_b` (`80`), `batting_team`/`bowling_team` (`80`, widened in `V8`), `status`, `current_innings`, `current_over`, `match_cycle`, `last_seq`, `overs_per_innings`, `mode`, `simulator_paused`, `team_a_squad`/`team_b_squad`, `team_a_roles`/`team_b_roles`, `scheduled_at`, `toss_info`, `venue`, `league_id FK`, `result_type`, `counted_in_standings` | Authoritative match state |
| `balls` | `id BIGSERIAL PK`, `UNIQUE (match_id, seq)`, `match_cycle`, `innings`, `over_number`, `ball_in_over`, `is_legal`, `runs_batter`, `runs_extras`, `extra_type`, `is_wicket`, `wicket_type`, `batter_name`, `non_striker`, `player_out`, `bowler_name`, `ai_commentary` | Immutable delivery ledger (`V1` + `V3`) |
| `predictions` | `id PK`, `UNIQUE (match_id, match_cycle, user_id, innings, over_number)`, `bucket`, `points_awarded`, `scored` | Over predictions; leaderboard computed dynamically from this table |
| `chat_messages` | `id PK`, `match_id FK`, `user_id FK`, `user_name`, `text (300)`, `created_at` | Moderated fan chat (indexed `(match_id, created_at DESC)`) |
| `innings_summaries` | `id PK`, `UNIQUE (match_id, match_cycle, innings)`, `highlights_json` | Cached G2 AI innings summaries |
| `match_highlights` | `id PK`, `UNIQUE (match_id, match_cycle, seq, highlight_type)`, `highlight_type`, `batter_name`, `bowler_name`, `wicket_type`, `runs`, `description` | Stored milestones, wickets, catch-outs, boundaries (`V6`) |
| `upcoming_matches`, `live_matches`, `completed_matches` | `match_id PK FK ON DELETE CASCADE`, status-specific snapshot & timestamp indexes | Fast paginated Dashboard tabs (`V5`) |
| `leagues`, `league_standings` | `leagues.id PK`, `format` (`T20`/`ODI`/`WTC`/`CUSTOM`), points rules, `completed_at`; `PK (league_id, team_name)`, `matches_played`, `won`, `lost`, `tied`, `drawn`, `nr`, `points`, `pct` | Points tables & 1-year retention (`V7`) |

## 4. Key Trade-Offs

| Decision | Benefit | Trade-Off |
|---|---|---|
| **Raw `TextWebSocketHandler` instead of STOMP/SockJS** | Direct `/ws?matchId=&since=` contract, minimal overhead, easy automated load testing | No built-in broker topics or fallback transports |
| **DB-first (`AFTER_COMMIT`) + bounded RAM `BallReplayCache`** | Zero inconsistency between DB replay and live WS; fast reconnects without hitting Supabase | Single-node RAM cache only; multi-node requires `REDIS_ENABLED=true` (or shared Redis replay cache) |
| **Batch `MatchService.toMatchDtos(...)`** | Drops `GET /api/matches` from ~45–50 sequential Supabase queries (`9.6 s`) to **2 batch queries** (`~1.5 s`) | Slightly larger single query payload for active `demo` cycles (mitigated by cycle pruning) |
| **Public read `GET` endpoints + `/ws`, JWT on all writes/AI/admin** | Matches required contract, incognito viewing, and browser WS constraints (no custom Bearer header) | Read endpoints can be scraped without rate limits (no private user data is exposed) |
| **No separate `leaderboard` table** | Eliminates stale/out-of-sync aggregates; always matches `predictions` | Aggregates on read (fine at hackathon scale; materialize if a match gets millions of predictions) |
| **2-layer chat moderation (regex + LLM fail-open)** | Free `0 ms` profanity/obfuscation blocking + contextual harassment blocking via Gemini | LLM timeouts/429s fail open after passing regex; occasional `4–6.5 s` spikes near `7 s` client timeout |
| **Server-side `MatchFactsSnapshot` + pre-computed `topScorer`/`bestBowler`** | Stops AI hallucinations and tie-breaking refusals; ignores spoofed client context | No post-generation regex number verifier yet |
| **2-innings match model with `1–500` overs & `DRAW`** | Supports T20, ODI, and Test-length single-innings-each matches without schema bloat | Full 4-innings Test cricket (declarations, follow-on) is not modeled |
| **Frontend `Option B` lazy leaderboard + skipped completed chat/predictions** | Saves redundant Supabase queries on finished matches | Requires backend `409` on `POST /chat` (implemented) to enforce closure |
| **Nightly `cleanupExpiredLeagues()` (`@Scheduled`)** | Reclaims Supabase 500 MB free tier (leagues > 1 yr, `demo` cycles `< current - 1`) | Cron skips on days Render free tier sleeps at 03:00 UTC; `demo` `chat_messages` not pruned yet |

## 5. Scaling to 100,000 Fans

**What breaks first:**
1. Single Render free-tier JVM (`512 MB` RAM) hits WebSocket memory/FD limits.
2. `DB_POOL_SIZE: 5` saturates during reconnect bursts or heavy `GET /stats` reads.

**Upgrade path:**
1. Horizontal backend instances behind a load balancer with `REDIS_ENABLED=true` (already implemented via `RedisRealtimeEventBus`, `RedisEventSubscriber`, and Redis distributed simulator lock).
2. Move `BallReplayCache` to Redis Streams/Sorted Sets so any instance serves reconnect replays without touching PostgreSQL.
3. Add PgBouncer + read replicas + short CDN/Redis caching on `GET /api/matches`, `/stats`, and `/leaderboard`.
4. Offload chat moderation/AI jobs to a queue and enforce edge rate limiting.
