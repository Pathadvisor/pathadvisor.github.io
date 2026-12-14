# data/

Official course, transfer, career and cost data used by the app, as JSON files.

Rules for this folder:
- Data must come from official sources (BYU–Hawaii and BYU Provo catalogs and
  transfer guides). Record the source and date for each file.
- Never invent course numbers, requirements or transfer rules.
- Any made-up example data must be clearly labeled as SAMPLE DATA, both in the
  file name (for example `sample-courses.json`) and inside the file.

Folders:
- `byuh/2026-27/`: BYU–Hawaii's catalog for one catalog year.
  - `byuh-requirements.json`: degree requirements (semester planner).
- `byu/2026-27/`: BYU (Provo) rules for the same year.
  - `byu-transfer-equivalencies.json`: how BYU counts each BYU–Hawaii class,
    from BYU's Transfer Equivalency Search (transfer check).
  - `byu-marriott-prerequisites.json`: BYU Marriott admission prerequisites
    and transfer rules (transfer check).
- `shared/`: files not tied to one school's catalog.
  - `career-timeline.json`: official career, internship and BYU Marriott
    application facts with sources, plus general tips marked
    `"type": "tip"` (career timeline).
  - `semester-costs.json`: official 2026–27 tuition and cost-of-attendance
    figures for BYU–Hawaii and BYU, and BYU Marriott's average undergraduate
    starting salary (semester costs). Update it each year when new figures
    come out.
  - `resume-guide.json`: résumé sections and guidance from BYU Marriott's
    official résumé template and BYU–Hawaii Career Services, plus the
    semester check-in questions (résumé).
  - `job-skills.json`: the app's own list of common business skills and
    keywords for the Job Gap Finder (not an official list, so it has an
    `updated` date instead of a source). Each skill links only to
    BYU–Hawaii classes whose official titles clearly cover it.
  - `recruiting-radar.json`: recruiting seasons (BYU–Hawaii career fair, BYU
    on-campus recruiting, BYU Marriott finance recruiting) and tips for the
    Recruiting Radar, with sources. Update it when new recruiting calendars
    come out.

Which year the app uses, and every file's path, are set in one place:
`js/shared/data-paths.js`. The tests check that every file there loads, is
valid JSON and has its source and date. For a new year, see "Yearly upkeep"
in `docs/ARCHITECTURE.md`.

The student's own profile is not stored here. It's saved in their browser
under the key `advisorProfile` (see `js/shared/profile-store.js`).
