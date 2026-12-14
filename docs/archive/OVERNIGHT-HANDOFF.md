> Archived: this work is finished. Don't run this prompt again.

# Overnight handoff prompt for Claude Code

Paste everything below the line into a Claude desktop scheduled task (Code tab → Scheduled → New task),
with Worktree on, the ai-advisor-app folder chosen, and Keep computer awake turned on in Settings.

---

You are running unattended overnight. Preston is asleep and cannot answer questions or approve anything. Work through the jobs below in order.

## Rules for this run (these override "ask first" in CLAUDE.md for tonight only)
- Pull the latest main from GitHub first. Read CLAUDE.md, HANDOFF.md, PRODUCT.md and DESIGN.md and follow everything else in them.
- Don't ask questions. When a choice comes up, pick the simplest option that fits PRODUCT.md and write down what you chose and why.
- Do each job on its own new branch from main and finish it with a pull request. Never merge, never push to main, never force-push.
- Don't delete any files. If something should be removed, list it in the PR for Preston to decide.
- Don't install new tools or packages. Only use what's already in the repository (Impeccable, Emil's skills, Playwright CLI). Downloading Playwright's browser is OK.
- Don't change files in data/, the localStorage key "advisorProfile" or the shape of saved data. Existing saved profiles must keep working.
- Don't sign up for, send to, or post on any outside service.
- If a job fails twice, stop it, write down what went wrong, and move on to the next job.
- Keep screenshots and test output out of the repository unless a job says otherwise.

## Job 1: Safety-net tests (branch: test/playwright-safety-net)
Add simple automated tests using the Playwright tools already installed. Every page should load with no console errors at phone (375px) and laptop sizes, with no horizontal scrolling. An older saved profile should still load. Adding, editing and removing a class should work. The class import should work with the files in tests/import-samples. Add one short command to HANDOFF.md that runs all the tests. Make sure they pass.

## Job 2: Design polish (branch: design/overnight-polish)
Run Impeccable's critique and audit on every page and Emil's review-animations on the motion. Fix the 10 most important issues, keeping to DESIGN.md. In the PR, list each issue, what you changed and why, and put the rest in a "next time" list. Run the Job 1 tests before opening the PR.

## Job 3: Friend-testing prep (branch: feature/friend-testing)
- On the Goals Profile, add a "Try with a sample student" button that loads a clearly labeled sample profile. It must never overwrite a real saved profile without asking first, and must be easy to clear.
- Add a small feedback section on every page, linking to one feedback address in a single config spot. Use a clearly marked placeholder, since Preston will add the real link, and say so in the PR.
- Add a short TESTING-GUIDE.md that Preston can send to friends: what the app is, 5 things to try, and how to give feedback.
- Run the Job 1 tests before opening the PR.

## Job 4: Data freshness report (branch: docs/data-check, report only)
For each file in data/, check whether its sources show a newer catalog year, new dates or broken links. Don't change any data. Write the findings to DATA-CHECK.md: what's current, what looks outdated and the exact source for each, and open a PR with it.

## When you finish (or run out of usage)
Write a short morning summary as your final message: each job's status, the PR links, every choice you made on your own, and anything Preston needs to decide. Remind him to review and merge the PRs and save his progress to GitHub.
