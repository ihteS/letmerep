# 14 / Delivery roadmap

Plan **20 weeks to a closed Android pilot**, then four weeks to observe retention. This assumes two full-time experienced engineers, about 200 gross engineering days over 20 weeks, plus part-time product design, independent QA, nutrition and privacy review. The §05 estimate uses 124–175 engineering days. Reserve the balance for discovery, support and integration. Budget 18–24 weeks as a planning range depending on recovery, vendor approvals and catalogue readiness. A single engineer should plan roughly 32–44 weeks with the same independent reviews. These are estimates, not vendor commitments.

|Phase and window|Work and dependencies|Deliverable|Primary risk|Tests and completion condition|
|---|---|---|---|---|
|1 Research and specification · W1–2|Use this blueprint, run interviews, audit food rights, define protocol and privacy language|Scope, prototype, evidence and rights register|Unproven willingness to switch|Observe repeat sessions and sharing comprehension. Record open assumptions and approved catalogue path.|
|2 Database and backend · W2–4|From consent map, define API schemas, SQL migrations, ownership policies, outbox and CI|Deployable empty environment, generated client and fixtures|Policy bypass, migration lock|Rebuild, rollback rehearsal and cross-owner denials pass.|
|3 Auth and profiles · W4–5|After subject contract, configure SMTP, registration, verified sessions, preferences and basic rights UI|Two ordinary test Users, no account roles|Email delivery and stale tokens|Recovery, logout, disabled account, handle collisions and opt-in search pass.|
|4 Workout core · W5–9|From exercise schema, build encrypted local draft, routine, timer, sync, history and PR repair|Offline workout through server confirmation|Lost sets or duplicate writes|Replay, crash, edit, timer and two-device conflict suite green.|
|5 Nutrition and measurements · W6–10|Parallel after common storage contract, import approved starter rows and build daily totals, saved meals, weight and height|Reviewed catalogue and immutable snapshots|Food rights and ambiguous portions|Reference calculations and correction tests pass for every seed item. No unapproved rows.|
|6 Scores and analytics · W9–11|After stable training facts, implement weekly goals, versioning and typed performance projections|Reproducible progress cards|Misleading estimates and boundary dates|All worked examples pass. Missing effort and paused weeks display correctly.|
|7 Social · W11–13|Identity plus scores, requests, minimal profile, block/report, mutual bench board|Two-sided private comparison|Discoverability and unintended sharing|Unshared fields absent, removal and tie cases pass.|
|8 Coaching · W12–15|Build on policy fixtures from W2, add state machine, grants, roster and scoped cards|End-to-end A → B → C demonstration|Transitive disclosure and races|All P01–P15 and mask suite pass, including direct backend tests.|
|9 Usability · W15–17|Across modules, refine keypad, navigation, empty states, consent preview and accessibility|Usability-tested beta candidate|Scope creep and misunderstood access|Hit §10 interaction goals or reduce UI. Repeat sharing test with no critical misconception.|
|10 Hardening and rollout · W17–20|Integrate deletion, export, monitoring, restore, app policy materials, incident process and staged distribution|Signed internal build, release dossier and rollback plan|Data loss, external review delays|Pass §13 gates, verify store declarations and smoke-test on five internal accounts before pilot.|

## Work split and sequencing

Engineer 1 owns API, policies and migrations. Engineer 2 owns app shell, offline queue and logging. Both agree on the first session contract and the no-grants fixture in week two. Use generated fixtures for parallel screens. After training sync is stable, one can own nutrition end-to-end while the other finishes training analytics. Test permission projections before building a real roster. Nutrition review and mail production access start in week one. Independent QA runs each weekly increment.

Deploy additive schema changes first, then backwards-compatible API, then signed client. Gate sharing and boards independently. On authorization incidents disable shared reads centrally while keeping private logging operational. Never rely on an emergency mobile update. Rehearse worker replay and restore before opening invites.

Weeks 21–24 measure the cohort in §01. If offline integrity or consent comprehension fails, pause expansion. If personal logging retains users but reviewers seldom return, run interviews about weekly needs before funding plans. A public Android release and iOS launch each require separate capacity, policy and store review.
