> Archived: this work is finished. Don't run this prompt again.

# Canvas import handoff prompt for Claude Code

Paste everything below the line into Claude Code, opened in this repository.
Or just tell Claude Code: "Pull the latest changes from GitHub, then read CANVAS-IMPORT-HANDOFF.md and follow the prompt in it."

---

Let's add an "Import my classes" feature so students don't have to type in every class they've already taken. Explain things in plain English as you go.

## Start here
1. Pull the latest changes from GitHub. Read CLAUDE.md and HANDOFF.md and follow their rules (explain before changing files, ask before installing anything, keep it simple, work on a branch, merge only when I say so).
2. Look at how classes are stored now (profile-store.js, app.js, the classes list on index.html) and at data/byuh-requirements.json. Tell me your plan in plain English and wait for my OK before writing code.

## Background: why not a direct Canvas connection
Canvas's API policy says apps used by many people must use OAuth, which needs a developer key from BYU–Hawaii's IT team, and we can't ask students to paste personal access tokens. Canvas also blocks API calls from other websites' browser code, so it would need a server. So for now: no Canvas API, no tokens, no server, no passwords.

## What to build
An "Import my classes" button on the Goals Profile (index.html) that opens a simple import screen:
1. **Pick a source**, with short how-to steps for each:
   - My degree audit (best: has credits and grades)
   - My unofficial transcript
   - My Canvas course list (the All Courses page)
2. **Paste the text** into a big text box. Optional: upload a degree audit or transcript PDF and read its text in the browser. That needs a library such as PDF.js, so ask me first, and if we add it, pin the version and load it only on this page.
3. **Find the classes**: pick out course codes (like ECON 200), course names, credits, grades and semesters. Match each code against data/byuh-requirements.json to fill in the official name and credits when the pasted text is missing them. Never invent a class, grade or credit amount.
4. **Review before saving**: show a checklist of every class found, all checked by default. Students can uncheck, edit any field, see which ones matched the catalog and which didn't ("Not in our catalog — check this one"), and add missing ones by hand.
5. **Save**: add the checked classes to the profile's existing classes list. Skip duplicates (same course code and semester) and tell the student how many were added and how many were already there.

Match the new screen to the app's current design (styles, components and motion from the visual refresh).

## Privacy and safety
- Everything happens in the student's browser. Nothing is uploaded or sent anywhere.
- Don't keep the pasted text or the PDF after the import finishes, only the classes they confirm.
- Put a short note on the import screen saying this, and that they should double-check grades against their official records.

## What must not break
- Keep the saved data in localStorage under "advisorProfile" with the same shape. If the import needs new fields, add them through profile-store.js (blank() and upgrade()) so older profiles still load.
- Adding, editing and removing classes by hand must still work exactly as before.

## Test it
- Make 3 sample pastes (degree audit, transcript and Canvas course list) with clearly fake sample data, and save them as test files so we can re-check later.
- Test messy pastes: extra spaces, page headers, repeated classes and classes not in the catalog.
- Test on a phone-sized screen and with the keyboard only.

## Later (don't build now)
Draft, but don't send, a short email I could send to BYU–Hawaii's IT or Canvas team asking whether they'd approve a developer key for an official "Connect Canvas" button, explaining what the app reads (course list only) and how student data stays private.

## When you're done
List what you built, show me how to try it, note anything you weren't sure about, and remind me to save my progress to GitHub. Commit, push and merge only when I say so.
