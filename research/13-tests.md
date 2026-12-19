# 13 / Test strategy and release gates

This is the test plan for implementation. No application exists yet. Use synthetic, reproducible fixtures and separate provider test projects. Every relationship regression must run in CI against the actual PostgreSQL policies and HTTP boundary. A mock UI is insufficient.

## Deterministic acceptance suite

Actors A, B, C, D, E are ordinary Users. A and D independently ask B to coach them. B asks C. E is unrelated. A shares performance with B, D shares nutrition with B, B shares workouts with C. A and B can also be friends. Reset state for each test.

|Case|Action|Required result|
|---|---|---|
|P01 Unrelated|B substitutes E’s relationship, measurement or meal ID on every detail and list route|404, no existence, counts or private content. Denial audit contains no values.|
|P02 Pending|Reviewer attempts progress before acceptance, after rejection, cancellation and expiry|No roster or data access. Only addressee can accept once.|
|P03 Empty|Accept A → B with all toggles off|Card only, valid progress request returns 403.|
|P04 Least privilege|Grant performance. Ask for all other scopes and include unknown expansion keys|Only allowlisted performance fields. Other valid scopes 403, unexpected input 422.|
|P05 Revocation|A disables performance during paging. B retries same URL and cursor and uses old token.|New reads denied after commit, pending jobs invalidated, online UI clears by lease expiry.|
|P06 Termination|Either side ends link, then reconnects|Roster entry disappears, old ID concealed, new ID starts closed.|
|P07 Simultaneous roles|C attempts to read A through B. B opens own history after viewing D.|No transitive access. Own history contains B alone. No role switch.|
|P08 Many clients|B switches from A to D mid-request. Response arrives late.|Drop stale response. D never inherits performance and A never inherits nutrition.|
|P09 Different privacy|A hides search, D allows it. Compare exact handle, friendship, invitation and reviewer reads.|Search respects settings. Existing grant remains scoped. Friendship confers nothing by itself.|
|P10 Races|Two reviewers concurrently accept requests from A, client concurrently narrows an old grant.|One active link, loser 409. Stale widening fails 412. Revocation remains available.|
|P11 Expiry and time|Test start instant, one second before, expiry instant, unknown meal time and mixed weekly aggregate.|Inclusive lower bound, exclusive expiry. No partial-day leakage, no out-of-window aggregates or PR baselines.|
|P12 Independent paths|End coaching while friends. Then block while both paths exist.|Only separately granted friend cards survive ending. Block closes all paths. Unblock restores none.|
|P13 Secondary copies|Open notification, export, report, cache, background job and deep link after revoke.|No inherited client payload. Stale review cursor fails. No health values in traces or snapshots.|
|P14 Deletion|Close A, restore a backup to isolation and reconnect an old device.|Ledger reapplied before serving, no reappearance, no impact on D’s own logs.|
|P15 Administrator|Give E moderation only and try to read a diary or assign additional privileges.|No bypass. Missing capability, purpose or MFA denies admin action.|

Generate every combination of eight MVP toggles (256 masks) for a single active pair, test each of eight projections independently and compare exact returned keys. Also test expired, terminated and blocked variants, client attempts to grant on another link and reviewer self-grants. Test direct private-table denial and reused pooled connections. Never use real user credentials or production histories.

## Other layers

|Layer|Representative assertions|
|---|---|
|Unit and property|60 × 5 gives 70 estimated, 1 rep stays observed, 9 reps no estimate. Cap 2/3, 3/3, 5/3, 1/3 to 75. Ties preserve first. Test percentiles with 199 vs 200 peers. Check lb round-trip, drop exclusions and exact-load rep ties.|
|Nutrition|200 g of the example pot gives 300 kcal and 15 g protein. Change yield, old log stays fixed. Missing fibre stays null. Reject mismatched serving and duplicate meal retry.|
|Integration and database|Fresh migration and upgrade from last release, one owner per child, cyclic recipe rejection, rollback after failed jobs, stable cursor under concurrent writes, PR repair after backfill, export/purge reconciliation.|
|API and identity|OpenAPI compatibility, wrong audience/expired session, generic recovery response, rate limits, replayed key with altered content, missing If-Match, pagination, server error redaction.|
|Mobile|Budget Android device, screen reader and large text. Airplane mode, force stop after checkmark, timezone change, background timer, duplicate finish, second device conflict and app update with pending writes.|
|Performance|Synthetic 1,000 accounts and 50 concurrent trainees. Replay 20 requests/sec for 15 minutes, then a 3× burst. Proposed p95 under 100 ms local commit and under 500 ms for bounded API reads excluding radio delay. 95% of derived rebuilds under 60 s. Inspect plans and queue depth.|
|Security and recovery|Dependency and secret checks, consent and data flow review, authorized staging assessment, backup restoration, key rotation, processor outage and incident tabletop. No identifiable client data in error reporting.|

**Release conditions.** All permission cases green, no known critical or high confidentiality or data-loss issues, restore rehearsal completed, no lost confirmed writes in crash suite, rollback compatible with the previous mobile version, and pilot disclosure comprehension retested. Pilot target RPO 24 hours and RTO four hours only if accepted and demonstrated. Daily backups can lose a day. Add continuous recovery before widening if unacceptable. Record evidence, owner and retest date for each exception.
