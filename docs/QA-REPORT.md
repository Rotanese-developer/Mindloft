# Mindloft: test report

**Date:** 10 December 2026, updated 14 December 2026 (AI message limit added)
**Result:** every automated test passes, and the parts that couldn't be tested here are listed in §4.

Labels used throughout, as your prompt asked:
- **tested-pass:** an automated test or a check I ran passed.
- **tested-fail:** it ran and failed, and it is still failing.
- **not tested:** possible, but not done yet.
- **unable to test:** this environment can't do it.

Nothing below is tested-fail. Two bugs that tests found are now fixed (§3).

## 1. How it was tested

| | |
|---|---|
| Machine | Linux cloud container |
| Runtimes | Node 22.23.5, Playwright 1.63.0, Chromium 158 |
| "iPhone" | Chromium using the iPhone 13 screen size, touch input and user agent. **This is not Safari or WebKit.** The real iPhone tests are in §4. |
| Stand-ins | A fake GitHub server that answers the Git Data API calls the app makes. A fake AI server that streams replies in Anthropic's documented format. A fake microphone (Chromium's built-in fake device). |

Commands (`npm run test:all` runs all four in order):

```
node tools/check-syntax.mjs                              ✓ 36 files parse as modules
node --test tests/unit/*.test.mjs                        62 / 62 pass
node --test --test-concurrency=1 tests/e2e/*.test.mjs    95 / 95 pass
node tools/stamp-sw.mjs --check                          offline file list up to date
```

The whole set ran twice in a row with no failures, and the browser tests ran a third time (80/80 each time). After one more Search test was added (82 browser tests), the full set ran once more with no failures. The browser-test count includes the groups that hold the individual checks.

## 2. Results by requirement

| Requirement | How it was checked | Result |
|---|---|---|
| **Search jumps to the exact text** | 9 browser cases, run twice (computer size and iPhone size). Each one opens the right note, scrolls to the match, and checks that the highlighted characters are exactly the searched text. The cases: a word deep in a long note; a phrase across **bold**; different accents or case; the **second** occurrence opening the second place; text inside a `[[link]]`; a title match; an AI chat message; positions that went stale after the note changed; and the note still being editable afterwards. There are also 10 unit tests on offset mapping, including emoji, ß→ss, smart quotes and repeated spaces. | tested-pass |
| Search contains every action, and shows recent items | Browser test at both sizes: an empty search lists "Recently opened" with the last note first and "Everything you can do" (15+ actions), and typing "record" finds "Record audio note". There's also a unit test of action ranking. | tested-pass |
| Notes, unlimited pages, object types | Created during the editor, import and map tests. There's no limit in the code. | tested-pass |
| Editor: blocks, indent/outdent, undo/redo, to-dos, select all | 9 browser checks on an iPhone-size touch screen | tested-pass |
| Keyboard toolbar | Used by the editor tests (indent, outdent, to-do, clipboard). Its position above the iOS keyboard can't be checked here (§4). | tested-pass in Chromium; on iPhone: unable to test |
| Clipboard history (5 blocks) | Copy 6 times → 5 kept → paste one | tested-pass |
| Word count and statistics | The Properties tab number matches the counting function. 1 unit test of words, sentences, paragraphs and characters. | tested-pass |
| **Typing is never lost** | New regression tests: a title save while typing, a sync-style change to another line while typing, two saves at the same moment, and Enter in the title then typing at once (10 tries). See §3. | tested-pass |
| Saved after closing and reopening | Reload, then compare every block | tested-pass |
| Tags (brown pills) | Shown on the map and in notes. Checked in screenshots. | tested-pass |
| Spaces and linked spaces | Import creates spaces. Sync joins without duplicating the starter space. | tested-pass |
| Tasks | An overdue to-do shows in Tasks and can be checked off there | tested-pass |
| Map | Draws notes, links and tags, and the toolbar works. Labels were checked in screenshots. | tested-pass |
| Charts | Insights draws its charts and the table view. The chart colours follow the data-visualisation palette, with separate light and dark sets. | tested-pass |
| Themes | Following the device's setting, Midnight (navy/black high contrast), forcing Light, the text-size slider, and importing a custom JSON theme | tested-pass |
| Start-up note (Brain Dump) | Opens at a cold start, and a deep link still wins | tested-pass |
| Shortcuts links | `#/capture?text=`, `#/today`, `#/new/page` and `#/braindump` | tested-pass |
| Works offline | Service worker. Reloading with the network off still works, search included. | tested-pass |
| **Hosted in a sub-folder (GitHub Pages)** | Served at `/mindloft/`: every file and icon loads, the manifest's start page, scope and shortcuts stay in the folder, the service worker's scope is the folder, and it works offline | tested-pass |
| Record audio | Fake microphone → an audio note with a playable file | tested-pass in Chromium; on iPhone: unable to test |
| Photos and files | An imported image shows in its note | tested-pass |
| Video storage | Uses the same file storage and viewer as images. No video-specific test. | not tested |
| **GitHub sync (encrypted)** | 9 unit tests and 5 browser tests on two simulated devices:<br>- setup, and joining without duplicates<br>- edits both ways<br>- the same note on both devices → a conflict copy<br>- a push at the same moment → detected and retried<br>- deletions, and an edit winning over a delete<br>- a wrong passphrase is refused<br>- photos are encrypted, uploaded once and fetched on the other device<br>- a bad token gives a clear message<br>- one edit re-uploads one shard<br>- **the fake GitHub only ever receives encrypted data** | tested-pass against the fake GitHub; real GitHub: not tested |
| **iCloud Drive sync file** | Two simulated devices: A saves an encrypted file, B opens it (one space, not two), B edits and saves, A gets the edit | tested-pass; the real Files app: unable to test |
| Backup, erase, restore, Markdown export | Browser test. The restored data equals the original. | tested-pass |
| **Import from Capacities** | 2 unit tests and a browser test, all on export files **I built from Capacities' published export format**: multiple spaces, links, tags, media, daily notes and collections (CSV), plus a single-space layout. | tested-pass on synthetic exports; your real export: not tested |
| AI assistant (Claude) | Against the fake AI server:<br>- asks for consent once<br>- sends exactly the expected request (headers, model, no notes when "Search my notes" is off)<br>- shows the streamed reply as formatted text and saves it<br>- the chat is findable in Search<br><br>Unit tests also cover streaming, history replay, refusals and friendly errors. | tested-pass against the stand-in; the real API: not tested |
| **AI message limit** (7 per period, resets 7:30 AM and 7:30 PM, editable) | 11 unit tests run in the New York time zone, so daylight saving is covered: periods between reset times; a single reset time giving exactly 24 hours (23 and 25 on the days the clocks change); a reset inside the skipped hour; month and year ends; counting each use once; the 8th blocked; turning it off; lowering the limit below what was used; cleaning up bad settings.<br><br>A browser test (13 checks, run 13 times with no failures after one test-timing fix) uses a fake clock:<br>- the chat shows "7 of 7 left · resets at 7:30 PM"<br>- short and long messages each count once<br>- a server error doesn't count, and Retry that gets an answer does<br>- Stop before any answer doesn't count<br>- after 7, Send is off, the 8th isn't sent, and the typed text stays<br>- Regenerate is blocked<br>- at 7:30 PM all 7 come back, with the next reset at 7:30 AM<br>- in Settings: removing a reset time, the + button, editing and adding times, typing a number, turning it off and on<br>- deleting every chat doesn't give messages back<br>- uses from a chat synced from another device count | tested-pass; on a real iPhone (time picker, real clock): unable to test |
| AI: Gemini, OpenRouter, DeepSeek | Unit tests of their streaming formats, written from each provider's documentation | tested-pass against samples; the real APIs: not tested |
| Encryption | Encrypt and decrypt round trip, and a wrong passphrase is rejected (AES-256-GCM, PBKDF2 with 600,000 rounds) | tested-pass |
| Zip reader and writer | Round trip, damage detection, CRC value | tested-pass |
| No outside network calls except the ones you turn on | The security policy allows only GitHub's API and the 4 AI providers. Tests ran without errors under it. | tested-pass |
| Every screen opens without errors | All 23 screens opened on a phone-size screen with no console errors. This was re-run after the final fixes. | tested-pass |
| Looks on a phone | Screenshots checked by eye at 390×844: Home in light and Midnight, a note, the editor with the keyboard toolbar, Search, the jump highlight, Tasks in Midnight, Appearance and the Map | tested-pass (by eye) |

## 3. Bugs found by testing, and fixed

1. **Letters typed right after a save could be lost.** Found in the final full run.
   - What happened: in one run, the first letter typed after pressing Enter in the title disappeared ("irst line").
   - Cause: when the same note was saved from somewhere else (the title, the Tasks list or sync), the editor replaced its lines with the stored copy. That threw away whatever had been typed in the last half second.
   - Fix: the editor now merges block by block (`mergeBlockLists` in `app/js/core/merge.js`). A line you changed keeps your version, a line changed elsewhere takes that version, and new lines from both sides are kept. The line you're typing in keeps the keyboard.
   - Proof: the new regression test **fails on the old code** (it lost " A", " C" and "Fir") and passes on the new code.
2. **Two saves of the same note at the same moment could undo each other.** The store read the note, paused to keep a version snapshot, then wrote its change over the copy it read before the pause. It now re-reads after the pause. Its test also **fails on the old code** (the text reverted) and passes now.
3. Fixed earlier in the build:
   - A stray bracket broke the Settings page. A module syntax check now runs in the test suite and on GitHub before publishing.
   - The first visit reloaded the page once.
   - Esc and ⌘K stopped working after a settings shortcut.
   - Jumping to an AI chat message pasted the search words into the message box.

### Found while building the message limit

The new browser test was intermittent at first: 3 passes in 8 runs. The cause was in the test, not the app. The test treated the reply bubble that appears *while* a reply streams in as a finished reply, so it sometimes read the counter before the reply ended. The test now waits until Stop has turned back into Send. It then passed 13 runs in a row. Three other early failures were also wrong expectations in the test (minutes rounded up, controls hidden when off, a retried message counted twice), and are corrected.

## 4. Not tested or unable to test

| Item | Label | Why, and what to do |
|---|---|---|
| **A real iPhone:** Safari, Add to Home Screen, full-screen mode, status bar, keyboard toolbar position, microphone permission, camera, saving to iCloud Drive | unable to test | This environment has no Apple device and no iOS WebKit. Please try these on your phone after install. Tell me anything that looks wrong and I'll fix it. |
| Whether iOS keeps the data ("Ask to keep my data") | unable to test | iOS decides this itself. Keep sync or backups on. |
| Real GitHub account and token | not tested | No access to your account from here. The first real sync is the test. The app reports errors in plain words. |
| Real AI providers | not tested | It needs your keys, costs money and sends data, so it waits for you. Try one short question per provider. |
| Your real Capacities export | not tested | The importer shows a preview before writing anything. If anything is missing, send me the warnings list or a small sample export. |
| The GitHub Pages publish workflow | not tested | It runs once the code is in your repository. Hosting from a sub-folder was tested locally (above). |
| Very large libraries (thousands of notes) | not tested | Search and the map were tested with small and medium sets. The map caps its label layout at 400 notes. |
| A full accessibility audit (screen reader, contrast tool) | not tested | Buttons have labels, and reduced-motion and high-contrast styles exist, but no audit tool was run. |
| The message limit's settings are per device | known limit | Uses sync with your chats, but the number and reset times are set on each device, like your API keys. Set the same values on each device. |
| Long-press quick actions on the iPhone icon | unable to test | The manifest declares them. Android and desktop Chrome show them; I couldn't confirm iOS does. |

## 5. How to repeat this

```
npm run test:all
```

Browser tests need Playwright with Chromium. After changing anything in `app/`, run `npm run stamp` so the offline copy updates.
