# 05 / Release boundary

**A is a closed pilot.** A lifter can get value alone on day one. A second user makes an authorized review possible. Every row in A is required before opening that pilot. These are planning ranges for two experienced engineers, including basic tests. Person-days measure effort, not elapsed time. Complexity reflects uncertainty as well as size. See section 17 for individual B and C estimates.

|A scope in implementation order|Importance and complexity|Person-days|Dependency|Exit demonstration|
|---|---|---|---|---|
|Schema, migrations, build pipeline, auth policy and test fixtures|Critical, high|14–18|Consent and protocol inventory|Clean rebuild and deny-by-default checks|
|Verified email, handle, adult check, units, zone, privacy, sessions|Critical, medium|9–13|Identity provider and production mail|Recover account and revoke old session|
|Encrypted local store, draft recovery, idempotent sync|Critical, high|13–18|Session model and API contract|Airplane mode through restart and reconnect|
|Exercise catalogue, custom variations, repeat, named routine, timer and set tags|Critical, high|16–22|Sync contract|Finish three exercises without network|
|History, edit repair, load/rep PRs and qualified estimates|Critical, medium|9–13|Canonical units and revisions|Remove a PR and restore previous winner|
|Weight and height history|High, low|3–5|Profile and private sync|Correction preserves prior interpretation|
|Reviewed food list, search, private food, meal and saved copy, daily totals|High, high|14–20|Rights review, nutrient model|Repeat breakfast and modify one portion|
|Weekly consistency, private charts, basic friend comparison calculation|High, medium|7–10|Finalized logs and goal weeks|Reproduce examples, show insufficient data|
|Friends, mutual share, block/report, in-app inbox|High, medium|9–13|Relationship policy|Friend sees only a shared card|
|Request, accept, decline, revoke, terminate and contextual reviewer dashboard|Critical, high|15–21|Field projections and audit|Read only explicitly granted data|
|Export, deletion, admin case handling, restore drill and release hardening|Critical, high|15–22|All modules|Complete negative tests and staged rollout|

Total engineering estimate 124–175 person-days before external review, discovery and schedule contingency. A nutrition professional must separately curate the first catalogue. No paid tier in A. If budget contracts, reduce supported exercises, food count and chart variants before cutting permission checks or recovery.

## What moves out

- **B, immediate follow-up.** Prioritize whichever constraint the pilot exposes. Candidates include recipe yield builder, barcode with rights, pinned notes, supersets and splits, muscle summaries, progress comments, plan assignments, private groups and a richer reviewer workspace.
- **C, evidence or operations required.** Population ranks, multi-reviewer UX, public activity, marketplace, live messaging, photos, AI, watches and recovery products require data, moderation, safety review or reliable device integration.
- **Excluded by design.** Universal public scores, ranking body loss, selling access to client data, role upgrades that grant visibility, and exercise ads during a session.

A trainer can see only a selected subset of workouts, derived performance, meal entries, nutritional summaries, body mass, other measurements, consistency and activity. These are separate controls. Photos have no storage or read path in A. There is no plan editor, chat, automatic feed or anonymous global board.
