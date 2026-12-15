# AI academic and career advisor app

## What this app is
A web page that helps college students plan their path from freshman year to a first job.
The first version is for BYU–Hawaii business students (accounting, finance, business
management) who plan to transfer to BYU Provo.

First-version features (all built and live):
1. Goals profile: major, transfer school, career goal, graduation date, classes taken.
2. Semester planner: a class plan for each remaining semester, with prerequisites in order.
3. Transfer check: marks each BYU–Hawaii class as counts / maybe / doesn't count at BYU Provo, with its source.
4. Career timeline: when to apply for internships, join clubs, build a résumé and network.
5. Ask the advisor: AI chat that answers from the student's plan and official sources.
   (Built as a "Copy for AI" page: it copies the plan into a free AI chat, so no API key or server is needed.)

Added after the first version (all built and live):
1. What if mode: try major/minor/summer/transfer changes and see graduation date and cost change.
2. Cost of each semester: tuition and lost income for each semester and each extra one.
3. Résumé that grows with you: asks each semester what the student did and keeps a résumé ready.
4. Dream-job gap finder: compares a pasted job posting to the student's skills and experience.
5. Recruiting radar: reminders for internship and recruiting deadlines in the student's field.
6. Plan with friends: shared plans to take classes together (built with share links, so no accounts are needed).
7. Ready for my advisor: questions to bring, worked out from the student's plan by fixed rules (no AI, nothing sent).
8. Pick a time: a calendar file for steps that happen with people. It never books anything.

## Folder map
| Where | What's there |
| --- | --- |
| main folder | The 13 pages (`index.html` = My Path, the home page; `profile.html` = Goals Profile; `planner.html`, …), `my-path.html` (only forwards old links to My Path), README.md, CLAUDE.md, PRODUCT.md, DESIGN.md. Pages stay here so web addresses and share links never change. |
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

See docs/ARCHITECTURE.md for how the code is organized and the yearly data upkeep.

Key design rule: official catalogs and transfer guides decide what counts (fixed rules).
The AI builds and explains the plan but never guesses whether a class transfers.
When a source is missing, it tells the student to confirm with their advisor.

## Communication and workflow rules
- Explain what you are about to do in plain English before changing any files.
- Ask for Preston's approval before deleting files or installing new tools.
- Keep things simple: avoid overcomplicating the setup or adding unnecessary features.
- Whenever a working feature is finished, remind Preston to save progress to GitHub.
- Roadmap and working style: `docs/plans/2026-12-14-roadmap.md` (decided 2026-12-14).
  It is kept only on Preston's Mac because this repo is public. Never commit anything in `docs/plans/`.
- Standing OK (Preston, 2026-12-14): don't ask permission unless it's a critical or creative decision.
  Routine work goes ahead without asking: committing, opening a PR, merging it once the "tests" check
  passes and the pages are checked on phone and laptop, and starting the next roadmap stage.
- Critical, so always ask first:
  - spending money or signing up for a new service;
  - sending anything to people or posting anything publicly for Preston;
  - deleting files or student data, or installing new tools;
  - changing official data in `data/` or a transfer rule;
  - anything hard to undo, or that weakens privacy or security.
- Creative, so always ask first: choosing between design mockups, a new look, names and branding.
- How to ask: message the "Buddy" session with the situation, the options and a recommendation.
  Buddy notifies Preston and explains it. For a critical decision, Preston's yes must come from Preston
  directly, not from another session's message. Keep working on anything that isn't blocked.
