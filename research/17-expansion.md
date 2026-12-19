# 17 / Expansion portfolio

All estimates are indicative engineering person-days for a first useful increment after A. S is 2–5, M 6–12, L 13–25 and XL 26–50+. Complexity includes policy and operational risk. Efforts overlap and exclude external licenses, specialist review, moderation, translations and hardware. B1 is the first post-pilot shortlist, B2 follows demonstrated need. C requires additional evidence, a partner or new operating capability. Importance is user value for the target group.

|Feature and priority|Value and user decision|Complexity and cost|Dependency or release test|
|---|---|---|---|
|B1 Pinned technique notes|High, recall personal cues across routines|Low S|Private variation ID, no shared free text|
|B1 Supersets and splits|High, faster repeat on structured programs|Medium M|Grouped timer, template versioning and restoration|
|B1 Recipe yield builder and household portions|High, fewer corrections at dinner|Medium L|Licensed ingredients, yield review and batch recalculation|
|B1 Muscle distribution and progression|Medium, spot changing emphasis|Medium M|Reviewed muscle mapping, separate direct and indirect exposure|
|B1 Workout comments and feedback alerts|High for reviewers, avoid screenshots|Medium L|Per-workout permission, report, mute and revoke tests|
|B1 Monthly analysis and meal timing|Medium, see coverage and habits|Low M|Accurate timezone and missing-day semantics|
|B2 Barcode|High for packaged foods|Medium M plus provider|Benchmark 100 local packs for SKU accuracy, quantities and rights|
|B2 Workout plans, goals, schedules and assignments|High, reduce repeated planning|High L|Client acceptance, frozen copies and adherence definitions|
|B2 Scoped reports and shared client notes|High for larger rosters|High L|Grant-aware regeneration and expiry, no unrestricted attachments|
|B2 Private groups, weekly challenges and friend boards|Medium, supportive competition|High L|Invites, appeals, caps, rest and safety controls|
|B2 Milestones, streak pauses and badges|Medium, reinforce return|Low S|Measure sustained retention and pressure reports|
|B2 Android Health Connect|Medium, reduce duplicate activity input|High L|Per-type permission, attribution, deletion and [rate-aware delta sync](https://developer.android.com/health-and-fitness/health-connect/rate-limiting)|
|B2 iOS client and Apple Health|High for iPhone users|High XL|Device QA, store review, [HealthKit restrictions](https://developer.apple.com/documentation/healthkit/protecting-user-privacy?changes=_3_6) and separate consent|
|B2 Recovery check-in and sleep diary|Medium, contextualize hard sessions|Medium M|Subjective labels, opt-in and missingness. No readiness diagnosis.|
|B2 Training plateau flag|Medium, prompt a review|Medium M|Require several comparable sessions and stable protocol. Explain rule and permit dismissal.|
|B2 Rule-based plan suggestions|Medium, reduce blank-page friction|Medium M|Expert-reviewed templates, equipment and schedule filters|
|C Population percentiles and endurance boards|Potentially high, fairer comparisons|High XL|§03 validation, independent samples and appeals. Separate distance, terrain and device rules.|
|C Multiple simultaneous reviewers|Medium, different specialists|High L|Remove single-active constraint, pair-by-pair preview and collision tests|
|C Credential verification and discovery|Medium, more confidence in claims|High L plus issuer checks|Issuer agreements, renewals, appeals and evidence protection|
|C Nutrition plans and targets|High for some clients|High L plus clinical review|Scope and qualifications review, consent, safety boundaries|
|C Full messaging and private notes|Medium, keep context together|High XL plus moderation|Retention, ownership, report queue, abuse staffing and deletion|
|C Following, activity feed and PR alerts|Medium, encouragement|High L|Redaction, expiring audience grants, moderation, rate-limited push|
|C Gym communities and public competitions|Medium, organized events|High XL plus operations|Verification, disputes, reporting, location privacy and moderator tooling|
|C Circumferences and progress photo comparisons|Medium, private history|High L|Measurement-specific grants, protected asset pipeline, per-item consent|
|C Smartwatch logging|Medium, hands-free logging|High XL per platform|Native timer, dedupe, conflict resolution and real-device lab|
|C Other wearables and automatic sleep|Medium, reduce repeated input|High L per provider plus fees|Partner terms, timestamps, source priority and revoked imports|
|C Rest and recovery suggestions|Uncertain, adjust next session|High L|Prospective validation using subjective context. Avoid inference from missing sleep.|
|C Voice-assisted meals|Potentially high for mixed-language entry|High L plus inference|Test Hindi-English and regional dishes, require numeric confirmation|
|C Meal photos|Uncertain, reduce search effort|High XL plus inference|Dish candidates only, short retention and explicit confirmation of oil and portions|
|C AI training and plan adjustment|Uncertain, save editing time|High XL plus safety work|Beat rule-based defaults in an expert-rated evaluation, no automatic load changes|
|C AI nutrition insights|Uncertain, summarize logs|High L plus review|Use verified totals only, surface missing days, no diagnosis or unsafe restriction|
|C Reviewer summary draft|High if it saves review time|Medium L plus inference|First test deterministic summary. Supply only current granted facts with dates. Recheck on display.|

For imported records, use owner + source + external record ID + revision, honor updates and deletions, preserve source provenance and prevent writeback loops. Use device aggregate APIs where appropriate. Keep imports out of verified competition by default. Foreground and background quotas vary, so handle throttling and opt-out without data loss. Verify partner pricing and redistribution rights before procurement. No provider contract or AI spend is assumed in A.

For language or image features benchmark on consented, held-out examples from different regions, cuisine types, accents and devices. Measure time to confirmed entry, absolute nutrient error against weighed recipes, corrections, subgroup error and cost per accepted entry including retries. An image model that names dosa but misses ghee may increase confidence while reducing accuracy. Prefer a short clarification or manual input. Stop if the simpler flow is faster or materially safer.
