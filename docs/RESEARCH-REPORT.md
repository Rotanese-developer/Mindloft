# Mindloft: research and feasibility report

*A personal, independent alternative to Capacities. Prepared 10 December 2026. "Mindloft" is a working name and easy to change.*

How sure each claim is:
- **[Read]**: I read the official page myself this session.
- **[Excerpt]**: I only saw a search engine's excerpt of the official page.
- **[General]**: general knowledge, not checked against a source this session.

---

## 1. Bottom line

| Question | Answer |
|---|---|
| Can it be built? | **Yes.** Every feature you listed can be built from scratch except one (sharing into the app from other apps, see §5). |
| Do you need Apple's approval, the App Store or a license? | **No**, for personal use of the recommended version. It's a web app you install from Safari with "Add to Home Screen". No Apple account, no fee, no review. |
| Intellectual property decision | **GO WITH CHANGES.** Write original code, design, icons and name. Build the graph and saved searches so they avoid one active patent family (§3C). |
| Recommended platform | **Home Screen web app (PWA)** in plain HTML, CSS and JavaScript, with no third-party code. It stores data on the phone (IndexedDB) and works offline (service worker). |
| Cost | **$0.** Hosting the app's code on GitHub Pages is free if that code is in a public repository. Your notes are never in that repository. |
| Main risk | iPhone web-app storage can be lost in some cases, for example possibly if you delete the Home Screen icon. The fix is built-in backups plus sync (§6). |

---

## 2. Platform options

| | **A. Home Screen web app (recommended)** | **B. Native app, free Apple account** | **C. Native app, paid Apple Developer Program** |
|---|---|---|---|
| Needs a Mac with Xcode | No | Yes | Yes |
| Cost | $0 | $0 | **99 USD a year** [Read¹] |
| Does it expire? | No | **Yes: reinstall from the Mac every 7 days** [Read²] | Profiles last about a year [Excerpt³] |
| Limits | None from Apple | 3 devices, 10 App IDs [Read²] | None for personal use |
| Works offline | Yes | Yes | Yes |
| Built-in iCloud sync | Not available to web apps | **No.** CloudKit and iCloud are paid-only [Read⁴] | Yes |
| "Share to app" from other apps | **No** (§5) | Possible | Possible |
| Can I build and test it in this session? | **Yes**, end to end in Chromium | **No.** This session runs on Linux and can't run Xcode | No |

**Why A.** It's the only option that needs no Mac, costs nothing, never expires, and that I can actually test before you use it. You can still turn it into a native app later (B or C) if you get a Mac.

**How you install it** [Excerpt⁵]: open the app's address in Safari, tap Share, then **Add to Home Screen**, with **Open as Web App** turned on. Since iOS 26, any site added to the Home Screen opens as a web app, and a manifest file is no longer required [Excerpt⁶].

Sources:
1. Apple, Enrollment: "The Apple Developer Program annual fee is 99 USD… Prices may vary by region": https://developer.apple.com/support/enrollment/ and https://developer.apple.com/programs/
2. Apple, Developer account overview: "Provisioning profiles that enable apps to be installed on a device will expire 7 days from issuance." "You can register up to 3 devices… up to 10 App IDs, which expire after 7 days.": https://developer.apple.com/help/account/basics/about-your-developer-account/ . Also Compare memberships ("On-device testing using Xcode" is free; TestFlight and App Store Connect are paid): https://developer.apple.com/support/compare-memberships/
3. Search excerpt of Apple forum and help pages. I didn't read a primary statement of the paid profile lifetime.
4. Apple, Supported capabilities (iOS): the free "Apple Developer" column has no iCloud (CloudKit, documents or key-value storage), Push notifications or Siri. App groups and Background modes are free. https://developer.apple.com/help/account/reference/supported-capabilities-ios
5. Apple Support, "Turn a website into an app in Safari on iPhone": https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios
6. WebKit, "WebKit Features in Safari 26.0": https://webkit.org/blog/17333/webkit-features-in-safari-26-0/

---

## 3. Intellectual property

### A. Copyright: GO, if everything is original
- US law: copyright doesn't cover "any idea, procedure, process, system, method of operation, concept, principle, or discovery" (17 U.S.C. §102(b)) [Excerpt: https://www.law.cornell.edu/uscode/text/17/102]. EU software law draws the same line between ideas and expression [General].
- Capacities' terms (§7 "Copyright / Usage Rights", version dated **April 13, 2026**) say "All text, graphics, designs, logos, button icons, images, data compilations and information… are the intellectual property of Capacities Labs" [Read: https://capacities.io/terms-and-conditions-en].
- **So:** the ideas (typed notes, tags, links, a graph, daily notes) are free to build. Their code, icons, illustrations, wording, logo and distinctive look are not. Mindloft will have original code, hand-drawn SVG icons, its own layout and colours, and your phone's built-in system font (no font license needed).

### B. Capacities' terms and your data: GO
- I searched the terms for "reverse" and found nothing, and found no clause about scraping or building competing products [Read]. That doesn't matter much, because we won't reverse-engineer anything.
- We'll use Capacities' **official full export**. Per their docs, it's a zip in which "properties are transformed into front matter values, all collections are stored as CSV files", media is in separate folders, and "links… are transformed into local links" [Read: https://docs.capacities.io/reference/export]. Menu path: **Settings → Full Export → Manual Full Export**. Media is only included if it's already downloaded to that device (Settings → Offline & Sync → Media loading → Everything).
- Governing law is German, with mandatory consumer protections of your own country preserved (§12) [Read].

### C. Patents: GO WITH CHANGES (graph view and saved searches)
I read the claims, not just the titles, of these patents on Google Patents [Read]:

| Patent | Owner (per Google Patents) | Status | What the claims require | Our design |
|---|---|---|---|---|
| **US10853378B1**, **US11481407B2**, **US11836149B2**, **US12135729B2** ("Electronic note management via a connected entity graph") | Palantir Technologies | **Active.** Expiry listed as 2036–2037 | (a) A graph search where the user enters a **starting item + a target type + a search depth**, shown as nodes and edges. (b) A **second-degree view in concentric rings** around a chosen note, grouped by type. (c) A search from a starting item **filtered by a property of an in-between item**. | **Avoid all three.** Global graph plus a fixed one-step "neighbours" view. **No depth control, no "find type X from this note" search, no concentric-ring layout.** Saved searches filter items by **their own** type, tags, properties and dates, never by walking the graph. |
| US10176156B2 ("linked note-taking") | Microsoft | Active until 2034 | Notes tied to a **web-based presentation service**. | Not relevant. We don't connect to presentation services. |
| US5806079A ("intelligent notes", bidirectional links) | Expired | Expired 2013 | n/a | Free to use. |

Links: https://patents.google.com/patent/US11481407B2/en · https://patents.google.com/patent/US10853378B1/en · https://patents.google.com/patent/US11836149B2/en · https://patents.google.com/patent/US12135729B2/en · https://patents.google.com/patent/US10176156B2/en · https://patents.google.com/patent/US5806079A/en

**Limits of this search.** The official tools (USPTO Patent Public Search, Espacenet, WIPO PATENTSCOPE) are interactive search apps I couldn't use from this session, and one automated Google Patents query was blocked by the session's safety check. I relied on keyword searches plus reading the patents found. **This is not a freedom-to-operate opinion, and not finding a patent doesn't prove there isn't one.** Also, "it's just for me" isn't an automatic exemption everywhere: US patent law has no general private-use exception, while Germany's does [General]. The design-around costs nothing, so we'll build it in from the start. If you ever sell the app, have a patent attorney review it.

### D. Trademark: GO with an original name
- Don't use "Capacities" or its logo, and nothing that suggests a connection to it.
- **"Mindloft"**: a preliminary web search found no app or trademark by that name [Excerpt]. I couldn't use the official trademark databases (USPTO, EUIPO, DPMA) from here. For personal use the risk is negligible. **Re-check before any public release.** ("Loam", my first idea, already has software trademark filings, so I dropped it.)

### E. Open-source licenses: GO, with no third-party code
The plan uses **no outside libraries, fonts or icon sets**: the editor, search, graph layout, Markdown handling and zip reader/writer are all written from scratch. That means no license obligations. It also has to be this way, because this session can't reach package registries. If a library is ever added, its license gets checked first.

---

## 4. What iPhone web apps can and can't do (checked)

| Topic | Finding |
|---|---|
| Storage size | Since iOS 17: up to **60% of disk** per site in a browser, and the **same for Home Screen web apps** [Read: WebKit, "Updates to Storage Policy", Aug 10, 2023, https://webkit.org/blog/14403/updates-to-storage-policy/] |
| Protection from automatic deletion | Apps can request persistent storage. WebKit "grants a request based on heuristics like whether the website is opened as a Home Screen Web App" [Read, same post]. Mindloft will request it and show you whether it was granted. |
| The 7-day deletion rule | Safari deletes site data after 7 days of Safari use with no visit. Home Screen web apps "have their own counter of days of use… We do not expect the first-party in such a web application to have its website data deleted" [Read: WebKit, Mar 24, 2020, https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/] |
| Storage separate from Safari | Home Screen apps don't share storage with Safari [Excerpt: WebKit bug 181849 title, https://bugs.webkit.org/show_bug.cgi?id=181849]. **Assume removing the icon may delete its data. Keep backups.** |
| "Share to app" from other apps | **Not supported** on iOS (Web Share Target API) [Excerpt: https://bugs.webkit.org/show_bug.cgi?id=194593, still open]. Sharing *out* of the app works. |
| Opening a link's title or preview automatically | Usually needs a server, because browsers block it. We'll save the URL and you can type a title. [General] |

---

## 5. Features

| Capacities feature (from your screenshots) | Need it? | Mindloft version | Effort |
|---|---|---|---|
| Object types + custom types with properties | Yes | Built-in types plus your own, each with property fields (text, number, date, checkbox, select, link, URL) | Medium |
| Spaces | Yes | Separate spaces, switchable from the top bar | Low |
| Pinned | Yes | Pin to Home | Low |
| Properties / Content / Graph tabs on each note | Yes | Same three views, our own layout | Medium |
| `[[links]]` and backlinks | Yes | Wiki-style links plus a "Linked from" panel | Medium |
| Graph | Yes | Global graph plus a fixed one-step neighbours view (patent design-around) | Medium |
| Daily notes + calendar | Yes | Calendar tab, one note per day | Low |
| Tasks | Yes | Checkboxes in any note with due dates, collected into Today / Upcoming / All | Medium |
| Quick capture (+) | Yes | One tap opens a capture box that goes to an Inbox | Low |
| Search | Yes | Offline full-text search with type and tag filters | Medium |
| Queries | Yes | Saved filters on type, tags, properties and dates (no graph walking) | Medium |
| Find in page, text stats, duplicate, change type, merge, delete (to Trash), export, copy | Yes | Same | Low each |
| Version history | Yes | Recent versions of each note kept on the device | Low–Medium |
| Images, PDFs, audio, files | Yes | Stored on the device; storage use shown in Settings | Medium |
| Import from Capacities | Yes | Reads the official Markdown/CSV export zip | Medium |
| Sync across devices | Yes | See §6 | Medium–High |
| AI chats / assistant | No | Excluded (could come later with your own API key) | — |
| Share into the app from other apps | Can't | Not possible for iPhone web apps; would need option B or C | — |

**Assumption:** by "making graphs" I've assumed you mean the note-connection graph, like Capacities' Graph tab. If you also want charts (bar or line charts of numbers), say so.

---

## 6. Sync options (decision needed)

The app is offline-first: everything works without internet, and sync is an add-on.

| Option | How it works | Cost and accounts | Privacy | Automatic? |
|---|---|---|---|---|
| **1. Sync file through iCloud Drive** | Tap "Export sync file", save it in the Files app (iCloud Drive), then on the other device tap "Import & merge" | $0, no new accounts | Never leaves your Apple account | **No.** Two taps each way |
| **2. Private GitHub repository, end-to-end encrypted** | The app syncs encrypted notes to a private repo whenever it's open and you edit | $0, needs a free GitHub account and a token limited to that one repo | Encrypted on your phone with your passphrase, so GitHub only ever sees scrambled data | **Yes** |
| 3. A hosted database (Supabase, Cloudflare, etc.) | Server sync | Free tiers, more setup | A third party holds the data | Yes |

Facts behind option 2 [Read]: GitHub's API "supports cross-origin resource sharing (CORS) for AJAX requests from any origin", so a web app can talk to it directly (https://docs.github.com/en/rest/using-the-rest-api/using-cors-and-jsonp-to-make-cross-origin-requests). Fine-grained tokens "can be further limited to only access specific repositories" and can have an expiry (https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens). The limit is 5,000 requests an hour (https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

**Recommendation:** build option 1 first (it's also your backup), then add option 2.

How merging works: every note carries an ID, a change time and a deletion marker. When two devices edited the same note, the newer version wins and the other one is kept as a "conflict copy", so nothing is silently lost.

---

## 7. Technical plan

- **Stack:** plain HTML, CSS and JavaScript (ES modules), no build step, no dependencies. You can read and change every line.
- **Storage:** IndexedDB. Each space holds `objects` (id, type, title, body, properties, tags, created, updated, deleted, pinned), `types` (name, icon, colour, property list), `media` (files stored on the device), `versions` (recent snapshots) and `settings`. Links and backlinks are worked out from `[[...]]` in note text.
- **Offline:** a service worker caches the whole app on first visit, after which it opens without internet.
- **Export and import:** (a) a full JSON backup with a version number and a documented format, (b) a Markdown + media zip readable by other apps, (c) a Capacities importer. Zip files are written by our own code and read with the browser's built-in decompression. Every import is checked first, damaged files are rejected with a clear message, and a safety backup is taken before merging.
- **Security:** a strict content-security policy so the app can only contact itself, plus GitHub if you turn sync on. Note text is escaped, so imported content can't run code. No analytics, trackers or ads. On the phone, data is protected by iOS device encryption [General]. Synced data uses AES-GCM 256 encryption, with the key derived from your passphrase (PBKDF2) using the browser's built-in crypto. If you lose the passphrase, the synced copy can't be decrypted; your local copy is unaffected.
- **Hosting:** GitHub Pages is free for public repositories ("available in public repositories with GitHub Free… and in public and private repositories with GitHub Pro") [Read: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages]. Only the app's code would be public, never your notes.

## 8. Build stages and testing
1. **Core:** spaces, types, notes, properties, tags, links, backlinks, quick capture, search, daily notes and calendar, tasks, pins, trash, version history, JSON backup and restore, offline install.
2. **More:** graph, saved filters, images/PDF/audio, Markdown zip export, Capacities import.
3. **Sync:** sync file (option 1), then encrypted GitHub sync (option 2).

After each stage I'll run automated tests here, in headless Chromium:
- data persists after a reload
- the app works with the network switched off
- export → wipe → import gives back identical data
- damaged imports are rejected safely
- the app makes no unexpected network requests

**What I can't test here:** real iPhone Safari behaviour. You'll get a short checklist to run on your phone, and I'll report each item as passed, failed, not tested or unable to test.

## 9. If you ever share it publicly (for later)
- **As a web app:** free hosting, but you should publish a privacy policy, run a proper trademark search on the name, and get a patent review if you charge for it.
- **On the App Store:** a Mac, 99 USD a year, Apple's review (approval not guaranteed), App Privacy details in App Store Connect, and a privacy policy.
- **Either way:** ongoing updates and security fixes are your responsibility.

## 10. What's still uncertain
- The paid Apple profile lifetime ("about a year") comes from an excerpt, not a primary page.
- Whether iOS deletes a Home Screen web app's data when you remove the icon is unconfirmed; we'll design as if it does.
- The official patent and trademark databases weren't searched (§3C, §3D).
- Capacities' export docs describe the format but not every detail, so the importer will be tested against your real export file.
