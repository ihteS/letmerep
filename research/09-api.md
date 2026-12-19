# 09 / Initial HTTP contract

Version 1 covers A only. No routes for unshipped features. Paths are relative to /v1. Braces denote typed path parameters, UUID unless stated. The API owns authorization even when the app already checked it. Auth operations below are app-facing adapters to managed Supabase Auth. Disable public exposure of domain tables, require a registered live session and enforce onboarding on all protected APIs.

## Shared request and response rules

- JSON over TLS, camelCase, ISO 8601 timestamps with offset, UTC in responses, YYYY-MM-DD dates, IANA timezone, decimal quantities as strings, integer counts. Reject unknown keys. Never take actor, owner, status, computed totals or admin capabilities from a general patch. A field followed by ? may be omitted. Patch accepts a nonempty subset of listed keys. Allow null to clear optional values only.
- Every row gives method, path, purpose, auth, input, success data and extra errors. **Public** is unauthenticated and throttled. **Token** means verified bearer session before profile completion. **Self** is authenticated, active, onboarded and owner of every requested private resource. **User** is an active onboarded bearer with the additional rule shown. **Fresh** adds reauthentication in the last five minutes. **Admin** requires the indicated current capability, authorized purpose and MFA. **Refresh** and **Recovery** are single-purpose credentials. Fresh always requires an active bearer. Require step-up for first grant or widening access. No trainer token exists. Privileged users enroll through the [managed MFA flow](https://supabase.com/docs/reference/javascript/auth-mfa-enroll) before an administrator grant can be activated.
- GET inputs are query fields, DELETE uses path only unless shown. POST creates return 201, actions 200, asynchronous work 202, PUT and PATCH 200, DELETE 204 unless indicated. Success envelope {data, requestId, nextCursor?}. Page(T) means array of T with optional cursor, default 25, max 100. Sort by time then UUID descending except change sequence ascending and boards by result. Queries returning Page accept cursor? and limit?. Range = from?, to? local dates, inclusive, at most 92 days per dated query, defaults last 28 days. All outputs omit unlisted protected properties.
- Require Idempotency-Key UUID on authenticated mutations including deletes. Bind to actor, route, path and payload hash for 30 days. Authenticate, check ownership and current disclosure policy before replay. Same key with different content gives 409. A replay of a completed revocation can acknowledge a tombstone without exposing data. PUT creates with If-None-Match * and replaces with If-Match version. PATCH and destructive aggregate changes require If-Match. Accept/reject actions check the pending state atomically. Access removal through dedicated revoke/end routes is always allowed to authorized actors even with stale versions.
- Errors for every row include 400 malformed, 401 expired or missing credential on protected routes, 403 forbidden known action, 404 nonexistent or concealed target, 409 duplicate or lifecycle conflict, 412 stale version, 422 invalid field or range, 428 missing version precondition when required, 429 with Retry-After, 503 temporarily unavailable. An enum or unknown property is a field error (422). Return {error:{code,message,fields?,retryable},requestId}. Never echo raw sensitive inputs. Use the same concealed response for blocked, unrelated and nonexistent people. Retry network failures with same operation key. Show conflicts to the user. Auth secrets never go into tracing or idempotency stores.

## Object dictionary

Every persisted resource returned to its owner includes id and version. Time fields are server-assigned unless part of an input below. Write forms use exactly the fields below, omitting returned metadata. A reference to an owned object must pass the same owner check as a direct fetch.

|Name|Shape and validation|
|---|---|
|SessionToken|accessToken, refreshToken, expiresAt, userId, onboardingRequired. Keep in secure storage.|
|Profile|handle (3–24 lowercase Latin letters, digits or underscore), displayName, bio?, coachingDescription?, yearsExperience?, openToRequests, timezone, locale, units kg/lb, restSeconds 0–3600. Card = userId, handle, displayName, explicitly published bio and coaching fields only.|
|Privacy|searchable, allowFriendRequests, allowTrainerRequests, allowAlerts, researchOptIn booleans. Research false until a separate consent receipt exists.|
|Measure|kind weight/height, value, unit kg/lb/cm/in, method, measuredAt. Positive, no future values. Response adds revision.|
|Variation|name, categoryId, mode loadReps/reps/timed/weighted/assisted/distance, equipment, loadBasis, romRule, assistanceRule. Read adds exerciseId, protocolCode, estimateAllowed, boardAllowed. Custom always private and unranked.|
|Routine|title, moves[] of {variationId,targetSets,targetReps?,targetLoad?,unit?,restSeconds?}. Array order defines position.|
|Set|id, kind work/warmup/drop, parentId?, reps?, load?, unit?, added?, assistance?, seconds?, distanceMm?, rir?, completedAt?, actualRestSeconds?, outcome pending/success/failed/partial/assisted. Mode rules in §08.|
|Workout|state draft/finished, startedAt, endedAt?, zone, routineId?, reason?, moves[] of {variationId,deviceLabel?,side?,sets:Set[]}. Use nonnegative mass in kg/lb, time in seconds and side left/right/both. Max 100 moves and 500 sets. Response adds localDay, revision, syncState and summary {workingSets,recordsState}.|
|Record|variationId, kind, bucket, value, unit, achievedAt, sourceSetId, algorithmVersion, estimated.|
|Nutrients|kcal?, proteinG?, carbG?, fatG?, fibreG?. Nonnegative decimal or null.|
|Food|title, brand?, state, basisQty, basisUnit g/serving, nutrients:Nutrients, portions[] of {label,grams}. Read adds foodId, foodVersionId, quality, sourceLabel, edition.|
|Line|foodVersionId, quantity, unit g/serving/portion, portionId? required for portion. Response adds grams?, nutrients and quality.|
|Meal|category breakfast/lunch/dinner/snack/other, localDay, zone, precision exact/approximate/unknown, consumedAt?, lines:Line[] (1–100). Response adds totals and incompleteKeys. Saved = title, lines:Line[].|
|Score|category, windowStart, windowEnd, value?, unit, status, algorithmVersion, explanation, weeks[] of {start,goal,days,paused}. Status pending/insufficient/provisional/ready.|
|Request|id, sender:Card, recipient:Card, status, createdAt, expiresAt, decidedAt?. FriendEdge = id, other:Card, since, ownShares[].|
|Link|id, client:Card, trainer:Card, status, acceptedAt, terminatedAt?, policyVersion. Grant = scope, enabled, dataFrom?, expiresAt?, updatedAt.|
|Job|id, kind, state, requestedAt, expiresAt?, holdExplanation?. Notice = id, kind, createdAt, readAt?, authorizedTargetId?.|

## Authentication, settings and rights

|Method and route|Purpose and access|Input|Success|Specific failure|
|---|---|---|---|---|
|POST /auth/register|Create User, Public|email, password, adultConfirmed, noticeVersion, locale|202 {verificationPending:true} even if email known|422 age gate, 429|
|POST /auth/verify|Confirm email, Public|email, code|SessionToken|401 invalid or expired|
|POST /auth/resend|Resend code, Public|email|202 {queued:true}|429|
|POST /auth/login|Sign in, Public|email, password|SessionToken|401 generic, 403 verification needed after valid secret|
|POST /auth/refresh|Rotate, Refresh|refreshToken|SessionToken|401 reused or expired|
|POST /auth/recover|Start reset, Public|email|202 {queued:true} uniformly|429|
|POST /auth/reset|Finish reset, Recovery|recoveryToken, newPassword|{signInRequired:true}, revoke sessions|401 expired proof|
|POST /auth/reauth|Step up, Token|password, factorCode? required for admin|{freshUntil}|401 invalid proof|
|POST /auth/logout|Revoke session, Token|allDevices boolean, Fresh if all|204|401|
|PUT /me/profile|Complete onboarding once, Token own subject|Profile|Profile|409 handle taken|
|GET /me/profile|Read self, Self|none|Profile|404 incomplete|
|PATCH /me/profile|Edit self, Self|partial Profile|Profile|409 handle|
|GET /me/privacy|Review switches, Self|none|Privacy|401|
|PATCH /me/privacy|Configure visibility, Self|partial Privacy|Privacy|409 receipt needed|
|POST /me/consents|Record choice, Token self|purpose, action grant/withdraw, noticeVersion, locale|201 {receiptId,effectiveAt}|409 outdated notice|
|GET /me/consents|Review receipts, Token self|none|Page({purpose,action,effectiveAt,noticeVersion})|401|
|POST /me/exports|Export own data, Fresh self|format json/csv|202 Job|409 already queued|
|GET /me/requests/{id}|Track rights request, Token own|none|Job|404|
|GET /me/exports/{id}/file|Stream private export, Fresh self|none|200 encrypted transport, ZIP bytes|409 building, 410 expired|
|POST /me/grievances|Request help/correction, Token self|category, message limited to 1000 characters|202 Job|422|
|DELETE /me|Freeze and schedule deletion, Fresh own subject|none|202 Job and receipt by email|409 already closing|

## Measurements, training and sync

|Method and route|Purpose and access|Input|Success|Specific failure|
|---|---|---|---|---|
|GET /measurements|Trend, Self|Range, kind?|Page(Measure)|422 range|
|PUT /measurements/{id}|Create or correct, Self|Measure|Measure|412, 422 units|
|DELETE /measurements/{id}|Void and recalculate, Self|none|204|404|
|GET /goals|Weekly plan, Self|Range|Page({monday,targetDays,paused,zone})|422|
|PUT /goals/{monday}|Set next Monday, Self|targetDays, paused|{monday,targetDays,paused,zone}|409 frozen|
|GET /exercise-categories|Catalogue, User|none|Page({id,name})|401|
|GET /exercises|Curated plus own, User|q?, categoryId?, edition?|Page(Variation)|422|
|POST /exercises|Custom variation, Self|Variation|201 Variation|422 mode|
|DELETE /exercises/{id}|Archive custom, Self|none|204|404 curated or unrelated|
|GET /routines|Reuse, Self|none|Page(Routine)|401|
|PUT /routines/{id}|Save revision, Self|Routine|Routine|404 variation|
|DELETE /routines/{id}|Archive, Self|none|204|404|
|GET /workouts|History, Self|Range, state?, variationId?|Page({id,version,startedAt,state,summary})|422|
|GET /workouts/{id}|Detail or repeat, Self|none|Workout|404|
|PUT /workouts/{id}|Save aggregate atomically, Self|Workout|Workout|409 finished to draft, 422 invalid set|
|DELETE /workouts/{id}|Remove and rebuild, Self|none|204|412|
|GET /exercises/{id}/history|Previous sets, Self accessible variation|Range|Page({workoutId,date,sets:Set[]})|404|
|GET /records|PR dashboard, Self|variationId?, kind?, history? boolean|Page(Record)|422|
|GET /scores|History, Self|Range, category?|Page(Score)|422|
|GET /progress/summary|Dashboard, Self|Range, granularity week/month|{sessions,workingSets,days,records:Record[],consistency:Score}|422|
|GET /sync|Owner changes only, Self|cursor?, limit?|Page({sequence,kind,id,version,deleted,object?})|410 restart snapshot|

For owner trend charts, use dated measurement pages and exercise history. Pair comparisons start at the later of the two current grants or the 56-day cutoff. For the multi-person board, freeze eligible mutual pairs at the start of each Monday in the viewer’s reporting zone. Use the latest of their mutual grant starts and the rolling 56-day cutoff as the common lower bound. Recheck the two-day condition within that window. Show the effective length in days, never another person’s consent timestamp. Add new pairs on the next Monday and remove revoked pairs immediately. A user joining midweek can use the pair comparison right away.

Initial sync without a cursor freezes a high-water sequence and pages the current owner snapshot before returning the incremental cursor. Serialize per-owner sequence assignment at commit to prevent gaps. Objects are the current private DTOs for measurements, routines, custom variations, goals, workouts, meals, saved meals and private foods. Pull catalogue editions separately. No trainer data, policy grants, social cards or access tokens in this channel. Use the original mutation and operation key for offline retries. Resume from last fully applied page. Require online access for sharing or audience changes.

## Food and meals

|Method and route|Purpose and access|Input|Success|Specific failure|
|---|---|---|---|---|
|GET /foods|Approved and own search, User|q?, locale?, edition?, recent? boolean|Page(Food)|422|
|GET /foods/{id}|Pinned detail, User authorized food|versionId?|Food|404|
|PUT /foods/{id}|Create/revise private, Self|Food|Food|404 public target, 422 basis|
|DELETE /foods/{id}|Archive private, Self|none|204|404|
|GET /meals|Diary, Self|Range, category?|Page(Meal)|422|
|GET /meals/{id}|Review, Self|none|Meal|404|
|PUT /meals/{id}|Save or amend, Self|Meal|Meal|409 unavailable revision, 422 portion mismatch|
|DELETE /meals/{id}|Delete, Self|none|204|404|
|GET /saved-meals|Meal templates, Self|none|Page(Saved)|401|
|PUT /saved-meals/{id}|Save template, Self|Saved|Saved|422|
|DELETE /saved-meals/{id}|Archive, Self|none|204|404|
|GET /nutrition/summary|Totals, Self|Range, granularity day/week/month|{periods:[{start,totals:Nutrients,incompleteKeys,loggedDays,timeKnownCount}]}|422|

## Friends, comparison and notifications

|Method and route|Purpose and access|Input|Success|Specific failure|
|---|---|---|---|---|
|GET /people|Find Cards, User, searchable and unblocked|exactHandle, openToRequests? boolean|Page(Card)|429 enumeration limit|
|GET /people/{id}|Profile, User, visible or connected|none|Card|404|
|POST /friend-requests|Invite, User, target opted in|recipientId|201 Request|404 hidden, 409 duplicate|
|GET /friend-requests|Inbox, User endpoint participant|direction in/out, status?|Page(Request)|422|
|POST /friend-requests/{id}/accept|Connect, User recipient|none|FriendEdge|409 expired|
|POST /friend-requests/{id}/reject|Decline, User recipient|none|Request|409|
|DELETE /friend-requests/{id}|Cancel, User sender pending|none|204|409|
|GET /friends|List, User participant|none|Page(FriendEdge)|401|
|DELETE /friends/{id}|End friendship and shares, User participant|none|204|404|
|PUT /friends/{id}/shares/{metric}|Share own metric, User participant|metric path bench5 or consistency, body {confirm:true}|{metric,fromAt}|409 inactive|
|DELETE /friends/{id}/shares/{metric}|Revoke own, User participant|none|204|404|
|GET /leaderboards/friends|Compare, User mutual current grants per row|metric bench5, windowDays 56|{protocol,asOf,rows:[{card,kg,date,place}],ownStatus}|422 unsupported|
|GET /friends/{id}/comparison|Pair, User active, matching grants|metric|{metric,own,other,period,status} with kg/date or score only|403 unshared|
|PUT /blocks/{userId}|Block and sever, User self as blocker|empty|{blocked:true}|422 self|
|GET /blocks|Manage, Self|none|Page({userId,blockedAt})|401|
|DELETE /blocks/{userId}|Unblock without restoring, Self|none|204|404|
|POST /reports|Flag safety concern, User visible or recently connected subject|subjectId, category|201 {caseRef}|429|
|GET /notifications|Own inbox, Self|unread? boolean|Page(Notice)|401|
|PATCH /notifications/{id}|Acknowledge, Self|read true|Notice|404|

## Coaching and operations

|Method and route|Purpose and access|Input|Success|Specific failure|
|---|---|---|---|---|
|POST /trainer-requests|Ask someone to review, User client, recipient accepts requests|trainerUserId|201 Request|422 self, 409 already coached|
|GET /trainer-requests|View own requests, User participant|direction in/out, status?|Page(Request)|422|
|POST /trainer-requests/{id}/accept|Start link, User named recipient|none|Link, zero grants|409 expired or primary occupied|
|POST /trainer-requests/{id}/reject|Decline, User named recipient|none|Request|409 terminal|
|DELETE /trainer-requests/{id}|Cancel pending, User client|none|204|409 terminal|
|GET /trainer-relationships|Review links, User participant|side client/trainer, status?|Page(Link)|422|
|GET /trainer-relationships/{id}/permissions|See current controls, User active participant|none|{policyVersion,grants:Grant[]}|404|
|PATCH /trainer-relationships/{id}/permissions|Atomic change, User active client only|changes:[{scope,enabled,dataFrom?,expiresAt?}], one per scope|{policyVersion,grants:Grant[]}|403 wrong side, 412 version, 422 invalid scope|
|DELETE /trainer-relationships/{id}/permissions/{scope}|Immediate single revoke, User client|none|204|404 unrelated|
|DELETE /trainer-relationships/{id}|End all grants, User either participant|none|204|404 unrelated|
|GET /trainer/clients|Current roster, User reviewer|none|Page({relationshipId,client:Card,grantedScopes,policyVersion})|Empty if none|
|GET /trainer/clients/{relationshipId}/progress|One projection, User named reviewer on active link with scope|scope, Range, cursor?, limit?|{policyVersion,scope,rows,asOf,leaseUntil,nextCursor?} per §11|404 unrelated, 403 denied or outside grant|
|GET /admin/reports|Review queue, Admin moderation.read|state?|Page({caseRef,category,state,subjectId})|403|
|POST /admin/reports/{caseRef}/resolve|Moderate, Admin moderation.act|action dismiss/restrict, reasonCode|{caseRef,state}|409 closed|
|GET /admin/access-events|Investigate, Admin audit.read|caseRef, subjectId, Range|Page({requestId,action,scope,decision,at})|403 unassigned|
|POST /admin/privacy-requests/{id}/resolve|Record resolution, Admin privacy.act|caseRef, resolutionCode, holdCode?|Job|409 required purge incomplete|

## Worked exchange

Anu sends POST /trainer-requests with {trainerUserId:B}. B accepts request R and gets link L at policy version 1. A progress GET with scope performance returns 403 SCOPE_REQUIRED. Anu patches L with If-Match 1 and {changes:[{scope:"performance",enabled:true,dataFrom:"2026-12-01T00:00:00+05:30"}]}. Version becomes 2. B requests only that scope with dates wholly inside the grant. One possible row is {day:"2026-12-08",variation:"Paused bench",kind:"repBest",value:"7",unit:"reps",loadKg:"50",estimated:false}. A subsequent DELETE of that scope invalidates every cursor for version 2. The same GET returns 403. An ended relationship returns 404.

The implementation agent should translate this dictionary and route matrix into an OpenAPI contract with positive and negative examples before writing handlers. Treat administrative endpoints as a separate client surface under the same User identity.
