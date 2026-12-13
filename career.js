/* =========================================================
   Career Timeline page
   Builds a personal, dated list of career steps from:
     - the saved profile (profile-store.js),
     - official facts and labeled tips (data/career-timeline.json),
     - BYU Marriott prerequisites (data/byu-marriott-prerequisites.json),
     - the BYU–Hawaii plan settings (planner-engine.js + data/byuh-requirements.json).
   Official items link to their source. Tips are labeled "General tip".
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let career, marriott, requirements, planner;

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

function defaultProgram() {
  if (profile.major === 'Accounting') return 'Accounting';
  return { Finance: 'Finance', Marketing: 'Marketing', 'Supply Chain Management': 'Global Supply Chain Management' }[profile.concentration]
    || 'Business Management';
}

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
  const programName = profile.transferSettings.byuProgram || defaultProgram();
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


/* ---------------------------------------------------------
   4. Draw the page
   --------------------------------------------------------- */

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

function notice(kind, text, link) {
  const box = el('div', 'notice' + (kind ? ' ' + kind : ''));
  const p = el('p', '', text);
  if (link) {
    p.append(' ');
    const a = el('a', '', link.text);
    a.href = link.href;
    p.append(a);
  }
  box.append(p);
  return box;
}

function render() {
  const dates = keyDates();
  const steps = buildSteps(dates);
  const showTips = $('showTips').checked;
  const programName = profile.transferSettings.byuProgram || defaultProgram();

  // --- Summary ---
  $('summary-internship').textContent = dates.internshipEligible ? dates.internshipEligible.label : '–';
  $('summary-deadline').textContent = dates.deadlineText || 'Set transfer';
  $('goal').textContent = profile.careerGoal || 'Not set yet';
  $('program').textContent = programName;

  // --- Alerts ---
  const alerts = $('alerts');
  alerts.innerHTML = '';
  if (!dates.transfer) {
    alerts.append(notice('warning', 'Choose your first semester at BYU on your Goals Profile to see your BYU Marriott application dates.',
      { text: 'Go to Goals Profile', href: 'index.html' }));
  } else if (sortKey(dates.transfer) <= sortKey(dates.now)) {
    alerts.append(notice('warning', `Your first semester at BYU (${dates.transfer.label}) is in the past. Update it on your Goals Profile if your plans changed.`,
      { text: 'Go to Goals Profile', href: 'index.html' }));
  }
  if (dates.transfer && dates.creditsAtApplication > career.marriott.maxCreditsToApply) {
    alerts.append(notice('warning', `Rough estimate: you may have about ${Math.round(dates.creditsAtApplication)} credits by the ${dates.appYear} deadline. BYU Marriott asks students to apply before reaching 90 credit hours, or to meet with an advisor first. Consider an earlier transfer and talk to BYU Marriott advisement.`));
  }
  if (dates.transfer && dates.transfer.code === 'W') {
    alerts.append(notice('', `Starting in Winter ${dates.transfer.year} means finishing the BYU-only prerequisites that same semester to apply by June. If that's too much, plan to apply the following year.`));
  }
  const g = profile.graduation;
  if (dates.coreEnd && g.year && g.month && Number(g.year) * 12 + Number(g.month) < sortKey(dates.coreEnd)) {
    alerts.append(notice('warning', `Your expected graduation (${MONTHS[g.month - 1]} ${g.year}) is before the end of your BYU program's junior year. Update it on your Goals Profile, or ask BYU Marriott advisement about your timeline.`));
  }
  if (!dates.internshipEligible && dates.transfer) {
    alerts.append(notice('', 'At your planned pace you won\'t reach 60 credits before transferring, so a BYU–Hawaii internship isn\'t on this timeline.'));
  }
  $('alerts-section').hidden = !alerts.children.length;

  // --- Timeline, grouped by date ---
  const box = $('timeline');
  box.innerHTML = '';
  const groups = [];
  steps.filter((s) => showTips || s.type !== 'tip').forEach((s) => {
    const label = s.at.label;
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.steps.push(s);
    else groups.push({ label, steps: [s] });
  });

  groups.forEach((grp) => {
    const section = el('section', 'card timeline-group');
    section.append(el('h3', 'timeline-when', grp.label));
    const ul = el('ul', 'check-list');
    grp.steps.forEach((s) => {
      const li = el('li', 'check-item');
      const top = el('div', 'check-top');
      top.append(el('strong', '', s.title), el('span', 'tag category', s.category));
      const text = el('p', 'check-detail', s.text);
      const foot = el('p', 'step-source');
      if (s.type === 'tip') {
        foot.append(el('span', 'badge tip', 'General tip'), document.createTextNode(' Not an official requirement.'));
      } else if (s.url) {
        foot.append('Source: ');
        const a = el('a', '', new URL(s.url).hostname + (s.url.endsWith('.pdf') ? ' (flowchart PDF)' : ''));
        a.href = s.url;
        foot.append(a);
      }
      li.append(top, text, foot);
      ul.append(li);
    });
    section.append(ul);
    box.append(section);
  });
}


/* ---------------------------------------------------------
   5. Start: load the data, then draw
   --------------------------------------------------------- */

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

$('showTips').addEventListener('change', render);

Promise.all([
  getJSON('data/career-timeline.json'),
  getJSON('data/byu-marriott-prerequisites.json'),
  getJSON('data/byuh-requirements.json')
])
  .then(([c, m, r]) => {
    career = c;
    marriott = m;
    requirements = r;
    planner = createPlanner(profile, requirements);
    $('retrieved').textContent = career._about.retrieved;
    $('career').hidden = false;
    render();
  })
  .catch(() => { $('load-error').hidden = false; });
