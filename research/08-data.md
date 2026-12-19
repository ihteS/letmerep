# 08 / Relational blueprint and ER diagram

Logical PostgreSQL specification, not executable DDL. Default tables are A. A plus sign before a name marks a later table. Columns marked later may be omitted until needed.

~~~
 Auth subject 1──1 Users 1──1 Profile, Preferences, Privacy
                    │  ├──< Measurement revisions
                    │  ├──< Templates ──< Template moves
                    │  ├──< Sessions ──< Revisions ──< Moves ──< Sets
                    │  │                               │         └──< PR events
                    │  │                     Exercise version >── Category
                    │  ├──< Meals ──< Meal revisions ──< Lines >── Food version
                    │  │                                               │
                    │  ├──< Saved meals ──< Saved lines ───────────────┘
                    │  ├──< Scores >── Algorithm >── Score category
                    │  │      └──< Rank history >── Cohort snapshot
                    │  └──< Notifications, consents, requests
                    │
 Users as sender ───┴──< Friend requests >──── Users as recipient
 Users as low id ──────< Friendships >──────── Users as high id
 Users as client ──────< Coaching requests >── Users as reviewer
                               │ 0..1
                          Relationship
                               ├──< Grants ──< Grant events
                               ├──< Access events
                               └──< Notes and plans (later)
~~~

## Reading the tables

Each table has id UUID primary key and created_at timestamptz unless **PK** replaces id. U means FK to users.id. An arrow is an FK to the named table’s id unless specified. Every primary or unique constraint creates its own index. ! denotes an additional unique key, ? nullable. User and lookup IDs are UUIDs. Names, codes, controlled enums, hashes and encrypted references are text with constraints. Dates are civil dates, times ending in _at are timestamptz, timezones are IANA names. Flags are booleans, counts and positions integers, sequences bigint, quantities and nutrients numeric(14,4), mass integer grams, distances integer millimetres. Scores use numeric(16,6). Mutable aggregates carry version bigint and updated_at. Default deny direct access. Apply server owner policy through parent FKs, including nested writes.

## Identity and governance

|Table|Columns and constraints|
|---|---|
|users|id also FK to auth.users.id, status, adult_confirmed_at, onboarding_completed_at?, closed_at?. No type or trainer role. Disable first, unlink auth last.|
|profiles|PK user U, handle, display_name, bio?, coaching_description?, years_experience?, open_to_requests. !lower(handle) with normalized restricted alphabet.|
|preferences|PK user U, timezone, locale, display_units, rest_seconds, pending_timezone?, comparison_age_band?, age_band_as_of?, comparison_category?, training_months?. Optional comparison fields deferred to C.|
|privacy_settings|PK user U, searchable, allow_friend_requests, allow_trainer_requests, allow_alerts, research_opt_in. All off by default.|
|+qualifications|user U, issuer, title, expires_on?, evidence_key?, verification_state, checked_at?. Evidence private.|
|+specializations and +profile_specializations|specializations(name unique). Join PK (user U, specialty → specializations).|
|admin_grants|user U, capability, issued_by U, expires_at, revoked_at?, case_ref. No self-grant. Bootstrap through audited deployment.|
|consent_events|user U, purpose, notice_version, locale, action, effective_at, receipt_hash. Append-only while lawfully retained.|
|measurements|owner U, observation_uuid, revision, kind, value, unit, method, measured_at, supersedes? → measurements, voided. !(owner,observation_uuid,revision). One latest head per observation.|
|weekly_goals|owner U, monday, timezone, target_days, paused, decided_at. !(owner,monday). Target 1–7. Materialize future default from prior selection, freeze at week start.|
|privacy_requests|user U, kind, state, requested_at, due_at, resolved_at?, encrypted_object_key?, expires_at?, hold_code?, encrypted_message? for grievances.|
|reports|reporter U, subject U, category, state, case_ref unique, assigned_to? U, resolution?. Restricted reason codes only.|
|audit_events|actor? U, subject? U, relationship? → relationships, action, scope?, decision, policy_version?, request_id, at_time. No raw values. Partition by time if needed.|

## Training

|Table|Columns and constraints|
|---|---|
|exercise_categories|code unique, name|
|exercises|owner? U (null curated), category → exercise_categories, canonical_name, archived_at?. Custom owner required for user writes.|
|exercise_versions|exercise → exercises, revision, label, protocol_code, equipment, load_basis, tracking_mode, rom_rule, assistance_rule, estimate_allowed, board_allowed. !(exercise,revision). Immutable.|
|+muscles and +exercise_muscles|muscles(code unique). Join PK (variation → exercise_versions, muscle → muscles), contribution primary or secondary.|
|templates|owner U, title, revision, series_uuid, archived_at?. !(owner,series_uuid,revision).|
|template_moves|template → templates, variation → exercise_versions, position, group_no?, target_sets, target_reps?, target_g?, rest_seconds?. !(template,position).|
|sessions|owner U, template? → templates, current_rev, deleted_at?. (id,current_rev) linked to corresponding revision through deferred composite FK.|
|session_revisions|session → sessions, revision, state, started_at, ended_at?, source_zone, local_day, reporting_day, source, reason?, recorded_at. !(session,revision).|
|session_moves|revision → session_revisions, variation → exercise_versions, position, group_no?, device_label?, side?. !(revision,position).|
|sets|move → session_moves, stable_uuid, position, kind, parent? → sets, reps?, load_g?, added_g?, assistance_g?, original_value?, original_unit?, seconds?, distance_mm?, rir?, completed_at?, actual_rest_s?, outcome. !(move,position), !(move,stable_uuid).|
|pr_events|owner U, variation → exercise_versions, kind, bucket_key, set_id → sets, value, unit, achieved_at, algorithm → algorithms, invalidated_at?. !(set_id,kind,bucket_key,algorithm).|

Validate that a parent drop belongs to the same occurrence and precedes it. Completed sets require valid typed fields, nonnegative load and positive duration or reps according to mode. RIR is optional integer 0–10, meaning estimated repetitions in reserve. One occurrence per side when unilateral. Deleting a source removes its dependent PR and recomputes successors. No global PR flag on a mutable set.

## Nutrition

|Table|Columns and constraints|
|---|---|
|food_sources|name, edition, license_ref, allowed_uses, territory, expires_at?, retrieved_at. !(name,edition).|
|foods|owner? U, title, brand?, state, gtin?, archived_at?. Public rows require approved source. GTIN is text preserving leading zeros.|
|food_aliases|food → foods, locale, normalized_term. !(food,locale,normalized_term).|
|food_versions|food → foods, revision, source → food_sources, external_key?, basis_qty, basis_unit, quality, energy_kcal?, protein_g?, carb_g?, fat_g?, fibre_g?, cooked_yield_g?. !(food,revision).|
|portions|food_version → food_versions, label, grams, method. !(food_version,label).|
|recipe_lines|recipe → food_versions, ingredient → food_versions, position, edible_g, retained_fraction?. !(recipe,position). Enforce acyclic graph. Curator only in A.|
|meals|owner U, current_rev, deleted_at?. Deferred head FK as for sessions.|
|meal_revisions|meal → meals, revision, category, local_day, zone, consumed_at?, precision, recorded_at. !(meal,revision).|
|meal_lines|revision → meal_revisions, position, food_version → food_versions, portion? → portions, quantity, unit, grams?, kcal?, protein_g?, carb_g?, fat_g?, fibre_g?, estimate_kind. !(revision,position).|
|saved_meals|owner U, title, series_uuid, revision, archived_at?. !(owner,series_uuid,revision).|
|saved_lines|saved → saved_meals, position, food_version → food_versions, portion? → portions, quantity, unit. !(saved,position).|

Nutrition snapshots are a deliberate duplication for reproducibility and audit. Server calculates from pinned source revisions and positive quantities. All unknown nutrient values are null. Require at least one nutrient for a new custom food. An archived personal food used in history remains accessible only to its owner until erased.

## People and delegation

|Table|Columns and constraints|
|---|---|
|friend_requests|sender U, recipient U, status, decided_at?, expires_at. One pending per unordered pair.|
|friendships|low_user U, high_user U, request → friend_requests unique, ended_at?. Require low_user < high_user. One live pair.|
|friend_shares|friendship → friendships, owner U, metric, protocol? → exercise_versions, from_at, revoked_at?. Recipient is the opposite endpoint. Unique active owner/edge/metric/protocol including null.|
|blocks|blocker U, blocked U, ended_at?. Unique live pair per direction.|
|+follows|follower U, publisher U, state, ended_at?. Unique live pair.|
|trainer_requests|client_user_id U, trainer_user_id U, status, expires_at, decided_at?. One pending per directed pair.|
|relationships|request → trainer_requests unique, client_user_id U, trainer_user_id U, status, accepted_at, terminated_at?, ended_by? U, policy_version. Composite FK (request,client,trainer) to matching unique request tuple.|
|permissions|relationship → relationships, scope, is_granted, data_from?, granted_at?, expires_at?, revoked_at?, updated_by U. !(relationship,scope). Actor must be client.|
|permission_events|permission → permissions, actor U, action, effective_at, data_from?, expires_at?, policy_version, notice_version. Append only.|
|+client_notes|relationship → relationships, author U, visibility, scope, ciphertext, deleted_at?. Bind note subject to originating grant.|
|+plans|relationship → relationships, kind, series_uuid, revision, authored_by U, status, accepted_at?, valid_from, valid_to?. !(relationship,series_uuid,revision).|
|+workout_plans and +nutrition_plans|Each PK plan → plans. Workout subtype has schedule_zone. Nutrition subtype has energy_kcal?, protein_g?, carb_g?, fat_g?, fibre_g?. Exactly one subtype per kind.|
|+assignments|plan → workout_plans.plan, template → templates, due_at, state, completed_session? → sessions. Freeze template revision. Recipient accepts a scoped copy.|
|notifications|recipient U, kind, opaque_event_id, dedupe_key, read_at?, expires_at?. !(recipient,dedupe_key). Resolve content under current policy.|

Reject self-edges on every pair. Active relationship requires acceptance and null termination. Terminal states cannot be reopened. A partial unique index on client_user_id for active rows enforces the one-active-reviewer pilot. Keep a second partial unique index for the active ordered pair. Later remove the first, add optional primary designation and a unique active primary per client. No global trainer flag or recursive graph traversal.

## Analysis, competitions and operations

|Table|Columns and constraints|
|---|---|
|score_categories|code unique, unit, higher_is_better. Include consistency, load, rep count and estimate.|
|algorithms|category → score_categories, version_label, formula_ref, config_json, checksum, effective_at, retired_at?. !(category,version_label). Immutable parameters.|
|scores|owner U, algorithm → algorithms, window_start, window_end, computed_at, variation? → exercise_versions, value?, state, input_digest, supersedes? → scores. Unique computation per owner, algorithm, window, variation and input digest with nulls equal.|
|score_inputs|score → scores, position, measurement? → measurements, set_id? → sets, session_revision? → session_revisions, goal? → weekly_goals, frozen_value?, unit?. !(score,position). Exactly one source per input.|
|+cohorts|algorithm → algorithms, variation → exercise_versions, period_end, rule_hash, age_band, mass_band, comparison_category, verification, n, distribution_ref. Unique versioned stratum and date.|
|+cohort_members|PK (cohort → cohorts, owner U), qualifying_score → scores, consent → consent_events, eligible_at. Private only.|
|+rank_history|owner U, score → scores, cohort → cohorts, n_others, below_count, equal_count, percentile, computed_at, withdrawn_at?. !(score,cohort).|
|+groups and +group_members|groups(owner U, title, visibility). Membership PK (group_id → groups, member U), state, joined_at, left_at?.|
|+challenges|creator U, group_id? → groups, algorithm → algorithms, rules_revision, starts_at, ends_at, zone, visibility, state.|
|+challenge_entries|PK (challenge → challenges, participant U), joined_at, withdrawn_at?.|
|+leaderboards|challenge → challenges, algorithm → algorithms, snapshot_at, expires_at. !(challenge,snapshot_at).|
|+leaderboard_rows|PK (board → leaderboards, owner U), score → scores, rank, state. Verify entry membership and live audience on read.|
|idempotency|PK (actor U, operation_key), route, request_hash, result_ref, status, expires_at. No shared result bodies.|
|changes|seq bigint unique, owner U, resource_kind, resource_uuid, revision, deleted, changed_at. Transactional feed.|
|jobs|kind, aggregate_uuid, input_version, state, available_at, lease_until?, attempts, dedupe_key unique. References reloaded under policy.|
|session_controls|PK provider_session UUID, owner U, revoked_at?, expires_at, reauthenticated_at?. Deny absent session registration.|

A friend board in A is an on-demand query filtered to the viewer. It has no reusable global audience. Use a view for current PRs over valid history. Snapshot once for historical ranks. Recompute current results independently. A fixed score retains the exact mass observation, session revision, civil week, cohort rules and algorithm used. A corrected historical result supersedes an old one and is visibly marked. Never recompute history with today’s demographics.

## Physical design and lifetime

- B-tree indexes on every referencing FK used for joins or cascades. Add measurements(owner,kind,measured_at desc), sessions(owner,deleted_at), session_revisions(local_day,session), meal_revisions(local_day,meal), pr_events(owner,variation,kind,achieved_at desc) where valid, scores(owner,algorithm,window_end desc) and changes(owner,seq). Test actual plans for owner/date joins. Denormalize a current owner-day read view only after measuring.
- Add relationships(trainer_user_id,status,client_user_id), requests by recipient/status/created_at, live block reverse lookup, unread notifications(recipient,created_at desc), audit_events(subject,at_time), and jobs(available_at) where ready. Use exact handle index and indexed normalized food aliases first, trigram only on measured need.
- Mostly third normal form. Resolve repeatable facts with join tables. Limit JSON to versioned scoring parameters. Duplicate relationship endpoints are constrained against the request. Preserve immutable revisions while needed, retaining ordinary superseded personal payloads only for a stated historical purpose. Keep only references and minimal receipts for operational deduplication. No permanent health data in job or audit rows.
- Use transaction locks for accept, block, grant, end and version-head updates. Enforce same owner or public variation across parent chains, not merely valid foreign keys. Never cascade one user deletion into someone else’s personal diary. Remove cross-user edges, dependent projections, snapshots and derived references, then purge or isolate by the retention schedule in section 12.
