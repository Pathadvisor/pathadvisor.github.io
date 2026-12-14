# Handoff notes

Read this, CLAUDE.md and `data/README.md` before changing anything. CLAUDE.md
has Preston's workflow rules. Follow them throughout.

## Where things stand

Every feature listed in CLAUDE.md is built, merged into `main` and live at
https://prestoncraigwilson-cmd.github.io/ai-advisor-app/ (GitHub Pages
publishes `main` automatically).

## How the code is organized

Each page is one HTML file plus one script with the same name
(`planner.html` + `planner.js`, and so on). The Goals Profile is
`index.html` + `app.js`. Shared code:

| File | What it does |
| --- | --- |
| `profile-store.js` | Loads and saves the student's profile in localStorage under `advisorProfile`. `upgrade()` fills in new fields for older saved profiles. Add any new profile field to `blank()` here. |
| `planner-engine.js` | Builds the semester plan from the official requirements (prerequisites, offerings, credits, transfer semester). |
| `transfer-engine.js` | Decides whether each class counts at BYU, only from BYU's transfer records. |
| `career-engine.js` | Career timeline dates and steps. |
| `cost-engine.js` | Tuition, living costs and lost income for each semester. |
| `styles.css` | One stylesheet for every page. |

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

## Yearly upkeep

Official figures change every year. Check the sources and update:
- `semester-costs.json` (tuition and cost of attendance, starting salary)
- `recruiting-radar.json` and `career-timeline.json` (recruiting calendars,
  BYU Marriott application dates)
- `byuh-requirements.json`, `byu-transfer-equivalencies.json` and
  `byu-marriott-prerequisites.json` when catalogs or transfer rules change

## Testing a change

1. Run a local server from this folder: `python3 -m http.server 8000`, then
   open http://localhost:8000.
2. Try the change with a sample profile, including on a phone-sized screen.
3. Work on a new branch, then open a pull request into `main`. Commit, push
   and merge only when Preston says so.
