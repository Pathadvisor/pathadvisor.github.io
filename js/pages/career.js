/* =========================================================
   Career Timeline page
   Builds a personal, dated list of career steps from:
     - the saved profile (profile-store.js),
     - official facts and labeled tips (data/shared/career-timeline.json),
     - BYU Marriott prerequisites (data/byu/2026-27/byu-marriott-prerequisites.json),
     - the BYU–Hawaii plan settings (planner-engine.js + data/byuh/2026-27/byuh-requirements.json).
   Official items link to their source. Tips are labeled "General tip".
   The dates and steps are worked out in career-engine.js; this file draws the page.
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let career, marriott, requirements, planner, timeline;

// Only the first date starts open; the rest name what's due while closed.
const foldState = new Map();   // folds the student opened or closed, kept across redraws
function remember(details, key, openByDefault) {
  details.open = foldState.has(key) ? foldState.get(key) : openByDefault;
  details.addEventListener('toggle', () => foldState.set(key, details.open));
  return details;
}

/* ---------------------------------------------------------
   1. Draw the page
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
  const dates = timeline.keyDates();
  const steps = timeline.buildSteps(dates);
  const showTips = $('showTips').checked;
  const programName = AdvisorProfile.byuProgram(profile);
  const staying = AdvisorProfile.isStaying(profile);
  const moving = AdvisorProfile.isTransferring(profile);

  // --- Summary ---
  $('summary-internship').textContent = dates.internshipEligible ? dates.internshipEligible.label : 'Not set yet';
  $('summary-deadline').textContent = dates.deadlineText || (staying ? 'Not needed' : moving ? 'Not set yet' : 'Only if you transfer');
  $('goal').textContent = profile.careerGoal || 'Not set yet';
  $('program').textContent = staying ? 'Not transferring' : moving ? programName : 'Not decided yet';

  // --- Alerts ---
  const alerts = $('alerts');
  alerts.innerHTML = '';
  if (!dates.transfer && moving) {
    alerts.append(notice('warning', 'Choose your first semester at BYU on your Goals Profile to see your BYU Marriott application dates.',
      { text: 'Go to Goals Profile', href: 'profile.html' }));
  } else if (dates.transfer && timeline.sortKey(dates.transfer) <= timeline.sortKey(dates.now)) {
    alerts.append(notice('warning', `Your first semester at BYU (${dates.transfer.label}) is in the past. Update it on your Goals Profile if your plans changed.`,
      { text: 'Go to Goals Profile', href: 'profile.html' }));
  }
  if (dates.transfer && dates.creditsAtApplication > career.marriott.maxCreditsToApply) {
    alerts.append(notice('warning', `Rough estimate: you may have about ${Math.round(dates.creditsAtApplication)} credits by the ${dates.appYear} deadline. BYU Marriott asks students to apply before reaching 90 credit hours, or to meet with an advisor first. Consider an earlier transfer and talk to BYU Marriott advisement.`));
  }
  if (dates.transfer && dates.transfer.code === 'W') {
    alerts.append(notice('', `Starting in Winter ${dates.transfer.year} means finishing the BYU-only prerequisites that same semester to apply by June. If that's too much, plan to apply the following year.`));
  }
  const g = profile.graduation;
  if (dates.coreEnd && g.year && g.month && Number(g.year) * 12 + Number(g.month) < timeline.sortKey(dates.coreEnd)) {
    alerts.append(notice('warning', `Your expected graduation (${timeline.MONTHS[g.month - 1]} ${g.year}) is before the end of your BYU program's junior year. Update it on your Goals Profile, or ask BYU Marriott advisement about your timeline.`));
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

  groups.forEach((grp, i) => {
    // Each date is a fold. While closed it still names what's due:
    // "June 30, 2028 · BYU Marriott application deadline".
    const section = remember(el('details', 'card timeline-group'), 'when-' + grp.label, i === 0);
    section.style.zIndex = groups.length - i;   // each one tucks under the one before
    const summary = el('summary', 'details-summary timeline-summary');
    const head = el('div', 'timeline-head');
    const more = grp.steps.length - 1;
    head.append(el('h3', 'timeline-when', grp.label),
      el('span', 'timeline-preview', grp.steps[0].title + (more ? ` + ${more} more` : '')));
    summary.append(head);
    section.append(summary);

    // Official steps first in view; several general tips fold behind one line
    const official = grp.steps.filter((s) => s.type !== 'tip');
    const tips = grp.steps.filter((s) => s.type === 'tip');
    const foldTips = tips.length >= 2 && official.length > 0;
    section.append(stepList(foldTips ? official : grp.steps));
    if (foldTips) {
      const label = (open) => `${open ? 'Hide' : 'Show'} ${tips.length} general tips`;
      const fold = remember(el('details', 'tips-fold'), 'tips-' + grp.label, false);
      const sum = el('summary', 'details-summary', label(fold.open));
      fold.addEventListener('toggle', () => { sum.textContent = label(fold.open); });
      fold.append(sum, stepList(tips));
      section.append(fold);
    }
    box.append(section);
  });
}

function stepList(steps) {
    const ul = el('ul', 'check-list');
    steps.forEach((s) => {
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
    return ul;
}


/* ---------------------------------------------------------
   2. Start: load the data, then draw
   --------------------------------------------------------- */

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

$('showTips').addEventListener('change', render);

Promise.all([
  getJSON(DataFiles.careerTimeline),
  getJSON(DataFiles.byuMarriott),
  getJSON(DataFiles.byuhRequirements)
])
  .then(([c, m, r]) => {
    career = c;
    marriott = m;
    requirements = r;
    planner = createPlanner(profile, requirements);
    timeline = createCareerTimeline(profile, { career, marriott, planner });
    $('retrieved').textContent = career._about.retrieved;
    $('career').hidden = false;
    render();
  })
  .catch(() => { $('load-error').hidden = false; });
