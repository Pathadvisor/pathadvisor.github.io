> Archived: this work is finished. Don't run this prompt again.

# Design tools handoff prompt for Claude Code

Paste everything below the line into Claude Code, opened in this repository.
Or just tell Claude Code: "Pull the latest changes from GitHub, then read DESIGN-TOOLS-HANDOFF.md and follow the prompt in it."

---

Before we keep working on the design, I want to install some design tools. Follow CLAUDE.md: explain each step in plain English and ask me before installing anything.

1. Check that Node.js 20 or newer is installed. If not, tell me how to install it.
2. Impeccable (https://github.com/pbakaus/impeccable): install it for this project following its README, then run its setup (/impeccable init).
3. Emil Kowalski's design skills (https://github.com/emilkowalski/skills): install them for this project only, following the README. List which skills it added.
4. Playwright CLI (https://github.com/microsoft/playwright-cli): install it following the README, including its skills for Claude Code. Then use it to open our site locally, take phone- and laptop-sized screenshots of every page, and show me any visual problems you find.
5. Optional, ask me first: the taste skill from https://github.com/Leonxlnx/taste-skill.

Rules:
- Install only from these official links. Before installing each skill, read its instructions and tell me in one or two sentences what it does and whether it runs any scripts.
- Install skills for this project, not for my whole computer.
- If two skills give conflicting design advice, tell me, and follow Impeccable for typography and layout and Emil's skills for animation.
- Don't commit anything to GitHub until I say so, and keep any test screenshots out of the repository.
