# WHAT I WOULD BUILD FIRST IF I WERE DEVELOPING THIS APPLICATION TODAY

**Build the smallest complete loop first.** A logs two sessions without connectivity, returns online, sees a corrected record and grants B access to that result. B can read only the permitted projection. A revokes it. B’s next request fails. B can still train and have a separate coach. Demonstrate this with synthetic users before inviting anyone to share real data.

## Decisions to lock

|Decision|Implementation instruction|
|---|---|
|Platform|Android first, React Native and Expo development builds, TypeScript, Expo Router, TanStack Query, expo-sqlite with SQLCipher and SecureStore.|
|Backend|NestJS, Fastify, Node LTS, REST /v1, OpenAPI, Kysely and pg. SQL migrations. One API plus a database-backed worker.|
|Hosting|AWS Lightsail Mumbai with Caddy and containers. Supabase Pro Mumbai for PostgreSQL and Auth, SES for verification, private export storage only. No external AI calls.|
|Identity|One User keyed by the auth subject. Optional profile information, directional relationships and exact permission grants. No role conversion. One active reviewer per client, unrestricted number of consenting clients per reviewer.|
|Training|Canonical variations, repeat and named routines, local draft, timer, typed sets, append-only revisions, repaired records and owner history.|
|Food and body|Small reviewed catalogue using cleared USDA ingredients and original weighed recipes, private food, saved meals, times, daily totals, weight and height.|
|Initial score|Four closed planned weeks, mean of capped weekly logged-day fractions × 100. Provisional until four eligible weeks. Private matched records, optional qualified Epley estimates and a mutual friend paused-bench five-rep board. No universal rank.|
|Social and review|Exact handle, friend requests, mutual metric grants, in-app inbox, block and report. Separate reviewer request, empty acceptance, client-selected scopes, preview and revocation.|
|Release|Private adult beta. Pass data integrity, restore, comprehension and authorization gates before rollout.|

## Migration and implementation order

1. Start with §08 users, profiles, preferences, privacy_settings, consent_events, session_controls, audit_events, admin_grants, privacy_requests, idempotency, changes and jobs. Establish owner isolation, clock, fixture users, account closure and migration tests. Configure a separate test project.
2. Add blocks, reports, trainer_requests, relationships, permissions, permission_events and notifications. Write the no-grants and multi-client fixtures before the dashboard. Prove that no direct protected read succeeds without the proper context.
3. Add exercise_categories, exercises, exercise_versions, templates, template_moves, sessions, session_revisions, session_moves and sets. Ship one offline paused-bench repeat path internally. Implement the rest of the set types only after kill, retry and edit tests pass.
4. Add measurements, weekly_goals, score_categories, algorithms, scores, score_inputs and pr_events. Seed the algorithm versions. Prove the 60 × 5 example, consistency example and history correction. Expose the performance-only review path and demonstrate revocation.
5. Add food_sources, foods, food_versions, food_aliases, portions, recipe_lines, meals, meal_revisions, meal_lines, saved_meals and saved_lines. Build repeat breakfast through corrected daily totals. Keep permissions for unimplemented data categories closed.
6. Add friend_requests, friendships and friend_shares. Build mutual comparison and finish the remaining projection controls, roster and privacy dashboard. Skip every later table marked + in §08. Finish end-to-end export, deletion, conflict handling and incident drills.
7. Run §13 with production-like policies, then the §01 pilot. Set the next quarter’s priorities using measured retention, correction time and reviewer return.

**Explicitly postpone** public percentiles, global feeds, paid plans, athlete labels, barcode contracts, detailed meal automation, credentials, media, full messaging, plan assignment, multiple active reviewers, wearables and AI. The first release succeeds if a person trusts the diary enough to return and can explain exactly what another user can see.
