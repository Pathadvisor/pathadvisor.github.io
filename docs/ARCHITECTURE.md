# Architecture

How PathAdvisor's code is organized, and the yearly data upkeep.
Read this, CLAUDE.md and `data/README.md` before changing anything. CLAUDE.md
has Preston's workflow rules. Follow them throughout.

## Where things stand

Every feature listed in CLAUDE.md is built, merged into `main` and live at
https://pathadvisor.github.io/ (GitHub Pages
publishes `main` automatically).

## How the code is organized

The pages stay in the main folder, so their web addresses never change
(bookmarks and Plan with Friends share links depend on them).

| Folder | What's in it |
| --- | --- |
| main folder | The 14 pages (`index.html` = My Path, the home page; `start.html` = the first-visit questions; `profile.html` = Goals Profile; `planner.html`, …), `my-path.html` (only forwards old links), `manifest.webmanifest` (phone app details), README.md, CLAUDE.md, PRODUCT.md, DESIGN.md |
| `js/pages/` | One script per page, with the same name (`planner.html` → `js/pages/planner.js`). My Path is `index.html` + `js/pages/my-path.js`, and the Goals Profile is `profile.html` + `js/pages/app.js`. |
| `js/engines/` | The rule logic, with no page drawing: `*-engine.js` |
| `js/shared/` | Code every page loads: profile, menu, motion, friend testing |
| `css/` | `styles.css`, one stylesheet for every page |
| `assets/` | Icons and pictures |
| `data/` | Official facts as JSON (see `data/README.md`) |
| `vendor/` | PDF.js, pinned |
| `tests/` | The automated tests and import samples |
| `docs/` | This file, DATA-CHECK.md, TESTING-GUIDE.md; finished prompts in `docs/archive/` |
| `.github/workflows/` | Runs the tests on GitHub for every pull request |

PRODUCT.md and DESIGN.md stay in the main folder because the Impeccable
design tool reads them from there.

The scripts:

| File | What it does |
| --- | --- |
| `js/shared/profile-store.js` | Loads and saves the student's profile in localStorage under `advisorProfile`. `upgrade()` fills in new fields for older saved profiles. Add any new profile field to `blank()` here. |
| `js/engines/planner-engine.js` | Builds the semester plan from the official requirements (prerequisites, offerings, credits, transfer semester). |
| `js/engines/transfer-engine.js` | Decides whether each class counts at BYU, only from BYU's transfer records. |
| `js/engines/career-engine.js` | Career timeline dates and steps. |
| `js/engines/radar-engine.js` | Dated recruiting and application reminders, shared by the Recruiting Radar and My Path. |
| `js/engines/ask-engine.js` | The "Copy for AI" text, shared by Ask the Advisor and My Path. |
| `js/engines/advisor-engine.js` | The questions on Ready for My Advisor, by fixed rules. Staying students never get a transfer question; the copied text has no name or grades. |
| `js/shared/calendar.js` | Makes calendar files (.ics), for the Recruiting Radar and "Pick a time". |
| `js/shared/plan-time.js` | "Pick a time", on My Path and Ready for My Advisor. Which My Path steps offer it is the `MEET` list in `path-engine.js`. |
| `js/engines/path-engine.js` | My Path: this week's short list, the one warning that matters, the next dates and a graduation estimate. |
| `js/engines/start-engine.js` | The first visit (`start.html`): which majors and classes to offer, all from the official requirements, and the safe way to add or take back a class. |
| `js/shared/first-visit.js` | Which of the first questions are answered, for someone partway through. Kept in this browser only, never in the plan or a backup file. |
| `js/engines/cost-engine.js` | Tuition, living costs and lost income for each semester. |
| `js/engines/backup-engine.js` | Turns the saved profile into a file and back, for "Back up my plan" on the Goals Profile. |
| `js/engines/import-engine.js` | Reads pasted text from a degree audit, transcript or Canvas course list and lists the classes it finds (used by `import.html` + `js/pages/import.js`). |
| `js/shared/nav.js` | The menu on every page: shows Transfer or What If, and opens and closes More and other pop-ups. |
| `js/shared/resume-kinds.js` | The four résumé buttons (Job, Club, Service, Skill), shared by My Path and Résumé. |
| `js/shared/motion.js` | Numbers that move when a change moves them, the "Saved" message, and confetti for a checked-off reminder (skipped when the student prefers less motion). |

Official data lives in `data/` as JSON, each file with its sources and the
date it was retrieved. See `data/README.md`.

## Things to know

- **Ask the Advisor** has no built-in AI. It copies the student's plan so
  they can paste it into a free AI chat. A built-in chat would need a server
  to keep the API key out of the browser.
- **Plan with Friends** has no accounts. The plan travels in a share link
  (after `#`, so it's never sent to the website) and friends' plans are
  saved in the browser.
- **Recruiting Radar** makes a calendar file (.ics) with a reminder a week
  before each date.
- Pages list only BYU–Hawaii catalog classes. Placeholders such as
  "Religion elective 1" are left out of anything shared or copied.

- **Import my classes** (`import.html`) reads a pasted degree audit,
  transcript or Canvas course list, or a PDF, all in the browser. There is
  no Canvas connection: that needs a developer key from BYU–Hawaii (see
  `docs/archive/CANVAS-IT-EMAIL-DRAFT.md`). The pasted text is never saved; only the
  classes the student checks are added, in the same shape as typed ones.
  The reader guesses at layouts, so when a real audit is read wrong, add a
  fake-data copy of that layout to `tests/import-samples/` and to
  `tests/check-import.js`, then run `node tests/check-import.js`.
- **PDF.js** (Mozilla, Apache 2.0) is pinned at 6.5.438 in
  `vendor/pdfjs-6.5.438/` and loaded only when a student picks a PDF. To
  update it, copy `legacy/build/pdf.min.mjs` and `pdf.worker.min.mjs` from
  the new `pdfjs-dist` release into a new folder and change `PDFJS` in
  `js/pages/import.js`. Its paths are from the page, not from the script's folder.

- **Who transfers:** `profile.path` is `'transfer'`, `'stay'`, `'unsure'` or `''` (not asked yet). Use
  `AdvisorProfile.isTransferring()` and `isStaying()`, and change it only with `setPath()`. Students who
  aren't transferring never see BYU Provo deadlines or warnings.
- **Old addresses:** the Goals Profile was `index.html` until December 2026. `index.html#classes-heading`,
  `#goals-heading` and `#backup` still forward to `profile.html`, and `my-path.html` forwards to `index.html`.
  The tests check these links, an old share link and an old saved plan. Don't remove them.
- **The My Path page** (`index.html`, `js/pages/my-path.js`) saves every change before anything moves on
  screen. Styles only it uses start with `.mp`; everything else comes from the shared styles. How to undo a step is kept in
  `sessionStorage` (`myPath`) until the tab is closed. BYU's graduation estimate only shows if
  `byu-marriott-prerequisites.json` has a sourced `graduation` block (`totalCredits`, `residencyCredits`, `source`).
- **My Path** (`js/engines/path-engine.js`) adds no new advice: its items come from the Goals Profile,
  planner, résumé check-in, Career Timeline and Recruiting Radar, and keep their source or "Tip" label.
  The week starts on Monday and lists 3 items. A deadline within 14 days is always added.
  Check-offs are saved with their date in `profile.radarDone`, so checking a reminder off on either
  page counts on both. After changing it, run `node tests/check-path.js --show` to see sample weeks.

- **Back up my plan** (Goals Profile) saves the profile to a .json file and restores it on another device.
  Nothing is uploaded. Restoring keeps only the parts listed in `blank()` in `js/shared/profile-store.js`.
  **If you add a new list to the profile, add it to `SPECIAL` in `js/engines/backup-engine.js` too,** or it
  won't be restored. It's hidden while the sample student is loaded.
- **Phone app:** students can add the site to their home screen, where it opens full screen.
  `manifest.webmanifest` holds its name and icons, and every page links to it. The icons are
  `assets/app-icon-*.png`, made from `assets/logo-mark.svg`; remake them if the logo changes.
  It still needs the internet: there is no offline copy, so students always get the newest version.
  On iPhones, the home-screen app may keep its own saved data, separate from Safari, so students
  who already have a plan may need to move it over with "Back up my plan".

- **Credit limits** (`planner.loadFor(term)` in `js/engines/planner-engine.js`): the student's
  credits per semester, kept within BYU–Hawaii's official limit (`creditLimits` in
  `byuh-requirements.json`). Plans, costs, career dates and the graduation estimate all use it.
  BYU semesters use the student's own choice, because that limit isn't BYU's.
- **File versions:** browsers keep files for about 10 minutes, so every page asks for `styles.css?v=…`
  and `….js?v=…`. **After changing anything in `css/` or `js/`, run `node tests/set-version.js`.**
  The tests fail if you forget.
- **The first visit** (`start.html`, `js/pages/start.js`) asks up to five questions, then opens My Path.
  Only someone with no major and no classes sees it. The marker in `first-visit.js` is set with the first
  answer and cleared when they finish, skip, restore a backup or tap "See my path" on the Goals Profile.
  It may only change classes it added itself that still have no grade. July and August skip "classes now".
  "No finished classes" is saved as `noClassesAsOf` (a semester, such as "Fall 2026") and asked again the next semester.
- **The link at the end of each page** (`js/shared/next-step.js`) always goes back to My Path, or to the
  Goals Profile when there's no major yet.
- **Friend testing** (`js/shared/testing.js`, loaded on every page): the feedback line in
  every footer and the "Try with a sample student" button. **The feedback link
  is set in one place: `FEEDBACK_URL` at the top of `js/shared/testing.js`.** It points to the
  "Path Advisor feedback" Google Form in Preston's Drive (7 optional
  questions, no sign-in, no emails collected); answers are on the form's
  Responses tab. If it isn't an https: or mailto: link, the footer shows a
  plain line with no link.
  The sample student is stored in `advisorProfile` like any profile; the
  student's own profile is kept under `advisorProfileBackup` until they choose
  "Clear sample", and `advisorSampleActive` marks that the sample is loaded.
  `docs/TESTING-GUIDE.md` is the note to send friends.

## Yearly upkeep

Official figures change every year. Where each file lives and which year
the app uses are set in one place: `js/shared/data-paths.js`.

**New catalog year** (for example 2027-28):
1. Copy `data/byuh/2026-27/` to `data/byuh/2027-28/` and `data/byu/2026-27/`
   to `data/byu/2027-28/` (keep the old year's folders).
2. Update the copied files from the official catalog and BYU's transfer
   records, including each file's `retrieved` date and sources.
3. Change `CATALOG_YEAR` in `js/shared/data-paths.js` to `'2027-28'`.
4. Run `node tests/run-tests.js`. The data check fails if a file is missing,
   isn't valid JSON, or has no source or date.

**Every year, in `data/shared/`** (check the sources and update):
- `semester-costs.json`: tuition and cost of attendance, starting salary
- `recruiting-radar.json` and `career-timeline.json`: recruiting calendars,
  BYU Marriott application dates

**Every semester, in `js/shared/data-paths.js`** (`advising`): open both
BYU–Hawaii Academic Advising links. Check that the advisor page's "Schedule an
Appointment" still goes to the same booking page, and that the booking page
still starts in Hawaii time, because Ready for My Advisor says so.

`docs/DATA-CHECK.md` is the last full check of every source, with dates for
the next updates.

## Testing a change

Run all the automated tests with one command from this folder:

```
node tests/run-tests.js
```

It takes about a minute and uses the Playwright CLI and Google Chrome that are
already installed (no `npm install`). It checks every page at phone and laptop
sizes for console errors and sideways scrolling, that an older saved profile
still loads, adding/editing/removing a class, and the class import with every
file in `tests/import-samples/`. It ends with "0 failed" when all is well.

Then try it by hand:

1. Run a local server from this folder: `python3 -m http.server 8000`, then
   open http://localhost:8000.
2. Try the change with a sample profile, including on a phone-sized screen.
3. Work on a new branch, then open a pull request into `main`. CLAUDE.md says what needs Preston's OK.
