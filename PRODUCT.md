# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Now:** BYU–Hawaii business students (Accounting; Business Management with a Finance, Marketing or Supply Chain Management concentration) planning their path from freshman year to a first job, most of them transferring to BYU Provo. They use it on their phones between classes and on laptops when planning a semester.
- **Direction (confirmed by Preston):** grow beyond transfer students into everything an academic advisor does, available anywhere, anytime: course selection, choosing professors, and more than an advisor can offer.

## Product Purpose
Help a student plan every semester, know which classes count, and hit career milestones so they graduate on time and land an internship or job. Success means:
- Students graduate on time, with no wasted semesters or classes that don't transfer.
- Students hit internship and recruiting deadlines with a résumé ready.
- Students share it with friends and plan together.

## Positioning
A free advisor that is always available and built on fixed rules: official catalogs and transfer guides decide what counts, and the app explains the plan around them. It never guesses whether a class transfers.

## Operating Context
Students fill in a Goals Profile once (or import classes from a degree audit, transcript or Canvas list), then return to the planner, transfer check, career timeline and recruiting radar each semester. They copy their plan into a free AI chat to ask questions, and share plans with friends by link.

## Capabilities and Constraints
- Pages: Goals Profile, Import my classes, Semester Planner (with costs), Transfer Check, Career Timeline, Ask the Advisor (Copy for AI), What If mode, Résumé, Job Gap Finder, Recruiting Radar, Plan with Friends.
- Plain HTML, CSS and JavaScript with no build step, hosted free on GitHub Pages. Data is saved only in the student's browser (localStorage key `advisorProfile`); no accounts, no server, no API keys in the browser.
- Official data lives in `data/` with sources and retrieval dates, updated yearly.
- **Open decisions:**
  - How the "replace an advisor" direction fits the current rule that, when a source is missing, the app tells the student to confirm with their advisor. The rule stays until decided.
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
