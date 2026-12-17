# Logging food without relying on memory: research report and decision

**Question:** What is the easiest reliable way to keep track of every meal and snack, for someone who currently enters everything into MyFitnessPal (MFP) at the end of the day and finds reconstructing the day hard? Is paper and pen better, or an app, a tracker or reminders?

**Prepared:** December 2026. **What came out of it:** the Crumbs app in `crumbs/` of this repository (section 9), plus this report.

**Confidence labels used throughout:**

| Label | Meaning |
|---|---|
| [ESTABLISHED] | Several independent, good-quality sources agree. |
| [LIKELY] | Good evidence, but limited (one strong source, or several weaker ones). |
| [CONTESTED] | Good sources disagree. |
| [PRELIMINARY] | Early, small or indirect evidence. |
| [UNVERIFIED / ASSUMPTION] | Not checked against a source, or my own inference. |
| [UNKNOWN] | Not known. |

---

## 1. Scope block

| Part | Content |
|---|---|
| **In scope** | When and how to record what you eat so little is forgotten. Paper versus app. Photos. Reminders and habits. What an iPhone web app can and cannot do. How this fits with MyFitnessPal. Whether an app needs "every food in the world". |
| **Out of scope** | Calorie or nutrient accuracy, diet advice, weight-loss targets, medical or eating-disorder treatment. If tracking food ever causes distress, a doctor or dietitian is the right person to talk to. |
| **Definitions** | *Capture*: noting what you ate. *Transfer*: entering it into MFP. *Retention interval*: time between eating and recording. *Recall* means remembering with no cues; *recognition* means picking from cues or a list (easier). *Self-monitoring*: recording your own intake. |
| **Time horizon** | Studies from 1980 to 2026; app and platform facts as of December 2026. |
| **Assumed context** | An iPhone on iOS 16.4 or later. MyFitnessPal already in use, probably the free tier [UNVERIFIED / ASSUMPTION: the tier wasn't stated]. US units (oz, cups). The goal is complete, low-effort records, not any particular diet. |
| **Depth** | Deep research: peer-reviewed studies via PubMed, Consensus and SciSpace; Apple and WebKit primary documentation; MFP facts from search excerpts only (its pages could not be fetched). |
| **Success criteria** | A clear recommendation, with evidence and confidence. Reasons, not just a product name. A working tool if an app is the answer. Honesty about what isn't known. |

**Assumptions in the request that I checked, and found problems with:**
1. *"An app with all the food in the world."* No list contains every food, and none needs to. People eat a fairly small set of foods again and again (section 3, F8). What matters is that anything missing can be typed in two seconds. Crumbs ships 1,028 foods and accepts anything typed.
2. *"Strong reminders" from a web app.* A Home Screen web app on iPhone cannot schedule its own notifications; that needs a push server (section 4.6). The reliable option is the iPhone's own Reminders, Clock or Shortcuts. Crumbs explains how.
3. *"Paper versus app" as the key choice.* The evidence says the medium matters less than **when** you write things down (section 3, F1–F3).

---

## 2. Direct answer up front

**Stop rebuilding the day at night. Record each thing within a few minutes of eating it, using the tool that's always in your hand (your phone). Then, in the evening, recognise and transfer instead of trying to remember.**

Concretely:

1. **Capture when you eat**, in seconds: the app Crumbs (built for this, in this repository) takes two taps. A small notebook you *always* carry also works.
2. **Evening, about 5 minutes:** a guided memory check for the things people usually forget (drinks, sweets, snacks, sauces and butter, bites and tastes, plus gaps in the day). Then a checklist grouped like the MFP diary (Breakfast, Lunch, Dinner, Snacks): tick each item as you enter it in MFP.
3. **Tie it to moments you already have**, with a concrete plan: "When I sit down to eat, I log it before the first bite". Add phone reminders after meals and one in the evening.

**Paper or app?** Neither wins on its own. In trials, apps were sometimes used more consistently and were never clearly worse [LIKELY]. Paper only works if it's always with you. The bigger lever is timing [LIKELY].

**An honest alternative:** if searching MFP at each meal feels quick enough, log straight into MFP when you eat and skip the transfer step. That's one step, not two. Crumbs earns its place when MFP's search is too slow for in-the-moment logging. It captures in two taps and leaves the careful MFP matching for one evening sitting. MFP has no open connection for other apps, so that transfer stays manual (section 4.7) [LIKELY].

---

## 3. Key findings

| # | Finding | Confidence |
|---|---|---|
| F1 | Memory for food fades quickly. Recording sooner after eating captures more items, especially later meals and snacks. | [LIKELY] (strong in children; small study in adults) |
| F2 | Even the best structured recall interview misses intake. With prompting it comes within about 10–11% of measured energy. | [ESTABLISHED] |
| F3 | Forgotten items cluster in predictable categories: drinks, sweets, snacks, fruit and vegetables, cheese, bread, and add-ons such as sauces and spreads. Prompting for them helps. | [ESTABLISHED] (the basis of the USDA method) |
| F4 | Paper versus app: several randomized trials show no clear difference in weight outcome. Some found better adherence with apps. None found paper better. | [LIKELY] |
| F5 | Forgetting to log is the most-reported barrier. The next is effort ("too much effort", "time-consuming", "tedious"). | [LIKELY] |
| F6 | Photos feel easier but don't solve forgetting. In one field study, photo logging turned out *harder* than people expected, and they logged less. | [LIKELY] (two studies agree) |
| F7 | Reminders raise logging modestly. The effect fades over time. | [LIKELY] |
| F8 | People eat a limited set of foods. A short "your usual foods" list covers most logging, and typing covers the rest. | [LIKELY] |
| F9 | "If–then" plans tied to an existing moment reliably help people follow through. Habits form over weeks to months, and one missed day doesn't reset them. | [ESTABLISHED] (plans), [LIKELY] (timing) |
| F10 | Logging more often per day goes with better outcomes, and logging gets faster with practice. | [PRELIMINARY] (observational) |
| F11 | An iPhone Home Screen web app can't schedule its own reminders without a server. It can work fully offline with on-device storage, and the phone is more likely to keep that data than a website's. | [ESTABLISHED] (Apple and WebKit documentation) |
| F12 | MyFitnessPal moved barcode scanning (2022) and newer voice and photo logging (2024 on) to Premium. Its public API isn't accepting requests. | [LIKELY] (search excerpts; official pages unreachable) |

---

## 4. Detailed analysis

### 4.1 Why end-of-day logging is hard: memory, not willpower

- Dietary-assessment research treats the **retention interval**, the time between eating and reporting, as a main driver of accuracy.
  - In children, reporting soon after a meal is much more accurate than reporting later. Fruits and desserts are among the items most often dropped (Baxter et al. 2009, 2014, 2015, 2017).
  - When children reported right after lunch, only about 6% of items were omitted (Paxton et al. 2011).
  - In adolescents, memory error (omissions and false additions) was around 21% of reports (Nguyen et al. 2022).
- In adults, Osadchiy et al. (2020, n=33) compared "progressive recall", entering meals through the day, with one 24-hour recall.
  - The retention interval was 15.2 hours shorter on average.
  - People reported more evening-meal foods (5.2 vs 4.2, P=.001), and 65% said they remembered better.
  - **But** 65% also found the single recall more convenient, and the authors described the gains as "minor improvements".
- So: earlier capture helps, especially for the end of the day. In adults the evidence is small [LIKELY].
- Even the gold-standard USDA Automated Multiple-Pass Method (AMPM) under-reports energy.
  - It found about 11% under-reporting against doubly labelled water overall, and under 3% in normal-weight adults (Moshfegh et al. 2008).
  - In a controlled feeding study it came within 10% of actual intake (Conway et al. 2003).
- Recall works best **with structured cues** [ESTABLISHED].

*Working memory:* the user's point that people have limited working memory is widely accepted in psychology. A common estimate is around four chunks (Cowan 2001). I didn't check that source in this research, so it's [UNVERIFIED / ASSUMPTION]. The conclusion doesn't depend on it: the studies above measure forgetting of food directly.

### 4.2 What the evening check should ask: the "forgotten foods" pass

- The AMPM asks people in five passes (USDA ARS, AgResearch Magazine, June 2004; Raper et al. 2004):
  1. Quick list
  2. **Forgotten foods**
  3. Time and occasion
  4. Detail cycle
  5. Final review
- The forgotten-foods pass prompts for: non-alcoholic drinks, alcoholic drinks, sweets, savory snacks, fruits, vegetables, cheese, and breads and rolls [ESTABLISHED].
- Crumbs' memory check uses those categories. It adds add-ons (sauces, butter, oil, creamer and sugar), "bites and tastes", and protein shakes and supplements. These additions are my inference from the AMPM's detail prompts and the diary studies [UNVERIFIED / ASSUMPTION, low risk].
- It also flags **time gaps**: over 4½ hours with nothing logged, nothing before late morning, or nothing after an early dinner. This mirrors AMPM's "time and occasion" pass. The thresholds are my design choice [UNVERIFIED / ASSUMPTION].

### 4.3 Paper vs app

| Study | Design | Result |
|---|---|---|
| Carter et al. 2013, *JMIR* | Pilot RCT, n=128: app vs website vs paper | App users recorded on more days (median 92 vs 35 vs 29) and stayed in the study more (93% vs 55% vs 53%). Weight change −4.6 vs −1.3 vs −2.9 kg. Pilot, not powered for weight. |
| Wharton et al. 2014, *J Nutr Educ Behav* | RCT, 8 weeks | App more consistent than paper but **not** than the phone's memo feature. Weight loss similar. |
| Turner-McGrievy et al. 2013, *JAMIA* | Within a weight-loss trial | Method (app vs paper/website) did not differ in monitoring frequency. |
| Ahn et al. 2020, *JMIR mHealth uHealth* | RCT, n=50 | No significant difference. |
| Jin et al. 2023, *Nutr Res Pract* | RCT | No difference in weight change. |
| Keshen et al. 2020, *Eur Eat Disord Rev* | Eating-disorder treatment setting | No difference in efficacy. |
| Jimoh et al. 2018, *JMIR mHealth uHealth* | Two-phase study, adolescents | Participants preferred the app. |
| Godevithana et al. 2024 (Sri Lanka) | Non-randomized | No adherence difference. |

**Reading:**
- No study found paper clearly better.
- Some found apps better for consistency, and the largest gap came from a pilot.
- Interestingly, a plain phone memo did as well as a dedicated app in one trial.
- The common thread: **the tool you always have, with the least friction, wins** [LIKELY].
- Paper is a legitimate choice if you'll truly carry it everywhere. Its weak points are evening transfer (you still type it into MFP), no search, and no reminders.

### 4.4 What gets in the way: forgetting, effort, and why photos don't fix it

- **Cordeiro et al. 2015, CHI ("Barriers and Negative Nudges")**: survey of 141 people plus 5,526 forum posts.
  - Forgetting was the most-cited reason for missed entries.
  - Effort came next: "too much effort" (31), "time-consuming" (27), "tedious" (16).
- **Cordeiro et al. 2015, CHI ("Rethinking the Mobile Food Journal")**: survey of 257, plus a field study of 27 people over 4–8 weeks, averaging 3.5 photo entries a day.
  - Photo journaling cut people who skipped meals because logging was too hard from 60 to 22 respondents.
  - Forgetting **persisted**.
  - 52% felt awkward photographing food around others.
- **Silverman, Barasch & Diehl 2022, *J Assoc Consum Res***: people expected photo logging to be easier than text. In a week-long field study it was harder; they logged less and were less likely to continue. (Sample size not in the excerpt I saw.)
- **Turner-McGrievy et al. 2021, "Is Burden Always Bad?"** (n=100 at 6 weeks):
  - Lower-burden methods (a wearable, photos) were *harder to remember to use* than a standard app (difficulty scores 5.0 and 4.0 vs 2.35; p<.001).
  - **Less effort per entry doesn't guarantee more entries.** The act of logging needs its own cue.
- **Ziesemer et al. 2019/2020**: three event-based studies, n=183, 5,473 events, 8 days.
  - Reporting of snacks fell from day 1 to day 2.
  - People missed events because of competing activities and technical problems.
  - The study that combined reminders with a chance to log later recorded more meals.

Design consequences for Crumbs:
- Two-tap capture.
- "Your usual" foods first.
- Typing anything is accepted.
- Photos are optional, not required.
- Prompts after a meal for the usual add-ons ("anything with it? a drink, a sauce…").
- A next-day-friendly evening check.

### 4.5 Reminders and habits

**Reminders**
- **Bentley & Tollmar 2013, CHI**: logging frequency went from 12% to 63% with notifications. The comparison was a 10-person pilot vs a 60-person study, not randomized [PRELIMINARY].
- **Hutchesson et al. 2016, *JMIR***: RCT, n=301. Reminders plus individualized feedback kept people using the food diary longer (median 8 vs 3 weeks). Features were combined, so the effect of reminders alone isn't separable [LIKELY].
- **Bidargaddi et al. 2018**: micro-randomized trial, n=1,255. A notification raised the chance of self-monitoring within 24 hours by 3.9% (relative risk 1.039). Real but small [LIKELY].
- **Freyne et al. 2017**: compliance with prompts declined over time.
- **Chen et al. 2024**: context-aware notifications didn't change overall logging frequency but drew faster responses.

**Plans and habits**
- **Implementation intentions** ("When situation X happens, I will do Y"):
  - Meta-analysis of 94 tests: d=0.65 (Gollwitzer & Sheeran 2006).
  - Updated meta-analysis of 642 tests: d≈0.27–0.66. Effects were stronger with the if–then format and rehearsal (Sheeran et al. 2024) [ESTABLISHED].
- **Habit formation** (Lally et al. 2010, 96 volunteers):
  - Time to reach 95% of maximum automaticity ranged from **18 to 254 days**.
  - Missing one opportunity didn't materially affect the process [LIKELY].
  - The popular "66 days" figure is a median I could not confirm from the abstract, so I don't rely on it.

**Reading:** reminders help a little and fade. An if–then plan anchored to a moment that happens anyway ("when I sit down to eat") is better supported. Crumbs has a plan builder (More → Your plan) that shows your plan on the Add screen, and reminders set up with the iPhone's own apps.

### 4.6 What an iPhone web app can and can't do

Checked against Apple and WebKit sources:
- **Notifications:** Web Push for Home Screen web apps arrived in iOS 16.4.
  - It requires adding the app to the Home Screen and asking permission on a tap.
  - It's delivered through Apple's push service, so a **server** has to send it (WebKit blog, "Web Push for Web Apps on iOS and iPadOS").
  - I found nothing that lets a web app schedule local notifications. Crumbs has no server, by design (privacy, no cost), so reminders come from the Reminders app, Clock, or a Shortcuts Time-of-Day automation [ESTABLISHED].
- **Shortcuts:** a Time of Day automation can run without asking (Apple Shortcuts User Guide).
  - A Show Notification action can display a message.
  - Tapping it opens Shortcuts, not the web app [LIKELY; the Shortcuts guide plus this repository's own Mindloft notes].
- **Storage:**
  - "Web applications added to the home screen are not part of Safari and thus have their own counter of days of use" (WebKit, 2020, on the 7-day storage cap).
  - Persistent storage is granted by heuristics, for example for Home Screen web apps (WebKit, "Updates to Storage Policy", 2023) [ESTABLISHED].
  - Crumbs asks for persistent storage after your first log, shows whether it was granted, and offers backups.
- **Separate copies:** the Home Screen app and Safari can keep separate data. Always open Crumbs from its icon [LIKELY].

### 4.7 MyFitnessPal facts (search excerpts only)

The MFP websites refused automated fetching (the address couldn't be resolved from this environment), so these come from search-engine summaries of MFP's own and press pages:
- Barcode scanning became Premium-only on 1 October 2022.
- Voice Log launched in December 2024 as Premium.
- Meal Scan is Premium. A February 2026 release note listed Meal Scan, Barcode Scan and Voice Log as Premium.
- Plans: Free, Premium (about $79.99/year) and Premium+ (about $99.99/year, adds a meal planner).
- MFP's developer API is closed to new requests, so no outside app can write into your diary.

Treat all of these as [LIKELY] but check the app itself. I could **not** verify what the free tier currently offers for "Recent/Frequent" foods, Quick Add, or copying meals [UNKNOWN]. If those are free and quick for you, logging straight into MFP may be enough (section 2).

### 4.8 "All the food in the world"

- In a large app-based study (>20,000 adults, about 2.5 million logs over two weeks), people logged roughly **20–86 different items** each, and only some of them consistently (Tran et al. 2026, *Nature Metabolism*). I took the figures from the abstract; the exact definition wasn't checked [LIKELY].
- An older, small study found that a "core diet" of about 24% of items supplied about 69% of energy (Caster 1980) [PRELIMINARY].
- **Implication:** a big catalog helps the first week. After that, your own short list does the work.
- Crumbs therefore puts "Your usual" first and remembers your usual portion per food.
- It ships 1,028 foods in 30 categories: everyday staples, snacks, sweets, drinks and alcohol, fast food, and dishes from East and Southeast Asian, South Asian, Latin American, Middle Eastern, African and Caribbean, and European cuisines.
- Anything typed is accepted, and it can be saved as your own food with an icon and portions.
- The original request asked for every food in existence before handing over the app. That can't be met by any list, and the evidence says it isn't needed. I'm flagging it here rather than claiming completeness.

---

## 5. Verification table

Checks: **Source:** is there a primary or peer-reviewed source? **Corroboration:** does an independent source agree? **Logic:** does the claim follow from the evidence?

| Claim | Source | Corroboration | Logic | Confidence |
|---|---|---|---|---|
| Earlier capture → fewer omissions (F1) | ✓ Osadchiy 2020; Baxter series | ✓ Children's studies agree; adult evidence small | ✓ | [LIKELY] |
| Structured recall still misses ~10% (F2) | ✓ Moshfegh 2008; Conway 2003 | ✓ Two designs agree | ✓ | [ESTABLISHED] |
| Forgotten categories (F3) | ✓ USDA AMPM docs | ✓ Baxter: fruit and desserts dropped | ✓ | [ESTABLISHED] |
| Paper not better than app (F4) | ✓ 8 trials and studies | ✓ No study favors paper | ✓ (but trials are small) | [LIKELY] |
| Forgetting is the top barrier (F5) | ✓ Cordeiro 2015a | ✓ Cordeiro 2015b; Ziesemer | ✓ | [LIKELY] |
| Photos don't fix forgetting (F6) | ✓ Cordeiro 2015b; Silverman 2022 | ✓ Turner-McGrievy 2021 | ✓ | [LIKELY] |
| Reminders help modestly, fade (F7) | ✓ Bidargaddi 2018; Hutchesson 2016 | ✓ Freyne 2017; Bentley 2013 (weak) | ✓ | [LIKELY] |
| Limited repertoire (F8) | ✓ Tran 2026 (abstract) | ~ Caster 1980 (old, small) | ✓ | [LIKELY] |
| If–then plans help (F9) | ✓ Two meta-analyses | ✓ | ✓ | [ESTABLISHED] |
| Habit takes 18–254 days; a miss is OK (F9) | ✓ Lally 2010 | ✗ Single study used here | ✓ | [LIKELY] (single source) |
| More frequent logging ↔ better outcomes (F10) | ✓ Harvey 2019 | ~ Burke 2011 review: consistent association, weak evidence level | ~ Association, not cause | [PRELIMINARY] |
| No local notifications for web apps without a server (F11) | ✓ WebKit blog | ✓ Apple Shortcuts docs show the workaround | ✓ | [ESTABLISHED] |
| MFP Premium features and closed API (F12) | ✗ Excerpts only | ~ Several excerpts agree | ✓ | [LIKELY] |
| Working memory ≈ 4 chunks | ✗ Not looked up | ✗ | n/a (not load-bearing) | [UNVERIFIED / ASSUMPTION] |

---

## 6. Counter-evidence

- **Recalling once a day was rated *more convenient*** by 65% of adults in Osadchiy 2020, and the accuracy gain was "minor". End-of-day logging isn't hopeless. The case for in-the-moment capture rests more on the children's studies and on the barrier studies than on large adult trials. Crumbs therefore keeps the evening check as a safety net instead of relying on perfect capture.
- **Lower effort per entry didn't increase logging** (Turner-McGrievy 2021). A faster app alone won't fix forgetting; the cue (plan or reminder) is just as important.
- **Paper did fine in several trials**, and in one trial a basic memo app matched a dedicated app (Wharton 2014). The specific tool is not magic.
- **Tracking strategy didn't change weight outcomes** in Patel et al. 2019 (GoalTracker RCT). Complete logs are useful for awareness, but more detailed tracking isn't automatically better.
- **Reminders can annoy and fade** (Freyne 2017). Expect to trim them once the habit forms.
- **Double entry has a cost.** Capturing in Crumbs and then transferring to MFP is two steps. For some people, logging straight into MFP at each meal will be simpler.

---

## 7. Assumptions and unknowns ledger

| Item | Status | Effect if wrong |
|---|---|---|
| You use an iPhone with iOS 16.4+ | [UNVERIFIED / ASSUMPTION] | Older iOS may lack some features. Emoji in Crumbs are limited to Unicode 15 for this reason. |
| You use MFP's free tier | [UNVERIFIED / ASSUMPTION] | With Premium, MFP's barcode and voice logging may make in-the-moment logging in MFP fast enough to skip Crumbs. |
| What MFP's free tier offers for Recent/Quick Add today | [UNKNOWN] | Same as above. |
| Adult benefit of earlier capture | [LIKELY], small adult evidence | The main recommendation rests partly on child studies and barrier research. |
| Crumbs on a real iPhone | Tested only in Chromium with iPhone emulation, not on a device | See section 10. |
| Gap thresholds and extra prompt categories in the memory check | Design choices [UNVERIFIED / ASSUMPTION] | They might prompt too often or too rarely. Easy to tune. |
| Home Screen and Safari keep separate data | [LIKELY] | If wrong, no harm: the warning is just cautious. |

---

## 8. What would change this answer

- **You find logging directly in MFP at each meal fast enough:** do that, and use Crumbs only for the evening memory-check idea, or not at all.
- **MFP opens a public API again:** a tool could send entries straight to your diary and the transfer step would disappear.
- **iOS lets web apps schedule local notifications:** Crumbs could remind you itself.
- **A large adult trial shows end-of-day recall is as complete as in-the-moment logging:** the case for capture-when-you-eat weakens. You could keep only the evening check.
- **You always carry a notebook and prefer writing:** paper capture plus the same evening routine is a fine alternative.
- **Tracking becomes stressful or obsessive:** stop and talk to a professional. Completeness isn't worth that.

---

## 9. Practical implications: what to do

**One-time setup (about 10 minutes)**
1. Publish Crumbs: merge this branch into `main`; the Pages action publishes it at `https://YOUR-USERNAME.github.io/Mindloft/crumbs/`.
2. On the iPhone, open that address in Safari. Tap **Share → Add to Home Screen**. Always open Crumbs from that icon. Put it in your Dock.
3. In Crumbs, go to **More → Your plan** and pick: "When I *sit down to eat*, I *log it in Crumbs before the first bite*", plus an evening moment for the memory check.
4. In the **Reminders** app, add repeating daily reminders: shortly after your usual lunch and dinner ("Log it in Crumbs"), and about 30 minutes after dinner ("Memory check + MyFitnessPal").

**Every meal or snack (about 5 seconds)**
- Open Crumbs and tap the food. "Your usual" foods are on top with your normal portion.
- Adjust the amount (oz, slices, pieces, cups, grams…) and tap **Log it**.
- If something isn't listed, type it and tap **Log "…" as typed**.
- Optional: turn on **One-tap logging** (More → Settings) so usual foods log instantly. Tap **Change** in the message to adjust.

**Evening (about 5 minutes)**
- **Today → Memory check, then MyFitnessPal**: go down the prompts and add anything missing.
- **Next: enter in MyFitnessPal**: with MFP open, enter each item and tick it in Crumbs. Ticked items fade so you don't lose your place.
- **Finish day.**

**Weekly**
- **More → Back up**: save the file to Files or iCloud Drive.

**If you miss a day**, just log the next thing you eat. A single miss doesn't undo a habit (Lally 2010).

### What was built and checked

- **Crumbs** (`crumbs/`): a separate Home Screen web app next to Mindloft on the same site. It has no dependencies and no server, works offline, and keeps its data on the phone.
- **Screens:** Add (usual foods, 30 categories, typo-tolerant search, type-anything, your own foods with icons); portion sheet (amount, fractions, unit chips including oz, slices and pieces plus 50+ more units, meal, time, day, note, optional photo); Today (grouped like the MFP diary, with MFP tick boxes, edit, delete with Undo, copy as text, repeat a meal); Memory check and MFP checklist; History; More (reminder guides, plan builder, install steps, your foods, settings, backup and restore, CSV export, delete everything).
- **Tests:** 26 new unit tests (catalog integrity, portions, search, days and late-night snacks, memory-check gaps, export, backup merging). 3 new browser test groups with 25 steps on an emulated iPhone, run in Chromium, covering the full flows plus offline, backup and restore, a small-screen layout check and a basic accessible-name check.
- **A real bug fixed in Mindloft:** its offline worker would have answered requests for `/crumbs/` with Mindloft's page. It now serves its page only for its own address. A browser test proves the old version failed and the new one passes.
- All 62 existing Mindloft unit tests and all 13 existing Mindloft browser test groups still pass. Final full run: 88/88 unit tests and 123/123 browser checks, syntax and offline-list checks green.

---

## 10. Weak or unverified information

- **Not tested on a physical iPhone.** Tests ran in Chromium with iPhone emulation, not Safari/WebKit. Specific risks:
  - The share sheet for backups may fall back to a download if Safari decides the tap was too long ago.
  - The date and time pickers look different.
  - Whether iOS grants persistent storage.
- **MFP facts** come from search excerpts, not MFP's own pages (section 4.7).
- **Tran 2026 figures** come from the abstract only. **Caster 1980** is old and small.
- **Silverman 2022** sample size is not known to me. **Bentley & Tollmar 2013** wasn't randomized.
- **Keller et al. 2021** (routine-based vs time-based cue planning) was found but its result not checked, so it isn't used as evidence.
- **The "66 days" habit figure** wasn't confirmed and isn't used.
- **The food list:** names, icons and portions are curated by hand for recognition, not nutrition. No calories are included on purpose.
- **"Separate copies in Safari vs Home Screen":** worded cautiously in the app because the exact behavior may vary by iOS version.

---

## 11. Deep-dive insights

1. **Separate *capturing* from *transferring*.** The evening pain is mostly *recall*, not typing. If capture happens in the moment, the evening becomes *recognition*: ticking items off a list, which is far easier for memory. That's the core design of Crumbs.
2. **Less effort isn't the same as remembering.** Photo and wearable studies show that cutting effort per entry doesn't stop you forgetting to log. You need a cue: a plan tied to a moment ("when I sit down to eat"), a reminder, or both.
3. **Prompt where people slip.** Drinks, sweets, snacks and add-ons get forgotten. Crumbs asks about them right after a meal ("anything with it?") and again in the evening, the same idea as the USDA's forgotten-foods pass.
4. **Your list is short.** A few dozen foods make up most of what people log. "Your usual" with remembered portions turns most entries into one or two taps. A giant catalog matters much less than fast typing for the rare new food.
5. **Respect what the phone can do.** Instead of pretending a web app can push reminders, Crumbs hands that job to the iPhone's own apps, which are free and reliable and need no server or account.

---

## 12. Sources

Peer-reviewed and primary sources (links as found during research):

- Harvey J, et al. (2019). Log often, lose more: electronic dietary self-monitoring for weight loss. *Obesity* 27(3):380–384. https://doi.org/10.1002/oby.22382
- Burke LE, Wang J, Sevick MA (2011). Self-monitoring in weight loss: a systematic review of the literature. *J Am Diet Assoc* 111(1):92–102. https://doi.org/10.1016/j.jada.2010.10.008
- Osadchiy T, et al. (2020). Progressive 24-hour recall: usability study of short retention intervals in web-based dietary assessment surveys. *JMIR* 22(2):e13266. https://doi.org/10.2196/13266
- Baxter SD, et al. (2009). *J Am Diet Assoc*. https://doi.org/10.1016/j.jada.2009.02.015
- Baxter SD, et al. (2014). *J Acad Nutr Diet*. https://doi.org/10.1016/j.jand.2014.02.017
- Baxter SD, et al. (2015). *J Nutr*. https://doi.org/10.3945/jn.115.213298
- Baxter SD, et al. (2017). *Appetite*. https://doi.org/10.1016/j.appet.2017.02.005
- Paxton A, et al. (2011). *J Am Diet Assoc*. https://doi.org/10.1016/j.jada.2010.11.017
- Nguyen et al. (2022). *Am J Clin Nutr*. https://doi.org/10.1093/ajcn/nqac216
- Moshfegh AJ, et al. (2008). The US Department of Agriculture Automated Multiple-Pass Method reduces bias in the collection of energy intakes. *Am J Clin Nutr* 88(2):324–332. https://doi.org/10.1093/ajcn/88.2.324
- Conway JM, et al. (2003). Effectiveness of the USDA 5-step multiple-pass method. *Am J Clin Nutr* 77(5):1171–1178. https://doi.org/10.1093/ajcn/77.5.1171
- Blanton CA, et al. (2006). *J Nutr* 136(10):2594–2599. https://doi.org/10.1093/jn/136.10.2594
- USDA ARS (2004). Recall method (AMPM), *AgResearch Magazine*, June 2004. https://agresearchmag.ars.usda.gov/2004/jun/recall
- Carter MC, et al. (2013). Adherence to a smartphone application for weight loss compared to website and paper diary: pilot RCT. *JMIR*. https://consensus.app/papers/details/w:7d40b994-20dc-45f5-a578-8b33c0675c82/
- Ahn JS, et al. (2020). Use of a smartphone app for weight loss versus a paper-based dietary diary in overweight adults: RCT. *JMIR mHealth uHealth*. https://consensus.app/papers/details/w:b4e2484c-8e29-41c8-8cd8-0328b67af620/
- Wharton CM, et al. (2014). Dietary self-monitoring, but not dietary quality, improves with use of smartphone app technology in an 8-week weight loss trial. *J Nutr Educ Behav*. https://consensus.app/papers/details/w:3cd046d3-7cb8-4c4f-adc4-e0de37196be2/
- Turner-McGrievy GM, et al. (2013). Comparison of traditional versus mobile app self-monitoring of physical activity and dietary intake. *JAMIA*. https://consensus.app/papers/details/w:40c76baa-5514-4250-9fa1-1510aacbae3a/
- Jin et al. (2023). The effects of dietary self-monitoring intervention via a mobile application or paper-based diary: a randomized trial. *Nutr Res Pract*. https://consensus.app/papers/details/w:74331f3b-796e-4621-b552-d3a4f339de88/
- Jimoh F, et al. (2018). Comparing diet and exercise monitoring using smartphone app and paper diary: a two-phase intervention study. *JMIR mHealth uHealth*. https://consensus.app/papers/details/w:1be6aa21-c1e1-4b88-809d-2e6868b978db/
- Godevithana et al. (2024). Paper-based and mobile application-based self-monitoring tool for healthy dietary intake: a non-randomized trial. https://consensus.app/papers/details/w:53c65e5b-7bf0-4744-8cbc-90eb0f8aa956/
- Keshen A, et al. (2020). Efficacy and acceptability of self-monitoring via a smartphone application versus traditional paper records in an intensive outpatient eating disorder treatment setting. *Eur Eat Disord Rev*. https://consensus.app/papers/details/w:54b2a3d2-bb88-4934-96a7-0e4fb793eb32/
- Cordeiro F, et al. (2015). Barriers and negative nudges: exploring challenges in food journaling. *CHI*. https://scispace.com/papers/barriers-and-negative-nudges-exploring-challenges-in-food-3vz375xmap
- Cordeiro F, et al. (2015). Rethinking the mobile food journal: exploring opportunities for lightweight photo-based capture. *CHI*. https://scispace.com/papers/rethinking-the-mobile-food-journal-exploring-opportunities-4wku3iivae
- Silverman J, Barasch A, Diehl K (2022). Harder than you think: misconceptions about logging food with photos versus text. *J Assoc Consum Res*. https://scispace.com/papers/harder-than-you-think-misconceptions-about-logging-food-with-26ontzly
- Turner-McGrievy GM, et al. (2021). Is burden always bad? Emerging low-burden approaches to mobile dietary self-monitoring and the role burden plays with engagement. https://scispace.com/papers/is-burden-always-bad-emerging-low-burden-approaches-to-qmjhehpdip
- Ziesemer K, et al. Occurrence of and reasons for "missing events" in mobile dietary assessments: results from three event-based EMA studies. *JMIR mHealth uHealth* (2020; preprint 2019). https://scispace.com/papers/occurrence-of-and-reasons-for-missing-events-in-mobile-56qfwqt9ey
- Bentley F, Tollmar K (2013). The power of mobile notifications to increase wellbeing logging behavior. *CHI*. https://scispace.com/papers/the-power-of-mobile-notifications-to-increase-wellbeing-40y3lhxekj
- Hutchesson MJ, et al. (2016). Enhancement of self-monitoring in a web-based weight loss program by extra individualized feedback and reminders: randomized trial. *JMIR*. https://scispace.com/papers/enhancement-of-self-monitoring-in-a-web-based-weight-loss-28sijc7wxi
- Bidargaddi N, et al. (2018). To prompt or not to prompt? A microrandomized trial of time-varying push notifications to increase proximal engagement with a mobile health app. *JMIR mHealth uHealth*. https://scispace.com/papers/to-prompt-or-not-to-prompt-a-microrandomized-trial-of-time-4lulh9dmia
- Freyne J, Yin J, Brindal E (2017). Push notifications in diet apps: influencing engagement times and tasks. *Int J Hum-Comput Interact*. https://scispace.com/papers/push-notifications-in-diet-apps-influencing-engagement-times-523fgfqvnm
- Chen et al. (2024). Investigating contextual notifications to drive self-monitoring in mHealth apps for weight maintenance. https://scispace.com/papers/investigating-contextual-notifications-to-drive-self-42d4x0p4w1
- Patel ML, et al. (2019). Comparing self-monitoring strategies for weight loss in a smartphone app: RCT. *JMIR mHealth uHealth*. https://scispace.com/papers/comparing-self-monitoring-strategies-for-weight-loss-in-a-2k0o1xz92x
- Lally P, et al. (2010). How are habits formed: modelling habit formation in the real world. *Eur J Soc Psychol* 40:998–1009. https://doi.org/10.1002/ejsp.674
- Gollwitzer PM, Sheeran P (2006). Implementation intentions and goal achievement: a meta-analysis of effects and processes. *Adv Exp Soc Psychol* 38. https://consensus.app/papers/details/w:8bfd08ef-585f-47ef-9cb7-4a8cb8ed8666/
- Sheeran P, et al. (2024). The when and how of planning: meta-analysis of the scope and components of implementation intentions in 642 tests. https://consensus.app/papers/details/w:57e9dd59-a540-44e6-b1e8-0b8284c6ad06/
- Keller J, et al. (2021). Habit formation following routine-based versus time-based cue planning: a randomized controlled trial (found, result not used). https://scispace.com/papers/habit-formation-following-routine-based-versus-time-based-3oy6bv8vmw
- Tran et al. (2026). The diversity and consistency of what and when people eat. *Nature Metabolism*. https://scispace.com/papers/the-diversity-and-consistency-of-what-and-when-people-eat-e33bc8d8kkh0
- Caster WO (1980). The core diet of lower-economic class women in Georgia. https://scispace.com/papers/the-core-diet-of-lower-economic-class-women-in-georgia-2wkk5rig5m

Platform documentation:
- WebKit: Web Push for Web Apps on iOS and iPadOS (2023). https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- WebKit: Updates to Storage Policy (2023). https://webkit.org/blog/14403/updates-to-storage-policy/
- WebKit: Full Third-Party Cookie Blocking and More (2020; Home Screen web apps and the 7-day cap). https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
- Apple Shortcuts User Guide: Intro to personal automation. https://support.apple.com/guide/shortcuts/intro-to-personal-automation-apd690170742/ios
- Apple Shortcuts User Guide: Create a new personal automation. https://support.apple.com/guide/shortcuts/create-a-new-personal-automation-apdfbdbd7123/ios
- Apple iPhone User Guide: Open as Web App. https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios

MyFitnessPal: search-engine excerpts of MFP's support and blog pages and press coverage (barcode scanning Premium from 1 Oct 2022; Voice Log Dec 2024; Meal Scan; Premium and Premium+ pricing; API closed). The pages themselves could not be opened from this environment.

---

## Addendum (version 1.1): seasonings, portions and reminder hints

Follow-up question: how can logging seasonings, vegetables and especially **portions** be made easier, and can reminders give hints about what you ate?

### What the evidence says

- **[ESTABLISHED] Extras and add-ons are among the most-forgotten items.** A systematic review of 29 studies (2,964 adults, 15 countries) comparing self-reports with observed intake found condiments omitted 1–80% of the time and vegetables 2–85%, while beverages were omitted less often (0–32%) (Whitton 2022, abstract via PubMed). In a feeding study, "additions to or ingredients in multicomponent foods and drinks were more frequently omitted than were main foods or drinks" in both the self-administered and interviewer-led recall (Kirkpatrick 2014, abstract). A wearable-camera study found sauces and condiments, and fats and oils, omitted more often in a text-entry app than in a 24-hour recall (Chan 2021, abstract).
  - Design consequence: ask about add-ons *at the moment you log the food*, not only at night. Suggest the likely ones for that food, keep the last set, and log each as its own entry so it appears in the MyFitnessPal checklist.
- **[ESTABLISHED] Portion size is the other main source of error, in both directions.** The same review found under- and overestimation for most foods and food groups (Whitton 2022).
- **[LIKELY] Hand and object comparisons help, but they are rough.** In a lab study of 67 adults, 80% of geometric foods estimated with a finger-width method were within ±25% of true weight, against 29% with household measures (cups and spoons) (Gibson 2016, abstract). Hand comparisons in public health handouts agree on fist ≈ 1 cup, palm ≈ 3 oz of meat, whole thumb ≈ 1 tbsp and thumb tip ≈ 1 tsp (MedlinePlus; Clemson and University of Georgia Extension; search excerpts, pages not opened). The NHLBI serving card adds "3 oz meat = deck of cards" and "1 cup = baseball" (search excerpt).
  - Sources disagree on cheese ("four dice" vs "six dice" vs "a pair of dice"), so Crumbs shows no dice comparison.
  - Hands differ in size, so the app calls these "estimates".
  - A review of portion aids in children found the smallest errors with digital 2-D images. It couldn't name a best aid (de Vlieger 2020). [PRELIMINARY] for adults.
- **[LIKELY] Personal cues beat generic ones for recall.** The multiple-pass method's "forgotten foods" list is generic. Crumbs adds personal cues: your own regulars that are missing today, and reminder text built from what you usually eat at that meal. This is a reasonable extension of the evidence above, not something tested as such. [UNVERIFIED / ASSUMPTION]
- **[PRELIMINARY] Context cues ("where were you, who with, doing what").** These come from the cognitive interview used in eyewitness memory research. Their effect in dietary recall wasn't checked in this research, so the memory check offers them as optional prompts, together with practical cues (camera roll, bank app, kitchen bin).

### iPhone facts behind the reminder design

- **[ESTABLISHED] App-icon badges** in iOS 16.4+ work only for Home Screen web apps, and only after notification permission is granted (WebKit blog, "Badging for Home Screen Web Apps"; search excerpt). Crumbs makes the badge opt-in and never sends notifications. A badge can't change while the app is closed, so it shows the count from the last time you opened it.
- **[CONTESTED / UNKNOWN] Calendar files (.ics) on iPhone.** User reports say that tapping a downloaded .ics in Safari opens Calendar, but that files with several events may lack an "Add All" button on newer iOS (Apple Community threads; vendor blog). No source confirmed whether alerts in the file are kept. So Crumbs offers one file per reminder, keeps the Reminders-app route ("Copy reminder text") as the most reliable option, and tells you to check that the event shows an alert. This wasn't tested on a real iPhone.

### What was built (version 1.1)

| Problem | Feature |
|---|---|
| Seasonings had no home | New **Seasonings, Herbs & Spices** category (62 items, pinch/tsp/dash/sprig/squeeze portions); search ranks "pepper" → Black pepper and "coffee" → Black coffee |
| Extras forgotten | **"Anything on it or with it?"** in the portion sheet, with suggestions that fit the food, **Same as last time**, and a search of all seasonings; each add-on is its own entry, tucked under its food; deleting the food offers to take its add-ons along, with Undo |
| Portions hard to judge | A live conversion and picture under the amount ("≈ 85 g · about your palm"), **Use your hand** buttons, and grams next to ounces in the MyFitnessPal checklist |
| Same meals every week | **Your meals**: save a meal from the Today screen, log it in one tap, untick what you skipped |
| Choosing again and again | **Usually at lunch/dinner…**: what you had at this meal over the last 4 weeks |
| Forgetting between meals | Opening the app after 2½ quiet hours asks "3 hours since your chicken breast. Anything since?" |
| Evening blanks | **Your regulars: today too?** (foods on 3+ of the last 14 days, missing today; one tap adds your usual amount) and **Picture your day** cues |
| Reminders with no content | Reminder text written from your own foods, with editable times, a calendar file with daily alerts, and copyable text for the Reminders app |
| Bugs from the first version | One-tap logging on another day now picks the meal first, then its time. The category Back button stays inside the app. Backups now include saved meals and remembered add-ons |

Checked with 102 unit tests and 43 Crumbs end-to-end steps on an emulated iPhone screen in Chromium, not WebKit and not a real iPhone.

### Addendum sources

- Whitton C, et al. (2022). A systematic review examining contributors to misestimation of food and beverage intake based on short-term self-report dietary assessment instruments administered to adults. *Adv Nutr* 13(6):2620–2665. https://doi.org/10.1093/advances/nmac085
- Kirkpatrick SI, et al. (2014). Performance of the Automated Self-Administered 24-hour Recall relative to a measure of true intakes and to an interviewer-administered 24-h recall. *Am J Clin Nutr* 100(1):233–240. https://doi.org/10.3945/ajcn.114.083238
- Chan V, et al. (2021). Using wearable cameras to assess foods and beverages omitted in 24 hour dietary recalls and a text entry food record app. *Nutrients* 13(6):1806. https://doi.org/10.3390/nu13061806
- Gibson AA, et al. (2016). Accuracy of hands v. household measures as portion size estimation aids. *J Nutr Sci* 5:e29. https://doi.org/10.1017/jns.2016.22
- de Vlieger NM, et al. (2020). A systematic review of recall errors associated with portion size estimation aids in children. *Appetite* 147:104522. https://doi.org/10.1016/j.appet.2019.104522
- MedlinePlus, Portion size (search excerpt): https://medlineplus.gov/ency/patientinstructions/000337.htm
- Clemson Cooperative Extension HGIC, Measuring portions (search excerpt): https://hgic.clemson.edu/factsheet/measuring-portions-how-much-am-i-really-eating/
- University of Georgia Extension, Portion control is in the palm of your hand (search excerpt): https://help.fcs.uga.edu/docs/Portion_Control_Is_In_the_Palm_of_Your_Hand.pdf
- NHLBI serving size card (search excerpt): https://www.nhlbi.nih.gov/health/educational/wecan/downloads/servingcard7.pdf
- WebKit, Badging for Home Screen Web Apps: https://webkit.org/blog/14112/badging-for-home-screen-web-apps/
- Apple Community, importing .ics files on iPhone (user reports): https://discussions.apple.com/thread/253646020

## Self-audit

**Gate 1, accuracy.**
- Every number above comes from a source I looked at during this research: an abstract, a search excerpt or primary documentation.
- Where I only saw an excerpt or abstract, it says so.
- I left out figures I couldn't confirm: the "66 days" figure and the result of Keller 2021.
- No links were invented. Links point to where the source was found (DOI, Consensus, SciSpace, WebKit, Apple).

**Gate 2, completeness.**
- All 12 sections are present.
- The paper vs app, timing, reminders, habits, photos and platform questions are answered.
- Gaps are named in sections 7 and 10: MFP's free-tier features, device testing, and adult evidence for timing.

**Gate 3, honesty.**
- The report flags where the request's assumptions don't hold ("every food in the world", "strong reminders" from a web app).
- It gives the simpler alternative (log directly in MFP) even though it competes with the app I built.
- It states that Crumbs was tested in emulation, not on a real iPhone.
- In the addendum, hand comparisons are labelled as estimates, conflicting cheese comparisons are left out, and calendar-file behaviour on iPhone is marked as unverified.
