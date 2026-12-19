# 07 / System architecture

One trust boundary for application data. The mobile app is an untrusted client. Only the API and least-privileged jobs connect to private application tables.

~~~
 Android app                         Mumbai pilot
 ┌───────────────────────┐           ┌───────────────────────────────┐
 │ Today · Train · Meals │   HTTPS   │ Caddy → NestJS REST /v1       │
 │ Progress · People     ├──────────►│ Verify token + live session   │
 │                       │           │ Owner / relation / admin gate │
 │ Encrypted owner DB    │           │ Typed projections + audit     │
 │ Draft + sync outbox   │           └───────┬───────────┬───────────┘
 │ Online shared views   │                   │           │
 └───────────────────────┘            verify │           │ scoped SQL
                                             ▼           ▼
                                 ┌──────────────┐  ┌──────────────────┐
              SES mail ◄─────────┤Supabase Auth │  │ PostgreSQL       │
                                 │1 subject/user│  │ rows + policies  │
                                 └──────────────┘  │ revisions + jobs │
                                                   └────────┬─────────┘
                                                            │ lease
    Reviewed source files → validation → catalogue          ▼
                                         ┌────────────────────────────┐
      Private export storage ◄───────────┤ Worker · records · scoring │
      Optional push relay later ◄────────┤ deletion · export · inbox  │
                                         └────────────────────────────┘
~~~

## Module boundaries

Identity maps the verified subject to a User, holds consent and enforces blocks. Training owns exercise protocols, templates and session revisions. Nutrition owns licensed catalogue revisions and meal snapshots. Measurements owns body observations. Progress reads finalized facts, writes versioned derived data and exposes typed projections. People owns friendships and shares. Coaching owns requests, active links and grants. Safety owns reports, audit and privacy requests. Jobs pass identifiers and versions, never entire health payloads. Keep module calls in-process. Add a new service only after profiling or when a distinct control boundary demands it.

## Three critical paths

1. **Log a set offline.** Save local row and operation together. After reconnect, refresh session, push parent before child or submit one session aggregate. Server checks ownership, request key and base revision, validates a transaction and commits fact, change sequence and outbox together. Reply with canonical version. Pull changes from last opaque cursor, including tombstones. On version conflict show both drafts and allow deliberate merge. Never silently sum two edits. Restore by full snapshot on expired cursor, then rebase pending work.
2. **Finish a workout.** Server computes the immediate session summary transactionally, marks affected derived keys dirty and enqueues recomputation. Worker processes by owner and variation in time order, compares input revisions before publishing, and deduplicates events. Hide stale comparison scores during rebuild. Retry transient failures with exponential backoff and jitter. After five failures alert and park for replay. Poll on resume. Avoid repeating a notification after replay.
3. **Read a client.** A fresh API request obtains the current relationship and block state from the primary database within the read transaction, projects only explicitly allowed fields and time window, checks version before release and writes a minimal audit event. No shared rows in the owner sync stream. No shared results in disk, push payloads, CDN or general exports. A grant change atomically increments a policy version and invalidates visible review pages. Use short online leases as in section 11.

Only public catalogue editions may use shared HTTP caching with ETags. Owner history is local and encrypted. User-private, social and review APIs use private/no-store responses. Keep device clocks out of authorization. Recovery work, scheduled jobs and analytics must respect current user status and deletion state.
