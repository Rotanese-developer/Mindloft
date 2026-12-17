# Mindloft

Your own private second brain. It works offline, syncs across your devices, and runs from your iPhone's Home Screen like an app. There's no subscription, no account with us, and no tracking. Your notes stay on your devices unless you turn on sync.

Mindloft is an original app. It isn't affiliated with Capacities, it uses no code, art or text from Capacities, and it uses no third-party code at all. It can import your Capacities export.

---

## Also in this repository: Crumbs, a quick food log

**Crumbs** (in `crumbs/`) is a separate small app for logging what you eat *when you eat it*, so you don't have to rebuild the whole day from memory at night before entering it in MyFitnessPal.

- **Two taps to log:** about 1,090 foods with icons, in 31 categories (fruit, vegetables, bread, rice and pasta, meat, fish, eggs, dairy, snacks, chocolate and candy, desserts, drinks, alcohol, fast food, dishes from Asia, India, Latin America, the Middle East, Africa and Europe, sauces, and **seasonings, herbs and spices**). Search forgives typos. Anything missing can be typed in or saved as your own food with an icon.
- **Seasonings and extras without extra work:** the portion sheet asks "Anything on it or with it?" and suggests what fits the food (salt, pepper, olive oil and garlic powder for chicken; creamer and sugar for coffee; dressing and croutons for a salad). Tap to add, adjust the amount (a pinch, a tsp, a tbsp), or search all 62 seasonings. Each one is logged as its own entry, tucked under its food. Next time, **Same as last time** adds them in one tap.
- **Portions you can picture:** oz, slices, pieces, cups, grams, handfuls, cans and more. Every amount shows a conversion and a picture ("3 oz ≈ 85 g · about your palm (a deck of cards)"), and **Use your hand** sets it for you: fist ≈ 1 cup, palm ≈ 3 oz of meat, thumb ≈ 1 tbsp, thumb tip ≈ 1 tsp. It remembers how much you usually have.
- **Less tapping for what you eat often:** "Usually at lunch" shows what you've had at this meal before. **Your meals** saves a whole meal from the Today screen; one tap logs it again, and you untick anything you skipped. An optional one-tap setting logs your usual amount straight away.
- **Hints while you still remember:** when you open Crumbs after a quiet few hours it asks "3 hours since your chicken breast. Anything since?", with one-tap drink, snack, sweet and fruit links.
- **Evening memory check:** your "regulars" that are missing today (one tap adds the usual amount), prompts for the things people most often forget (drinks, sweets, snacks, sauces, oil and seasonings, bites and tastes), gaps in your day, and cues to picture where you were, plus checking your photos and bank app.
- **MyFitnessPal checklist:** the day is grouped like your diary (Breakfast, Lunch, Dinner, Snacks), ounces show grams, and you tick each item off as you enter it. An optional number on the app icon counts what isn't entered yet.
- **Reminders that carry hints:** Crumbs writes reminder text from what you usually eat ("Usually: burrito bowl. Oil, butter, sauce, dressing or seasoning on it? A drink with it?"). Add it to Calendar as daily events with alerts, or copy it into the Reminders app. The app shows how.
- **Your data stays on the phone.** It works offline, has backup and restore and a CSV export, and has no account and no tracking. It isn't affiliated with MyFitnessPal.

**Install:** Crumbs is published at **https://rotanese-developer.github.io/Mindloft/crumbs/** by the "Publish app" action whenever `main` changes. Open it in Safari, then tap **Share → Add to Home Screen → Add**. It installs as its own app next to Mindloft and keeps separate data. Always open it from the Home Screen icon: Safari and the icon keep separate copies of your data.

Why it works this way, with sources: [`docs/CRUMBS-RESEARCH-REPORT.md`](docs/CRUMBS-RESEARCH-REPORT.md).

---

## What's in it

| Area | What you get |
|---|---|
| Notes | Unlimited pages, daily notes, and these object types: Book, Podcast, Weblink, Person, Image, Video, Audio, PDF, File, AI chat and Query. You can add your own types with their own properties. |
| Editor | Headings, bullets, numbered lists, to-dos with due dates, quotes, code and charts. It also has indent/outdent, undo/redo, select all, `[[links]]`, `#tags` and `@mentions`. A keyboard toolbar has to-do, outdent, indent, #, +, @, list and hide-keyboard buttons, and a clipboard keeps your last 5 copied blocks. |
| Word count | Each note's **Properties** tab shows words, sentences, paragraphs, characters, characters without spaces, reading time, created/updated dates and block count. |
| Quick capture | Tap the **+** in the tab bar. Captures go to your Brain Dump unless you choose another note. |
| Tags | Brown tag pills, tag pages, and tags shared across spaces. |
| Spaces | Keep School, Work, Personal and so on apart. You can link spaces so they share notes, tags and search. |
| Search | Searches everything: notes, tags, properties, AI chats, and every action, such as "New book", "Record audio note", "Sync now" or "Change theme". It shows recently opened items, and choosing a result takes you to **the exact place** of the text and highlights it. |
| Tasks | All to-dos in one list, grouped as Overdue, Today, Tomorrow, Next 7 days, Later and No date, plus a Done view. You can check them off right there. |
| Calendar | Daily notes, due tasks and notes created on each day, by month. |
| Map | A map of your notes, links and tags, for the whole space or one note. Its toolbar shows or hides labels and tags, downloads a picture, fits to screen, zooms in and out, and opens filters (tags, types, unconnected notes, linked spaces). |
| Charts | Bar, line and donut chart blocks inside notes. The Insights page charts notes per week, objects by type, and tasks done per week, with a table view for each chart. |
| Media | Photos, videos, audio, PDFs and files. You can record audio in the app. On iPhone, "take photo or video" opens the camera. |
| AI assistant | Claude (Sonnet 5.5 / Opus 5.5 / Haiku 5.5), Gemini, OpenRouter (with free models, including DeepSeek) or DeepSeek, using your own key. It can search your notes to answer. Chats are saved and searchable. A message limit you set (default 7, resetting at 7:30 AM and 7:30 PM) keeps use in check. |
| Looks | Light, Light Dimmed, Dark, Dark Dimmed, **Midnight (high contrast)** in navy and black, and custom themes you import as JSON. You can follow the device's light/dark setting, and there's a text-size slider. |
| Start-up | Always open your Brain Dump, today's note, or any note or image you choose. |
| Sync | Automatic **encrypted GitHub sync**, or a **sync file in iCloud Drive**. Use either or both. |
| Your data | Full backup and restore (.zip), Markdown export readable by any notes app, and import from Capacities, Obsidian, Bear or any folder of Markdown files. |

---

## 1. Put it on your iPhone (one time, about 10 minutes)

The app has to live at a web address once, so Safari can install it. GitHub Pages hosts it for free. Only the app's code goes there. **Your notes never do.**

1. On github.com, create a new repository called `mindloft` and make it **Public**. GitHub Pages is free only for public repositories; private ones need GitHub Pro. The code holds no personal data.
2. Put this project's files in it. I can push them for you if you add the repository to this session, or you can upload them on github.com.
3. In the repository, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. Open the **Actions** tab. The "Publish app" job runs its checks and publishes the app in a minute or two. Your app is then at
   `https://YOUR-USERNAME.github.io/mindloft/`
5. On your iPhone, open that address in **Safari**. Tap **Share → Add to Home Screen**, leave **Open as Web App** on if you see it, and tap **Add**.
6. Open Mindloft from its new icon. It runs full screen and works offline from now on.
7. In Mindloft, go to **Settings → Data & backup** and tap **Ask to keep my data**. This asks iOS not to clear the app's storage.

You don't need the App Store, an Apple developer account or a licence for your own use.

> **Important on iPhone:** the Home Screen app keeps its data separately from Safari. Use the Home Screen app as your main place, and keep sync or backups on. Removing the icon may delete its data.

Updates: when a new version is published, the app shows "A new version of Mindloft is ready". Tap **Update**.

---

## 2. Bring in your Capacities notes

1. In Capacities, so images and files are included:
   - Go to **Settings → Offline & Sync → Media loading → Everything**.
   - Wait until the media has downloaded. A computer is easiest.
2. In Capacities, export your notes:
   - Go to **Settings → Full Export → Manual Full Export**.
   - You get a `.zip`. On iPhone, save it to the Files app.
3. In Mindloft, open **Settings → Data & backup**. Under **Import**, tap **Choose export .zip…** and pick the zip.
4. A preview shows your spaces, how many notes of each type, new object types, and any warnings. Tap **Import**.

This brings in your spaces, object types, properties, tags, daily notes, links between notes, images and files. Collections become tags. If a note with the same title already exists in the same space, you can skip it; daily notes for the same day are merged.

This uses only your own export file. It never logs into or reads your Capacities account.

---

## 3. Sync between your devices

Pick one or both. Both merge changes note by note:
- Edits to different notes always combine.
- If the same note was changed on two devices, the newer edit wins. The other edit is kept as a "conflict copy" note, so nothing is lost.
- An edit wins over a deletion.

### A. GitHub: automatic and encrypted (recommended)

Works on iPhone, iPad, Mac, Windows and Android.

1. On github.com, create a **second, Private** repository, for example `mindloft-sync`. Leave it empty. Keep it separate from the app's public repository.
2. Create a token: **GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
   - Repository access: **Only select repositories** → `mindloft-sync`.
   - Permissions: **Contents → Read and write**.
   - Pick an expiry date.
3. In Mindloft, go to **Settings → Sync → GitHub**:
   - Enter your username, the repository name and the token.
   - Then choose a **passphrase**.
4. On every other device, do step 3 with **the same passphrase**. Each device can use the same token or its own.

Everything is encrypted on your device with your passphrase before upload (AES-256-GCM), so GitHub only stores scrambled data.

**Write the passphrase down somewhere safe. If you lose it, nobody can decrypt your synced notes.** Your devices still have their own copies.

Sync runs when the app opens, about a minute after you stop typing, and when you leave the app. The dot at the top shows whether you're synced. Photos and files up to 40 MB each sync; larger ones stay on the device where you added them, and backups still include them.

When the token expires, open **Settings → Sync → New token** and paste a new one.

### B. iCloud Drive sync file (no GitHub needed)

1. On device A, go to **Settings → Sync → Save sync file**. In the share sheet, choose **Save to Files → iCloud Drive**.
2. On device B, go to **Settings → Sync → Open sync file…** and pick it. Changes merge in.
3. Save it again from B, replacing the old file, so A can pick up B's changes.

You can encrypt the file with a passphrase. On a Mac or PC (Chrome/Edge), you can link the file once and then tap **Sync with linked file**.

---

## 4. Your AI assistant

Go to **Settings → AI assistant**, pick a provider and paste your key.

| Provider | Models | Cost | Where to get a key |
|---|---|---|---|
| Claude | Sonnet 5.5 (default), Opus 5.5, Haiku 5.5 | Paid per use | Claude Console → API keys |
| Gemini | Whatever your key can use (listed automatically) | Free tier with limits, paid above it (check Google's current terms) | Google AI Studio |
| OpenRouter | Hundreds, including DeepSeek. Models ending in `:free` cost nothing but have daily limits. | Free or paid per model | openrouter.ai |
| DeepSeek | DeepSeek Chat, DeepSeek Reasoner | Paid per use, low prices | DeepSeek platform |

What gets sent, and when:
- Only when you press Send: your message, the chat so far, and the few notes that **Search my notes** picks (you can turn that off).
- The first time you use each provider, Mindloft asks you to confirm.
- Your key stays on the device. It's never synced and never put in backups.

### Message limit

To keep costs and habits in check, the assistant allows **7 messages per period** by default. A new period starts at each **reset time**, by default **7:30 AM and 7:30 PM**, and each reset gives you the full 7 again. The chat shows how many are left and when the next reset is. When none are left, Send is turned off until the next reset, and what you typed stays in the box.

Change it in **Settings → AI assistant → Message limit**:
- the number of messages per period (1–500)
- the reset times: edit them, add up to 6, or remove them (keep at least one). **Keep one reset time for a strict "7 per 24 hours".**
- turn the limit off completely

What counts:
- Every message counts the same, short or long. So do Retry, Regenerate and the Test button.
- A message counts once the AI service answers. It doesn't count if the service never answers (no connection, a wrong key, a server error) or you press Stop before any text appears.
- Deleting a chat doesn't give messages back.
- With sync on, messages sent on your other devices count too. The limit settings themselves are set on each device.

---

## 5. Open it fast

**Start-up note.** In **Settings → Startup**, choose "Always open my Brain Dump", today's note, or any note or image.

**Links for the Shortcuts app.** **Settings → Home Screen & Shortcuts** lists links you can copy, such as:

| Link (after your app address) | Opens |
|---|---|
| `#/capture` | Quick capture |
| `#/capture?text=TEXT` | Quick capture with text filled in |
| `#/braindump` | Brain Dump |
| `#/today` | Today's daily note |
| `#/search?q=WORDS` | Search |
| `#/new/page` | A new page |
| `#/tasks` | Tasks |
| `#/ai/new?q=QUESTION` | A new AI chat with your question |
| `#/graph` | The map |

In Shortcuts, add **URL**, then **Open URLs**. You can run the shortcut from the Home Screen, a widget, Siri, Back Tap or the Action button.

> **iPhone limitation:** Shortcuts opens links in **Safari**, not in the Home Screen app, and Safari has its own separate copy of Mindloft. To make a shortcut's capture reach your Home Screen app, turn on GitHub sync in both. Inside the Home Screen app, the **+** button is the fastest capture. Android and desktop Chrome/Edge also show quick actions when you long-press or right-click the icon. I couldn't confirm that iOS shows them, so don't count on that on iPhone.

**Keyboard** (iPad keyboard or computer):
- ⌘K: search and commands
- ⌘Z / ⇧⌘Z: undo / redo
- Tab / ⇧Tab: indent / outdent
- ⌘A twice: select all blocks
- ⌘Enter: check off a to-do

---

## 6. Keep your data safe

- Turn on sync. It's also a running backup.
- Every so often, go to **Settings → Data & backup → Download backup**. This makes one `.zip` with everything (notes, types, spaces, photos, audio, files) that you can restore on any device.
- **Export as Markdown** gives readable files in folders, so you're never locked in.

## 7. Privacy

- No accounts, ads, analytics or trackers.
- Notes live in your browser's storage for this app, on your device.
- Data leaves your device only when you choose: GitHub sync (encrypted first), a sync file or backup you save, or an AI message you send.
- The app's security policy allows network calls only to GitHub's API and the four AI providers listed above.

---

## For developers

There's no build step and there are no dependencies: plain HTML, CSS and JavaScript modules in `app/` (Mindloft) and `crumbs/` (Crumbs, published at `/crumbs/`).

```bash
npm start            # serve app/ at http://127.0.0.1:8080/ and crumbs/ at /crumbs/
npm run check        # every script parses as a module
npm test             # unit tests (Node's built-in test runner)
npm run e2e          # browser tests (needs Playwright with Chromium installed)
npm run stamp        # after changing anything in app/ or crumbs/: update the offline file lists
npm run test:all     # everything above, in order
```

The GitHub Action runs the syntax check, the unit tests and the offline-list check before publishing. The browser tests run locally.

- `app/js/core`: search, text, merge, zip, encryption, Markdown, importer and AI clients. These are pure modules with unit tests.
- `app/js/sync`: GitHub sync, sync file and backups.
- `app/js/views`: one file per screen.
- `docs/QA-REPORT.md`: what was tested, how, and what wasn't.
- `docs/RESEARCH-REPORT.md`: platform, legal/IP and privacy research.
- `crumbs/js`: `catalog.js` (the food list), `units.js` (portions), `logic.js` (search, days, memory check, export, backup merge; unit-tested), `db.js`, `ui.js`, `main.js` (screens). Tests: `tests/unit/crumbs-*.test.mjs`, `tests/e2e/crumbs.test.mjs`.
- `docs/CRUMBS-RESEARCH-REPORT.md`: research behind Crumbs (memory, paper vs app, reminders, habits) with sources and confidence levels.
