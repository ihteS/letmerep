# 04 / Functional specification

## Session lifecycle

**Start → log → finish → review → repeat.** Create a local UUID immediately. Choose empty, repeat or routine. Copy exercise order and working-set targets from the last comparable session as muted suggestions. Clear completion, timestamp, effort, failure and notes. Never count a suggestion as work. Selecting a variation opens recent comparable sets in a bottom sheet. A template revision cannot change a session already started.

- Store UTC times plus original IANA timezone and civil day. One current draft per device. If a second appears on sync, preserve both and ask which to continue. Write every checkmark and pending mutation atomically to encrypted SQLite. Restore after process death. Undo a set without navigating. Use monotonic foreground timing and an absolute end timestamp for background rest. A local timer notification is optional. Skipping rest never affects a score.
- Each occurrence has a position and optional group. Support working, warm-up and drop tags at launch. Later alternate grouped movements A1/A2 before starting group rest. Drops retain parent and order. Record assistance, added load, side and repetitions per hand explicitly. Label the keypad “kg per hand” or “kg including bar”. Preserve source units. Convert lb × 0.45359237 to kg and quantize once to grams using decimal half-up. On unit display changes preserve original canonical mass until actual edit.
- Finish requires at least one completed set, with valid fields for its tracking mode. Confirm unfinished rows, improbable changes or future timestamps. Discard unchecked targets after confirmation. Show local summary immediately, distinguish pending sync. A confirmed duplicate submission returns the same session. Amend a finished session through a new revision with reason. Keep history owner-only until recalculated. Archive custom variations without breaking old labels.
- For each variation sort by performance instant then stable ID. Compare session best with all earlier finalized eligible sets. Record heaviest successful mass, most reps at a fixed mass and best estimated max separately. Use typed records for bodyweight reps, longest hold or least assistance at given reps. Suppress trivial new-load rep badges until a comparable baseline exists. Rebuild from earliest affected event on edit, merge, deletion or late sync. Notify at most once per record transition, never announce backfills. Later add highest same-exercise session volume as a workload milestone.

## Analytics that support a decision

|Display|Calculation|Boundary and action|
|---|---|---|
|Last time and trend|Last eligible sets and 4/12-week series of best matched loads or reps|Show a gap for missing sessions. Compare like efforts before suggesting a new target.|
|Volume load|Sum recorded external kg × completed reps over working sets. 3 × 8 × 40 = 960 kg-reps.|Count both hands for simultaneous paired dumbbells, use actual reps per side for alternating. Exclude unknown machine resistance and unweighted reps. Separate drops. No total across unlike lifts as a performance rank.|
|Weekly dose|Distinct working sets tagged to the primary muscle, secondary exposure separately, distinct training days|No double credit for overlapping muscles. [Weekly volume research](https://pubmed.ncbi.nlm.nih.gov/27433992/) informs a useful proxy, not a personalized dose prescription.|
|Workout history|Weekly and calendar monthly counts, session duration and PR timeline|Filter by protocol, routine and civil time. Session duration includes rest. Avoid recommending automatic weight jumps.|
|Body|Append weight, height and later circumference with units, method and time. Plot raw points and optional seven-day mean of daily medians.|Show sample count, no interpolation or weight-loss celebrations. Correct by supersession.|
|Adherence|Later match accepted assignments to completed occurrences once inside scheduled windows|Show missed, moved, excused and unknown separately. Unscheduled workouts do not imply plan completion.|

## Food catalogue procurement

Check made against public materials on the research date. A missing published limit or price is a procurement dependency. Do not assume permission to cache, relicense or retain historical snapshots. Record a source owner, link, license version, permitted uses, expiry, territory, rate unit, retrieval time and withdrawal process before activating any import.

|Source|What was verified|Integration decision|
|---|---|---|
|[USDA FoodData Central](https://fdc.nal.usda.gov/api-guide/) and [downloads](https://fdc.nal.usda.gov/download-datasets/)|CC0 public domain, attribution requested. Standard API key default 1,000 requests/hour/IP, lower demo caps. No API fee listed.|Use versioned offline downloads for selected ingredients. If needed, server-side /fdc/v1/foods/search and /fdc/v1/food/{fdcId}. Never expose keys. Validate cultivar, cooked state and nutrient basis before using US analogues.|
|[ICMR–NIN IFCT 2017](https://nin.res.in/ebooks/IFCT2017_16122024.pdf#page=3)|Publication requires prior written permission for electronic storage or reproduction to create a product. A PDF has no service quota. No product price established.|Seek written commercial, derivative and offline rights. No scraping or seeding pending permission.|
|[Anuvaad INDB](https://www.anuvaad.org.in/indian-nutrient-databank/) and [methods](https://www.sciencedirect.com/science/article/pii/S2475299124017244)|Portal describes 1,014 recipes per 100 g and serving. Open access alone does not establish commercial redistribution of all inputs. No guaranteed API, price or quota confirmed.|Use for research and gap analysis. Request a written license covering source ingredients and downstream use.|
|[Open Food Facts API](https://openfoodfacts.github.io/openfoodfacts-server/api/) and [reuse terms](https://support.openfoodfacts.org/help/en-gb/12-api-data-reuse/94-are-there-conditions-to-use-the-api)|Open database under ODbL with attribution and share-alike. Custom User-Agent required. Current docs list 15 product reads/min/IP and 10 searches/min/IP. No per-call price listed.|Later barcode lookup via /api/v2/product/{barcode}. No typeahead. Keep isolated until counsel confirms combined database, caching, attribution and separate image rights. At 30 simultaneous scans through one IP in a minute the default read budget is insufficient.|
|[GS1 India DataKart](https://www.gs1india.org/services/datakart)|Brand-maintained product repository with GTIN and FSSAI-related fields. Retail access is distinct from obtaining a brand barcode.|Request distribution and nutrition field samples, SLA, rights, price and limits. Verify an Indian package against the label. Do not treat a regulatory identifier as nutrient validation.|
|[Nutritionix](https://developer.nutritionix.com/) and [terms](https://developer.nutritionix.com/signup)|Open free trial discontinued, tailored trial by contact. Limits can be imposed. No dependable current public commercial quota or fee confirmed.|Test [v2 natural-language nutrients](https://developer.nutritionix.com/docs/v2) on mixed Hindi/English only after contracting. Ask about logging, retention, display and voice transcript handling.|
|[fatsecret Platform](https://platform.fatsecret.com/api-editions) and [attribution](https://platform.fatsecret.com/attribution)|Basic free US-only 5,000 calls/day. Approved Premier Free US-only with attribution, listed unlimited. Paid Premier lists unlimited and multiple countries by quote.|Obtain explicit India coverage, minimums, burst policy, recipe rights and storage permission before a pilot. US tiers cannot establish Indian coverage.|

**MVP sourcing plan.** Curate 60 reviewed foods or recipe variants for the pilot after asking participants for common meals. Publish only original recipes with cleared ingredients and weighed yields. A qualified reviewer checks each entry against its source. Keep private custom foods out of global search. Show edition, cooked/raw state, ingredients, portion basis and quality label such as package, weighed recipe, generic estimate or personal estimate. No unlicensed third-party content as fallback.

## Meal entry and calculation

A meal stores category, local date, zone and exact, approximate or unknown time. Never fabricate midnight for unknown time. Each line stores source revision, serving quantity and gram equivalent where known, nutrient snapshot and uncertainty. Track kcal plus protein, carbohydrate, fat and fibre in grams. Accept direct known per-serving values if grams unknown. Missing nutrients stay null. Sum known values and flag incomplete totals per nutrient. Do not infer zero intake on a blank day. Round at display only. Preserve label energy and carbohydrate definition. A 4/4/9 check is a discrepancy flag, not a replacement for label values.

For weighed recipes sum each ingredient nutrient × edible grams / 100, then divide by actual cooked yield and multiply by consumed grams. Record discarded oil or liquid and uncertainty. Synthetic arithmetic example: a pot totals 1,200 kcal and 60 g protein and weighs 800 g cooked. A 200 g bowl logs 300 kcal and 15 g. The same ingredients at 1,000 g yield give 240 kcal and 12 g in that bowl. A recipe revision affects only future entries. Label nutrient retention assumptions. Permit “my katori” only after per-dish calibration, since density varies.

|Search intent|Disambiguation before save|
|---|---|
|Rice, chawal, choru|Raw or cooked first, variety, grams or calibrated bowl. Never apply dry composition to cooked weight.|
|Roti, chapati, paratha|Flour per piece or weighed batch, size, stuffing and oil/ghee. Save household variant.|
|Idli, dosa, appam|Piece size, batter yield, oil, coconut and separate chutney or sambar. Suggest previous variation.|
|Chicken or fish curry|Edible cooked portion, bone, gravy, coconut milk and oil. Keep fried separate.|
|Eggs|Count and size or grams, boiled vs fried, cooking fat separately.|
|Restaurant thali, biryani, curry|Prefer current venue label and named portion, otherwise component estimate with editable low/high scenarios. Never present the range as measured confidence.|

|Entry method|Expected accuracy and friction|Cost or restriction|Release|
|---|---|---|---|
|Quick private food|As accurate as quantity and source. Permit partial nutrients.|Local form and validation|A|
|Search and recents|High for matching labelled items. Rank exact local aliases then personal frequency.|SQLite index and reviewed catalogue, no live lookup fee|A|
|Saved meal and template|Fastest repeat. Show previous quantities for confirmation, edit one component.|Versioned copies and private sync|A|
|Portion helper|Weighed yield best supported. Hand-size estimates coarse.|Per-dish calibration, [portion method review](https://pubmed.ncbi.nlm.nih.gov/31999347/)|A grams and known servings, B full builder|
|Barcode|Identifies SKU, not amount. Confirm pack revision and servings.|Camera permission, provider and rights checks above|B|
|Voice|Can save typing. Code switching and number errors require review.|Test OS transcription availability offline, priced cloud quote and explicit consent for remote processing|C|
|Meal photo|Draft dish candidates only. Hidden oil and mixed curries defeat precise mass estimates. [Review reports heterogeneous methods](https://pubmed.ncbi.nlm.nih.gov/38060823/).|Image transfer, inference, deletion and consent. Benchmark cost per corrected entry before purchase.|C|

Daily view shows totals, missing lines and optional goals. Weekly and monthly reports divide by logged days with denominator and coverage visible, show protein grams and macro energy shares using 4/4/9 with a labelled estimated denominator, exclude partial days from shares, and separate time-known observations. Timing histograms describe habit only. [Protein timing analysis](https://pubmed.ncbi.nlm.nih.gov/24299050/) gives reason to prioritize total intake over a rigid post-workout countdown. No automated calorie restriction or nutrient diagnosis.

## Social mechanics

Start with exact-handle requests, mutual friends, per-recipient comparison cards and private notifications. Friendship reveals no diary. A friend must deliberately publish each supported metric. Allow hide, block, report and leave at every entry point. Block severs relationships and invalidates grants in both directions. No contact upload, photo feed or implicit location.

Later add invitation-only groups with expiring invite links, moderator, challenge rule freeze, timezone and audience preview. A weekly challenge could reward completing a declared plan with a cap, ties and a rest week. Keep public and gym groups gated on moderation and verification. Following may subscribe to deliberately published activities only. A shared workout is a redacted snapshot with an audience and expiry. Recheck access on every open. Friend PR alerts are opt-in, generic on lock screens. Never compare changes in body weight publicly.

[STEP UP](https://pubmed.ncbi.nlm.nih.gov/31498375/) tested social incentives for steps in a specific adult population. It does not establish that lift rankings improve adherence. Test a private milestone against opt-in competition. Track returns, muted alerts, exits, pressure complaints and abrupt increases in training frequency. Offer streak pauses and cumulative milestones, no shame notices, penalties for rest or escalating rewards for extra sessions.
