# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Now:** BYU–Hawaii business students (Accounting; Business Management with a Finance, Marketing or Supply Chain Management concentration) planning their path from freshman year to a first job, most of them transferring to BYU Provo. They use it on their phones between classes and on laptops when planning a semester.
- **Both paths count:** students who transfer to BYU Provo and students who stay at BYU–Hawaii to graduate.
- **Direction (confirmed by Preston):** students at any US school, starting with BYU–Hawaii and adding schools once this one works well.

## Product Purpose
**PathAdvisor is an academic advisor at every student's fingertips, any time, any place.** It aims to do everything a good advisor does, and more, from freshman year (or wherever a student is now) to their first job and beyond.

Help a student plan every semester, know which classes count, and hit career milestones so they graduate on time and land an internship or job. Success means:
- Students graduate on time, with no wasted semesters or classes that don't transfer.
- Students hit internship and recruiting deadlines with a résumé ready.
- Students share it with friends and plan together.

## Positioning
A free advisor that is always available and built on fixed rules: official catalogs and transfer guides decide what counts, and the app explains the plan around them. It never guesses whether a class transfers.

## What students can do
| A student wants to… | PathAdvisor | Status |
| --- | --- | --- |
| Know what to take, and when | Semester plan with prerequisites in order | built |
| Know what counts and transfers | Answers from official catalogs and transfer records, with the source | built for BYU–Hawaii → BYU Provo |
| Graduate on time, for less | Cost of each semester; What If comparisons | built |
| Land an internship or job | Career steps, recruiting deadlines, résumé, job gap check | built; to be made more personal |
| Know what to do this week | A personal checklist with progress | planned |
| Just ask | A chat advisor that knows their plan | planned (today: Copy for AI) |
| Plan grad school and early career | Tests, deadlines, certifications | later |
| Learn from people ahead of them | Alumni mentors | later |

## Operating Context
Students fill in a Goals Profile once (or import classes from a degree audit, transcript or Canvas list), then return to the planner, transfer check, career timeline and recruiting radar each semester. They copy their plan into a free AI chat to ask questions, and share plans with friends by link.

## Capabilities and Constraints
- Pages: My Path (home), Goals Profile, Import my classes, Semester Planner (with costs), Transfer Check, Career Timeline, Ask the Advisor (Copy for AI), What If mode, Résumé, Job Gap Finder, Recruiting Radar, Plan with Friends.
- Plain HTML, CSS and JavaScript with no build step, hosted free on GitHub Pages. Data is saved only in the student's browser (localStorage key `advisorProfile`); no accounts, no server, no API keys in the browser.
- Official data lives in `data/` with sources and retrieval dates, updated yearly.
- **Decided (December 2026):**
  - With no official source, the app never guesses. It says so and points to the office or form that can confirm.
  - Students land on My Path, the home page: where they are, this week's action items, their next semester, and a way to ask the advisor.
  - New features read school names and rules from data (`data/<school>/<year>/`, `js/shared/data-paths.js`), not from words written into pages.
- **Open decisions:**
  - Choosing professors: there is no professor data in the app yet; any ratings would need a real, allowed source.
  - Majors beyond business and schools beyond BYU–Hawaii → BYU Provo.

## Brand Commitments
- Name in use: "AI Academic & Career Advisor"; site address `pathadvisor.github.io`.
- Voice: friendly and plain, short sentences, like a helpful older student.
- Not affiliated with BYU or BYU–Hawaii; never use their logos, seals or official branding.
- Existing visual identity (board-game metaphor, hand-drawn art, logo mark) is recorded in the code; see `css/styles.css` and `assets/`.

## Evidence on Hand
- Official catalogs, transfer equivalencies, costs and recruiting calendars in `data/` (each with sources).
- No real testimonials, usage numbers or student outcomes yet; don't invent any.

## Product Principles
1. Official sources decide what counts; the app explains, it never guesses.
2. The student's data stays on their device.
3. Free and available anywhere, anytime, on a phone first.
4. Every screen should move a student toward graduating on time or landing a job.
5. Plain words over jargon.

## Accessibility & Inclusion
- Works on phones (tested at 360–375px wide) and laptops, with 48px tap targets.
- Fully usable by keyboard, with visible focus.
- Respects "reduce motion" settings.
- Many students are international and speak English as a second language, so copy stays short and plain.
