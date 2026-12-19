# 01 / Executive decision

**Build an Android-first training diary for Indian adults who lift with a friend or already have someone reviewing their training.** Test whether a lifter can log a set between efforts, repeat a household meal and show a chosen person exactly one piece of progress. Each action should still be valuable to someone training alone.

The most important screen is the next set. On Monday, Anu repeats Friday’s workout, sees 50 kg × 6, completes seven reps and confirms a record. She reuses her usual two-idli breakfast, updates the chutney portion and moves on. At the weekend her friend sees a shared bench result. Her coach sees a four-week record trend. Neither sees her meals or weight. The same account can review her brother’s training.

## What the evidence can support

|Question|Finding|Decision|
|---|---|---|
|Is a combined tracker distinct?|[Strava now handles individual sets](https://support.strava.com/en-us/articles/15401547-strength-training). [Hevy already supports coaching](https://hevycoach.com/pricing/). [Healthify competes locally](https://www.healthifyme.com/app/). Bundling is easy to imitate.|Differentiate on fast repeat entry, Indian portion provenance and reversible, specific sharing. Test all three against existing workflows.|
|Can we rank strength fairly at launch?|[Competition norms](https://pubmed.ncbi.nlm.nih.gov/39060209/) describe selected entrants. Self-reported app sets differ in effort, technique and equipment.|Ship individual records, one transparent consistency measure and optional same-lift friend comparisons. Wait for credible reference data.|
|Can we log Indian meals legally and usefully?|[IFCT rights](https://nin.res.in/ebooks/IFCT2017_16122024.pdf#page=3) constrain reuse. [People describe large differences between recipes](https://www.reddit.com/r/AskFitnessIndia/comments/1pexptw/calorie_tracking_apps_dont_work_well_for_indian/).|Start with owned recipes built from cleared ingredients, private food entry and cooked yield. Budget for food review.|
|Is a new account needed to coach?|No. The protected object belongs to the person being coached.|One User. Directional, revocable relationships. Approval creates zero data grants.|
|Will people switch and pay?|Unresolved. Listings demonstrate paid offers, not conversion, retention or profitability.|Fund a limited pilot. Defer subscriptions until repeated review saves measurable time.|

## Validation before scale

Planning assumptions throughout are a two-engineer team, part-time design, QA, nutrition review and legal support, a private India pilot, adult users only, English UI with local dish aliases, kg by default and no employment, clinical or insurance use. Dates, engineering effort, gates and pricing experiments are proposals. Research is a desk review through 19 December 2026. No interviews, hands-on competitive benchmarks, load tests, rights negotiations or live checkout tests were conducted.

1. Observe eight lifters and four people who review their logs across two gyms plus remote trainees. Include novices, users who decline body data and at least one person on each side of different coaching relationships. Recreate their last session and meal using a prototype and their present workflow in alternating order. Record time, corrections and unintended disclosures.
2. Run a four-week private beta with a target of 40 lifters and six reviewers. Track each invite through first completed session, repeat session, first saved meal reuse and a second authorized review on another week. Count invited, activated and retained separately. Interview people who stop. Small samples are for finding failures.
3. **Primary metric** is the fraction of first-week workout completers who finish workouts on at least two distinct local days in days 22–28 since signup. Report raw counts, weekly-goal-one users separately and the invite-to-first-session rate. A provisional expansion gate is 40% week-four return, at least four reviewers returning in a second week and zero unauthorized responses. If repeat training works but meals do not, improve portions before expanding the catalogue. If reviewers do not return, defer paid coaching tools.

A second gate is comprehension. Before exposing real data, have ten participants predict exactly what would be visible after acceptance, a single grant, friendship and revocation. Any false belief that a hidden field is shared or a shared field is private requires a design change and retest. Never collect actual health values in usability telemetry.
