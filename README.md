# AI Academic & Career Advisor

A free web app that helps BYU–Hawaii business students (Accounting; Business
Management with a Finance, Marketing or Supply Chain Management concentration)
plan their path from freshman year to a first job, including transferring to
BYU Provo.

**Live site:** https://pathadvisor.github.io/

## Pages

| Page | What it does |
| --- | --- |
| First visit | Up to five questions, answered by tapping, that end on My Path. |
| My Path | The home page: what to do this week, the one thing to watch, the next dates and a graduation estimate. |
| Goals Profile | Major, transfer plans, career goal, graduation date and classes taken. |
| Semester Planner | A class plan for each remaining semester, prerequisites in order, with the cost of each semester. |
| Transfer Check | Whether each BYU–Hawaii class counts at BYU Provo, with its source. |
| Career Timeline | When to apply for internships, join clubs, build a résumé and network. |
| What If | Try a different major, concentration, credit load, Spring semester or BYU start and compare graduation date and cost. |
| Résumé | Asks each semester what you did and keeps a résumé in the BYU Marriott format. |
| Job Gap Finder | Compares a pasted job posting with your skills, classes and résumé. |
| Recruiting Radar | Internship and recruiting reminders for your field, with a calendar file. |
| Ready for My Advisor | Questions to bring to your advisor, worked out from your own plan, a link to BYU–Hawaii's official booking page, and a calendar reminder. |
| Plan with Friends | Share your plan with a link and see which classes you could take together. |
| Ask the Advisor | Copies your plan into a free AI chat to ask questions about it. |

## How it works

- Plain HTML, CSS and JavaScript. No frameworks, no build step, nothing to install.
- Each student's information is saved only in their own browser (localStorage).
  There are no accounts and no server.
- What counts toward a degree or transfers comes from official BYU–Hawaii and
  BYU sources stored in [`data/`](data/README.md). The app never guesses
  whether a class transfers.

## Folders

| Where | What's there |
| --- | --- |
| main folder | The 14 pages (`index.html` = My Path, the home page; `start.html` = the first-visit questions; `profile.html` = Goals Profile; `planner.html`, …), `my-path.html` (only forwards old links to My Path), README.md, CLAUDE.md, PRODUCT.md, DESIGN.md. Pages stay here so web addresses and share links never change. |
| `js/pages/` | One script per page, same name as the page (`index.html` uses `my-path.js`, `profile.html` uses `app.js`) |
| `js/engines/` | The rule logic: planner, transfer, career, radar, path, advisor, cost, import, backup |
| `js/shared/` | Shared by the pages: profile storage, menu, motion, the link back to My Path, friend testing, and `data-paths.js` (data file paths and catalog year, set in one place) |
| `css/` | `styles.css`, one stylesheet for every page |
| `assets/` | Icons and pictures |
| `data/` | Official facts: `byuh/<year>/`, `byu/<year>/`, `shared/` |
| `vendor/` | PDF.js, pinned |
| `tests/` | `node tests/run-tests.js` runs every check |
| `docs/` | ARCHITECTURE.md (code and yearly upkeep), DATA-CHECK.md, TESTING-GUIDE.md; finished prompts in `docs/archive/` |
| `.github/workflows/` | Runs the tests on GitHub for every pull request |

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Try it on your computer

Browsers block the data files when a page is opened straight from a file, so
run a small local server from this folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000 in a browser.

## Tests

```bash
node tests/run-tests.js
```

They also run on GitHub for every pull request and every push to `main`.
