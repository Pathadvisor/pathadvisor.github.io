# Handoff prompt for Claude Code

Paste everything below the line into Claude Code, opened in this repository.

---

You're helping me build my first web app. I'm a college student, new to coding, so explain things in plain English as you go.

## Start here
1. Read CLAUDE.md in this repository. It describes the app and my workflow rules. Follow those rules throughout.
2. Summarize back to me, in a few sentences, what you understand the app to be and what you'll build first. Wait for my OK before writing any code.

## The app
An AI academic and career advisor for college students. The first version is for BYU–Hawaii business students (accounting, finance, business management) who plan to transfer to BYU Provo. It will eventually include a semester planner, transfer check, career timeline and an AI advisor chat (see CLAUDE.md for the full list and the planned features after that).

## What to build now: the Goals Profile (feature 1 only)
A single page where a student enters:
- Name
- Current school (default: BYU–Hawaii)
- Major: Accounting, Finance or Business Management (dropdown)
- Transfer school (default: BYU Provo)
- Career goal (short text, e.g. "Audit at a Big 4 firm")
- Expected graduation (month and year)
- Classes already taken: a list where they can add, edit and remove classes, each with course code, course name, credits, grade and semester taken

Requirements:
- Answers are saved in the browser (localStorage) so they're still there when the student comes back.
- A summary at the top: total credits completed and number of classes.
- Works well on a phone first, then on a laptop.
- Clean, friendly design. Easy to read, large tap targets, clear labels.
- Basic accessibility: every input has a label, works with the keyboard, good color contrast.

## How to build it (keep it simple)
- Plain HTML, CSS and JavaScript. No frameworks, no build tools, no installs unless you ask me first and explain why.
- Files: index.html, styles.css, app.js. Put future course and transfer data in a /data folder as JSON files.
- Structure the code so later features (semester planner, transfer check) can read the saved profile easily. Keep the saved data in one clearly named object.
- Do not invent real course numbers, requirements or transfer rules. If you need sample data, label it clearly as sample data.
- No AI features, accounts or servers yet. When we add the AI chat later, API keys must never go in the browser code.

## When you're done
1. Tell me how to open and try the page on my computer.
2. List what you built and anything you weren't sure about.
3. Suggest how to put it online for free (for example, GitHub Pages) so I can share it with friends for testing. Explain the steps but don't change any settings without asking.
4. Remind me to save my progress to GitHub, and only commit and push when I say so.
