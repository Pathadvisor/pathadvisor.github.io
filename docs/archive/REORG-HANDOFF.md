> Archived: this work is finished. Don't run this prompt again.

# Reorganization handoff prompt for Claude Code

Tell Claude Code: "Pull the latest changes from GitHub, then read REORG-HANDOFF.md and follow the prompt in it."

---

Let's reorganize PathAdvisor so it stays easy to work on as it grows. This is a cleanup, not a feature change: the live site must look and work exactly the same afterward. Explain things in plain English as you go.

## Start here
1. Pull the latest main. Read CLAUDE.md, HANDOFF.md, PRODUCT.md and DESIGN.md and follow their rules (explain before changing files, ask before installing anything or deleting files, keep it simple, one branch, merge only when I say so).
2. Run `node tests/run-tests.js` and confirm everything passes before changing anything.
3. Show me your plan for all four steps below, including the exact list of files that will move and where, and wait for my OK.

Use one branch: `chore/reorganize`. Commit after each step and run the tests after each step.

## Step 1: Archive finished handoff prompts
Move the finished prompts into `docs/archive/`: DESIGN-HANDOFF.md, DESIGN-TOOLS-HANDOFF.md, CANVAS-IMPORT-HANDOFF.md, OVERNIGHT-HANDOFF.md and CANVAS-IT-EMAIL-DRAFT.md. Move this file (REORG-HANDOFF.md) there too when everything is done. Add one line at the top of each archived file: "Archived: this work is finished. Don't run this prompt again." Use `git mv` so their history is kept.

## Step 2: Clear folders (keep the pages where they are)
- Keep every `.html` page in the main folder. Moving them would change the site's web addresses and break bookmarks and Plan with Friends share links.
- Move the scripts:
  - `js/pages/`: one script per page (app.js, planner.js, transfer.js, career.js, ask.js, whatif.js, resume.js, gap.js, radar.js, friends.js, import.js, testing.js)
  - `js/engines/`: the rule logic (*-engine.js)
  - `js/shared/`: profile-store.js, nav.js, motion.js
- Move styles.css to `css/styles.css`.
- Move the docs to `docs/`: PRODUCT.md, DESIGN.md, DATA-CHECK.md and TESTING-GUIDE.md. Rename HANDOFF.md to `docs/ARCHITECTURE.md`. Keep README.md and CLAUDE.md in the main folder.
- Update every `<script src>`, `<link href>`, `fetch(` path, import path and the paths in tests/run-tests.js and tests/check-import.js. Search the whole project for every old file name to make sure nothing still points to the old place. Check whether Impeccable's config (.impeccable/ and the impeccable skill) needs the new DESIGN.md or PRODUCT.md location, and update it if so.
- Use `git mv` for every move. Don't delete anything.
- Run the tests, then open every page at phone and laptop sizes with Playwright and confirm nothing is missing (styles, icons, data, motion).

## Step 3: Data ready to grow
- Reorganize data/ by school and catalog year, for example `data/byuh/2026-27/byuh-requirements.json`, `data/byu/2026-27/byu-transfer-equivalencies.json` and `data/shared/` for files not tied to one school (career timeline, recruiting radar, résumé guide, job skills, semester costs if it fits). Pick the simplest layout that works and explain it to me first.
- Keep the file contents exactly the same. Only move them and update the code paths.
- Add one small file (for example `data/catalog.json` or a constant in one shared script) that names the current school pair and year, so next year's update means changing one place.
- Add a data check to the tests: every data file loads, is valid JSON, and has a source and a retrieval date. Update data/README.md and the yearly upkeep steps in docs/ARCHITECTURE.md.

## Step 4: Run the tests on GitHub automatically
- Add a GitHub Action (`.github/workflows/tests.yml`) that runs `node tests/run-tests.js` on every pull request and every push to main.
- The tests currently use the Playwright that comes with the globally installed Playwright CLI and the Chrome on my computer. Make them also work on GitHub's machines, for example by letting run-tests.js use a Playwright and browser installed only inside the GitHub Action. Ask me before adding anything that installs on my computer, and keep it working locally the way it does now.
- After it's merged and runs green, give me plain step-by-step instructions to turn on branch protection for main on GitHub (require a pull request and require the tests to pass). Don't change GitHub settings yourself.

## Finish
- Update CLAUDE.md: keep the rules, and replace any old file paths with a short folder map (where pages, scripts, engines, shared code, styles, data, docs and tests live).
- Update README.md with the new folder map.
- Run the full tests one last time, open the pull request, and list every file that moved and anything you weren't sure about.
- Remind me to review and merge it, and to save my progress to GitHub. Commit, push and merge only when I say so.
