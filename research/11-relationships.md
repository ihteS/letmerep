# 11 / Relationship and permission design

**A trainer is the receiving user on a live directed relationship.** Anu → Dev and Dev → Mira are independent. Dev can train, log food, review Anu and receive feedback from Mira. Mira has no path to Anu. Mutual coaching is possible through two independent requests. Each person has at most one active trainer in A and may review many others. This is an MVP simplification for comprehension and support. The database permits expansion by relaxing one partial unique index.

## Lifecycle

1. A searchable user may publish a short description and turn on requests. Exact handle avoids broad scraping. Label all experience self-reported. Later allow optional issuer, specialization, certificate expiry and professional history on the same profile. Verify with issuing bodies before a narrowly worded badge, track renewal and revocation, keep evidence private. No professional status inferred from a link.
2. Client creates a pending request. The intended reviewer accepts or rejects. Client may cancel. Expire after seven days. Check self, blocks, active users, existing pairs, current request settings and primary limit at write time. On acceptance lock the client row and request, insert an active relationship referencing both Users, close other pending outgoing requests and generate generic notices. All data scopes start off.
3. Only the client may grant or widen. Require recent authentication for increases, explicit confirmation after preview, current policy version and an active link. Default data window begins now. Optional earlier date requires a separate preview. Suggest a 30-day access expiry with clear renewal. Reject future lower boundaries, expired upper bounds and unrecognized fields. No implied scope hierarchy. A convenience bundle later may preselect visible toggles, never silently grant new scopes.
4. Either side ends the link. In one transaction set terminated_at, disable every grant, append events, increment policy version, remove pending notifications and invalidate report work. Reconnecting requires a new request and new choices. Switching trainers never transfers grants. Block ends both directions, friendship and pending invites. Unblock restores nothing.

## Projection contract

Progress requests take exactly one scope and a bounded date range. Check every source fact against dataFrom and the current server time. Clip boundary days at the precise instant. Exclude imprecise dates that might predate the grant. Rebuild aggregates solely from eligible facts. Exclude earlier PR comparisons, hidden denominators and totals that can reveal prior history. Rows below are the whole allowlist, with nullable fields omitted. Never serialize an ORM entity.

|Scope|Allowed row fields|What to withhold or explain|
|---|---|---|
|workouts|day, routine display label if curated, variations and completed sets with reps, kg or duration|No notes, place, attendance summary, records or body measures. Individual sets may reveal performance.|
|performance|day, curated variation, kind, value, unit, loadKg if relevant, estimated|Window bests and progression only, no underlying session link, mass ratios or lifetime data outside grant.|
|meals|day, category, selected food description, quantity, unit, optional consumption time|No nutrient properties or totals. Portions can permit outside estimates. Warn before granting.|
|nutrition|day, kcal, proteinG, carbG, fatG, fibreG, incompleteKeys|No item names, times, recipe references or body targets.|
|weight|day, kg|No height, BMI, loss badge or derived ratio.|
|measurements|day, kind, value, unit for allowed nonweight kinds|A supports height only. New measurement types default closed pending approval.|
|rankings|period, category, score, version, provisional|A exposes only consistency over fully permitted weeks. Never comparison cohort details, peers or underlying days.|
|activity|weekStart, loggedDays, sessions|No exercises, load, foods, timestamps or last online indicators.|
|photos later|Individually authorized asset references only|Separate grant and asset selection, never part of a bundle. Scope rejected in A.|

A client may permit a trend while withholding raw entries. If a result necessarily exposes a hidden property, provide a less detailed alternative or require an additional explicit grant. Do not promise to prevent a viewer from inferring performance from sets. Exclude custom free text and arbitrary labels unless specifically previewed. Workouts with private custom variations use “Custom exercise” and no user-entered notes.

## Request invariant

For reviewer R and relationship L, derive C from L on the server. Allow only if R is the named reviewer, both users are active, neither has blocked the other, L is active, the exact grant exists and is enabled and unexpired, every fact belongs to C, the period is permitted and the fields match the projection. Authentication, billing, social shares and admin grants cannot replace any predicate. Apply this to list counts, details, summaries, reports, cache reads, background work and deep links.

Use the primary database. Lock the link for a consistent read, revalidate active status and policy version immediately before response, and order writes with the same lock. Deny on uncertainty. Revocation prevents subsequent reads after commit. Responses already delivered or in transit cannot be recalled. Keep review panels in memory with a maximum 30-second online lease, clear on failed renewal, background, account change and disconnect. Bind paging cursors to viewer, link, scope, window and policy version. A roster requires only the link but includes no progress. An expired scope drops out of the roster.

Friend access is independent. End-of-coaching confirmation lists residual friend shares. No implicit forwarding, export, attachments, client edits or private health push. A client should know that screenshots and recollection cannot be withdrawn.

## Collaboration releases

A supports in-app lifecycle notifications and read-only panels. B can add one comment thread scoped to a workout, disable replies on revoke and hide previously visible source content. Client notes should default to shared, clearly attributed feedback. Defer private reviewer notes until ownership, correction and deletion rules are settled. Plans are proposals with a frozen revision, due dates and explicit client acceptance. They never edit completed records. Preserve accepted client-owned copies without giving the former reviewer continued access. Nutrition targets need scope, qualification and safety review. Defer full messaging, read receipts, media and progress reports until moderation and data handling are funded.
