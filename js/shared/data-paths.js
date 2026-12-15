/* =========================================================
   Where the data files live: the one place to change each year.
   Catalog files are kept by school and catalog year
   (data/byuh/2026-27/, data/byu/2026-27/); files not tied to
   one school's catalog are in data/shared/.
   Next year: copy the year folders to the new year, update the
   files from the official sources, then change CATALOG_YEAR.
   See docs/ARCHITECTURE.md, "Yearly upkeep".
   ========================================================= */
const DataFiles = (() => {
  const CATALOG_YEAR = '2026-27';
  const FROM = 'byuh';   // the school the student attends now: BYU–Hawaii
  const TO = 'byu';      // the school they transfer to: BYU (Provo)
  return {
    year: CATALOG_YEAR,
    schools: { from: 'BYU–Hawaii', to: 'BYU Provo' },   // names shown to students
    // BYU–Hawaii Academic Advising's own pages, only ever opened as links (checked 2026-12-15).
    // The advisor page links to this booking page as "Schedule an Appointment".
    advising: { booking: 'https://app.acuityscheduling.com/schedule.php?owner=21315874', advisors: 'https://advising.byuh.edu/academic-advisors' },
    byuhRequirements: `data/${FROM}/${CATALOG_YEAR}/byuh-requirements.json`,
    byuTransfer: `data/${TO}/${CATALOG_YEAR}/byu-transfer-equivalencies.json`,
    byuMarriott: `data/${TO}/${CATALOG_YEAR}/byu-marriott-prerequisites.json`,
    careerTimeline: 'data/shared/career-timeline.json',
    recruitingRadar: 'data/shared/recruiting-radar.json',
    resumeGuide: 'data/shared/resume-guide.json',
    jobSkills: 'data/shared/job-skills.json',
    semesterCosts: 'data/shared/semester-costs.json'
  };
})();

if (typeof module !== 'undefined') module.exports = DataFiles;   // lets the tests use it
