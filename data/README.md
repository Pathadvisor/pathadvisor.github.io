# data/

Course and transfer data will live here as JSON files when we build the
semester planner and transfer check.

Rules for this folder:
- Data must come from official sources (BYU–Hawaii and BYU Provo catalogs and
  transfer guides). Record the source and date for each file.
- Never invent course numbers, requirements or transfer rules.
- Any made-up example data must be clearly labeled as SAMPLE DATA, both in the
  file name (for example `sample-courses.json`) and inside the file.

Files:
- `byuh-requirements.json`: BYU–Hawaii degree requirements (semester planner).
- `byu-transfer-equivalencies.json`: how BYU (Provo) counts each BYU–Hawaii
  class, from BYU's Transfer Equivalency Search (transfer check).
- `byu-marriott-prerequisites.json`: BYU Marriott admission prerequisites and
  transfer rules (transfer check).
- `career-timeline.json`: official career, internship and BYU Marriott
  application facts with sources, plus general tips marked `"type": "tip"`
  (career timeline).
- `semester-costs.json`: official 2026–27 tuition and cost-of-attendance
  figures for BYU–Hawaii and BYU, and BYU Marriott's average undergraduate
  starting salary (semester costs). Update it each year when new figures
  come out.
- `resume-guide.json`: résumé sections and guidance from BYU Marriott's
  official résumé template and BYU–Hawaii Career Services, plus the
  semester check-in questions (résumé).
- `job-skills.json`: the app's own list of common business skills and
  keywords for the Job Gap Finder (not an official list). Each skill links
  only to BYU–Hawaii classes whose official titles clearly cover it.
- `recruiting-radar.json`: recruiting seasons (BYU–Hawaii career fair, BYU
  on-campus recruiting, BYU Marriott finance recruiting) and tips for the
  Recruiting Radar, with sources. Update it when new recruiting calendars
  come out.

The student's own profile is not stored here. It's saved in their browser
under the key `advisorProfile` (see `app.js`).
