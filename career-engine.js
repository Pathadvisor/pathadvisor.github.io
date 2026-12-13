/* =========================================================
   Career Timeline engine (no page drawing here)
   Shared by the Career Timeline and Ask the advisor pages.
   Builds a personal, dated list of career steps from:
     - the saved profile (profile-store.js),
     - official facts and labeled tips (data/career-timeline.json),
     - BYU Marriott prerequisites (data/byu-marriott-prerequisites.json),
     - the BYU–Hawaii plan settings (planner-engine.js).
   Official steps carry their source link. Tips have type 'tip'.

   Use: const timeline = createCareerTimeline(profile, { career, marriott, planner });
        const dates = timeline.keyDates();
        const steps = timeline.buildSteps(dates);
   ========================================================= */

function createCareerTimeline(profile, { career, marriott, planner }) {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  // When each semester starts (month number), used only to put steps in order.
  const BYUH_TERM_MONTH = { W: 1, S: 5, F: 9 };
  const BYU_TERMS = { W: ['Winter', 1], SP: ['Spring', 5], SU: ['Summer', 7], F: ['Fall', 9] };


  /* ---------------------------------------------------------
     1. Points in time
     --------------------------------------------------------- */

  // A point is { year, month, label }. sortKey puts them in order.
  const sortKey = (p) => p.year * 12 + p.month;
  const byuhSemester = ({ term, year }) =>
    ({ year, month: BYUH_TERM_MONTH[term], label: `${planner.termName(term)} ${year}` });

  function parseTransferTerm(value) {
    const m = /^(W|SP|SU|F)-(\d{4})$/.exec(value || '');
    if (!m) return null;
    const [name, month] = BYU_TERMS[m[1]];
    return { code: m[1], year: Number(m[2]), month, label: `${name} ${m[2]}` };
  }

  // "The last business day of June": the last weekday of June.
  function lastBusinessDayOfJune(year) {
    const d = new Date(year, 5, 30);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
    return d.getDate();
  }


  /* ---------------------------------------------------------
     2. Work out the student's key dates
     --------------------------------------------------------- */

  function keyDates() {
    const today = new Date();
    const now = { year: today.getFullYear(), month: today.getMonth() + 1, label: 'Now' };
    const settings = profile.plannerSettings;
    const limit = settings.creditsPerSemester;
    const creditsNow = profile.classesTaken
      .filter((c) => c.grade !== 'E')
      .reduce((sum, c) => sum + (Number(c.credits) || 0), 0);
    const transfer = parseTransferTerm(profile.transferTerm);

    // BYU–Hawaii semesters still ahead (only the ones the student plans to attend),
    // stopping when they transfer. Assumes a full credit load each semester.
    const semesters = [];
    let t = planner.firstPlanTerm();
    let credits = creditsNow;
    for (let i = 0; i < 18 && semesters.length < 12; i++) {
      const point = byuhSemester(t);
      if (transfer && sortKey(point) >= sortKey(transfer)) break;
      if (settings.terms[t.term]) {
        semesters.push({ ...point, creditsAtStart: credits });
        credits += limit;
      }
      t = planner.nextTerm(t);
    }
    const creditsAtTransfer = credits;

    // First semester with 60+ credits (BYU–Hawaii internship eligibility).
    const minCredits = career.byuhInternship.minCredits;
    const eligibleIndex = creditsNow >= minCredits ? 0 : semesters.findIndex((s) => s.creditsAtStart >= minCredits);
    const internshipEligible = eligibleIndex === -1 ? null : semesters[eligibleIndex];
    const internshipEligibleBefore = eligibleIndex > 0 ? semesters[eligibleIndex - 1] : null;

    const dates = { now, transfer, internshipEligible, internshipEligibleBefore, creditsNow, creditsAtTransfer };
    if (!transfer) return dates;

    // Starting in Winter leaves Winter to finish the BYU-only prerequisites before
    // the June deadline. Starting later in the year means applying the next June.
    const appYear = transfer.code === 'W' ? transfer.year : transfer.year + 1;
    const deadlineDay = lastBusinessDayOfJune(appYear);

    // Estimated credits by the deadline: BYU–Hawaii credits plus a full load for
    // each BYU Fall/Winter semester before June (Winter start: just that Winter;
    // Spring, Summer or Fall start: that Fall and the next Winter).
    const byuSemesters = transfer.code === 'W' ? 1 : 2;
    const creditsAtApplication = creditsAtTransfer + byuSemesters * limit;

    return {
      ...dates,
      appYear,
      creditsAtApplication,
      winterBeforeApplication: { year: appYear, month: 1, label: `Winter ${appYear}` },
      beforeApplication: { year: appYear, month: 2, label: `Before March ${appYear}` },
      applicationOpens: { year: appYear, month: 3, label: `March 1, ${appYear}` },
      may: { year: appYear, month: 5, label: `May ${appYear}` },
      applicationDeadline: { year: appYear, month: 6.5, label: `June ${deadlineDay}, ${appYear}` },
      coreStart: { year: appYear, month: 9, label: `Fall ${appYear}` },
      coreEnd: { year: appYear + 1, month: 4 },
      internship: { year: appYear + 1, month: 5, label: `After Winter ${appYear + 1}` },
      deadlineText: `June ${deadlineDay}, ${appYear}`
    };
  }


  /* ---------------------------------------------------------
     3. Turn facts and tips into timeline steps
     --------------------------------------------------------- */

  function buildSteps(dates) {
    const programName = AdvisorProfile.byuProgram(profile);
    const programFacts = career.marriott.programs[programName] || career.marriott.programs.default;
    const prereqs = marriott.programs[programName];
    const atBYU = prereqs.required.filter((c) => marriott.nonTransferable.includes(c));
    const goal = profile.careerGoal || 'your field';

    const fill = (text) => text
      .replace(/{goal}/g, goal)
      .replace(/{program}/g, programName)
      .replace(/{registerBy}/g, career.byuhInternship.registerBy)
      .replace(/{deadline}/g, `${career.marriott.deadline} (${dates.deadlineText || 'check the date'})`)
      .replace(/{courses}/g, atBYU.map((c) => `${c} (${marriott.courseTitles[c]})`).join(', '))
      .replace(/{recruitingPrepWinter}/g, programFacts.recruitingPrepWinter || '')
      .replace(/{core}/g, programFacts.core || `See the ${programName} flowchart from BYU Marriott advisement for the course sequence after admission.`)
      .replace(/{masters}/g, programFacts.masters || '')
      .replace(/{internshipText}/g, programFacts.internship === 'afterCore'
        ? 'The accounting flowchart lists an internship for credit (ACC 599R, not required) after the junior core.'
        : programFacts.internship === 'afterJuniorYear'
          ? 'The finance flowchart lists an internship (not required) after the junior year.'
          : 'Check your program\'s flowchart for when internships fit.')
      .replace(/{resumeNote}/g, programFacts.resumeRequired === false
        ? 'The accounting application doesn\'t require a résumé, but it does require essays.'
        : `The ${programName} application requires a résumé and an essay.`);

    const sourceFor = (item) => {
      if (item.type !== 'official') return null;
      const key = item.source === 'programFlowchart' ? programFacts.flowchart : item.source;
      return career.sources[key] || null;
    };

    const steps = [];
    for (const item of career.items) {
      if (item.majors && !item.majors.includes(profile.major)) continue;
      if (item.programs && !item.programs.includes(programName)) continue;
      if (item.id === 'transfer' && !atBYU.length) continue;
      const when = dates[item.when];
      if (!when) continue;
      // Skip the Winter FIN 180 step if the student isn't at BYU yet that Winter.
      if (item.when === 'winterBeforeApplication' && dates.transfer && sortKey(dates.transfer) > sortKey(when)) continue;
      steps.push({ ...item, at: when, title: fill(item.title), text: fill(item.text), url: sourceFor(item) });
    }

    // Accounting: courses BYU recommends before the program starts.
    if (programName === 'Accounting' && dates.transfer) {
      const rec = career.marriott.programs.Accounting.recommendedBeforeProgram;
      steps.push({ id: 'acc-recommended', at: { ...dates.transfer, month: dates.transfer.month + 0.1 }, category: 'Classes', type: 'official',
        title: 'Plan the recommended classes before your program',
        text: `The School of Accountancy recommends taking ${rec.join(', ')} before beginning the accounting program, and substantially completing your GE first. FIN 201 and M COM 320 must be taken at BYU.`,
        url: career.sources.accountancyAdmission });
    }

    return steps.sort((a, b) => sortKey(a.at) - sortKey(b.at));
  }

  return { keyDates, buildSteps, sortKey, MONTHS };
}
