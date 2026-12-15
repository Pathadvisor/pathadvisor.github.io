/* =========================================================
   What If page
   Copies the saved profile, applies the changes the student is
   trying, and compares the two side by side. Both columns are
   worked out by the same engines as the other pages, so the
   numbers match. Nothing is saved unless the student presses
   "Use this plan".
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let requirements, equivalencies, marriott, career, costData;

// The rows of the comparison, in order (analyze() returns values in this order).
const ROW_LABELS = [
  'Last BYU–Hawaii semester',
  'BYU–Hawaii semesters left',
  'Estimated cost at BYU–Hawaii',
  'Requirements left for BYU',
  'Planned classes that count at BYU',
  'Finishes by expected graduation',
  'Classes that couldn\'t be placed',
  'BYU–Hawaii internship eligible',
  'BYU Marriott application due',
  'Estimated credits by then'
];

const copyOf = (o) => JSON.parse(JSON.stringify(o));
const concentrationOf = (p) => (p.major === 'Business Management' ? p.concentration : '');


/* ---------------------------------------------------------
   1. The what-if profile (a copy with the changes applied)
   --------------------------------------------------------- */

function whatIfProfile() {
  const p = copyOf(profile);
  p.major = $('wi-major').value;
  p.concentration = p.major === 'Business Management' ? $('wi-concentration').value : '';
  // A different major means a different matching BYU program.
  if (p.major !== profile.major || p.concentration !== concentrationOf(profile)) p.transferSettings.byuProgram = '';
  const n = Math.round(Number($('wi-credits').value));
  p.plannerSettings.creditsPerSemester = Math.min(requirements.creditLimits.perTerm.F, Math.max(3, n || 15));
  p.plannerSettings.terms.S = $('wi-spring').checked;
  // Choosing a BYU semester means transferring. Taking one away leaves it open.
  const term = $('wi-transfer').value;
  if (term) AdvisorProfile.setPath(p, 'transfer', { school: p.transferSchool || DataFiles.schools.to, term });
  else if (p.transferTerm) AdvisorProfile.setPath(p, 'unsure');
  return p;
}

// The student's credits per semester, within the school's limit.
const creditChoice = (p) => Math.min(p.plannerSettings.creditsPerSemester, requirements.creditLimits.perTerm.F);

// What the student changed, in words.
function changes(p) {
  const list = [];
  const majorName = (x) => (x.major ? x.major + (concentrationOf(x) ? ` (${concentrationOf(x)})` : '') : 'no major');
  if (majorName(p) !== majorName(profile)) list.push(`major: ${majorName(p)}`);
  if (creditChoice(p) !== creditChoice(profile)) {
    list.push(`${p.plannerSettings.creditsPerSemester} credits per semester`);
  }
  if (p.plannerSettings.terms.S !== profile.plannerSettings.terms.S) list.push(p.plannerSettings.terms.S ? 'attend Spring' : 'skip Spring');
  if (p.transferTerm !== profile.transferTerm) {
    const option = AdvisorProfile.byuTermOptions(p.transferTerm).find((o) => o.value === p.transferTerm);
    list.push(option ? `start at BYU ${option.label}` : 'not transferring');
  }
  return list;
}


/* ---------------------------------------------------------
   2. Work out one plan's key numbers
   --------------------------------------------------------- */

function analyze(p) {
  if (!requirements.majors[p.major]) return null;
  const planner = createPlanner(p, requirements, { transferValue: transferValue(p, { equivalencies, marriott }) });
  const plan = planner.buildPlan();
  const transfer = createTransferCheck(p, { equivalencies, marriott, planner });
  const planned = transfer.plannedItems();
  const dates = createCareerTimeline(p, { career, marriott, planner }).keyDates();
  const costs = createCostEstimator(p, costData, planner);
  const cost = costs.planCost(plan.semesters);

  const last = plan.semesters[plan.semesters.length - 1];
  const grad = planner.graduationTerm();
  const transferring = Boolean(dates.transfer);
  const semesterName = (s) => `${planner.termName(s.term)} ${s.year}`;

  return {
    planner, plan, costs, cost, last, transferring,
    rows: [
      { value: last ? semesterName(last) : '–' },
      { value: String(plan.semesters.length) },
      { value: formatMoney(cost) },
      { value: transferring ? String(plan.leftAtTransfer.length) : '–' },
      { value: planned.length ? `${planned.filter((i) => i.result.status === 'counts').length} of ${planned.length}` : '–' },
      { value: transferring || !grad || !last ? '–' : (planner.termIndex(last) <= planner.termIndex(grad) ? 'Yes' : 'No'),
        warn: !transferring && grad && last && planner.termIndex(last) > planner.termIndex(grad) },
      { value: String(plan.unplaced.length), warn: plan.unplaced.length > 0 },
      { value: dates.internshipEligible ? dates.internshipEligible.label : (transferring ? 'Not before BYU' : '–') },
      { value: dates.deadlineText || '–' },
      { value: transferring ? `About ${Math.round(dates.creditsAtApplication)}` : '–',
        warn: transferring && dates.creditsAtApplication > career.marriott.maxCreditsToApply }
    ]
  };
}


/* ---------------------------------------------------------
   3. Draw the comparison
   --------------------------------------------------------- */

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

function render() {
  const p = whatIfProfile();
  const now = analyze(profile);
  const next = analyze(p);
  const changed = changes(p);

  $('changes-summary').textContent = changed.length
    ? 'Trying: ' + changed.join('; ') + '.'
    : 'Change something, and you\'ll see only what it affects.';
  $('results').hidden = !changed.length;
  $('use-plan').disabled = !changed.length || !next;

  const body = $('compare-rows');
  body.innerHTML = '';
  ROW_LABELS.forEach((label, i) => {
    const a = now ? now.rows[i] : { value: 'Pick a major' };
    const b = next ? next.rows[i] : { value: 'Pick a major' };
    // Only what this change affects, plus anything that needs attention.
    if (a.value === b.value && !b.warn) return;
    const tr = el('tr', a.value !== b.value ? 'is-changed' : '');
    tr.append(el('th', '', label));
    [a, b].forEach((r) => tr.append(el('td', r.warn ? 'is-warn' : '', r.value + (r.warn ? ' ⚠' : ''))));
    body.append(tr);
  });

  if (!body.children.length) {
    const none = el('td', '', 'This change doesn\'t affect your dates, classes or costs.');
    none.colSpan = 3;
    body.append(el('tr'));
    body.firstChild.append(none);
  }

  $('cost-summary').textContent = now && next ? costDifference(now, next) : '';

  // The what-if semester plan.
  const box = $('whatif-plan');
  box.innerHTML = '';
  if (!next) {
    box.append(el('p', 'empty', 'Pick a major to see a plan.'));
    return;
  }
  const list = el('ul', 'whatif-semesters');
  next.plan.semesters.forEach((s) => {
    const li = el('li');
    li.append(el('strong', '', `${next.planner.termName(s.term)} ${s.year} (${s.credits} credits): `),
      document.createTextNode(s.courses.map((c) => c.code).join(', ') || 'No required classes fit'));
    list.append(li);
  });
  if (!next.plan.semesters.length) list.append(el('li', '', 'No BYU–Hawaii semesters planned.'));
  box.append(list);
  if (next.plan.leftAtTransfer.length) {
    box.append(el('p', 'hint', 'Left for BYU: ' + next.plan.leftAtTransfer.map((n) => n.code).join(', ')));
  }
}


// The cost difference in words, plus income gained or given up by
// finishing earlier or later (only when neither plan transfers, because
// a transferring student's finish date depends on BYU).
function costDifference(now, next) {
  const diff = [next.cost[0] - now.cost[0], next.cost[1] - now.cost[1]];
  if (!diff[0] && !diff[1]) return '';
  const more = diff[0] + diff[1] > 0;
  const size = diff.map((n) => Math.abs(n)).sort((x, y) => x - y);   // [smaller, larger]
  let text = `The what-if costs about ${formatMoney(size)} ${more ? 'more' : 'less'} at BYU–Hawaii.`;
  if (!now.transferring && !next.transferring && now.last && next.last) {
    const months = next.costs.finishKey(next.last) - now.costs.finishKey(now.last);
    if (months) {
      const income = formatMoney(next.costs.incomeForMonths(Math.abs(months)));
      text += months > 0
        ? ` You'd also finish about ${months} months later: about ${income} of income given up.`
        : ` You'd also finish about ${-months} months sooner: about ${income} more income from starting work earlier.`;
    }
  } else if (next.transferring) {
    text += ' Semesters at BYU cost extra (see the Semester Planner).';
  }
  return text;
}


/* ---------------------------------------------------------
   4. Controls
   --------------------------------------------------------- */

function fillControls() {
  $('wi-major').value = profile.major;
  $('wi-concentration').value = concentrationOf(profile);
  $('wi-credits').value = creditChoice(profile);
  $('wi-spring').checked = Boolean(profile.plannerSettings.terms.S);
  const select = $('wi-transfer');
  select.length = 1;   // keep "Not transferring / not sure"
  AdvisorProfile.byuTermOptions(profile.transferTerm).forEach((o) => select.add(new Option(o.label, o.value)));
  select.value = profile.transferTerm;
  showConcentration();
}

function showConcentration() {
  $('wi-concentration-field').hidden = $('wi-major').value !== 'Business Management';
}

function setup() {
  $('wi-credits-limit').innerHTML = creditLimitText(requirements.creditLimits);
  Object.keys(requirements.majors).forEach((m) => $('wi-major').add(new Option(m, m)));
  Object.keys(requirements.majors['Business Management'].concentrations || {})
    .forEach((c) => $('wi-concentration').add(new Option(c, c)));

  $('whatif-form').addEventListener('input', () => { showConcentration(); $('use-status').textContent = ''; render(); });
  $('whatif-form').addEventListener('submit', (e) => e.preventDefault());

  $('use-plan').addEventListener('click', () => {
    const p = whatIfProfile();
    try {
      AdvisorProfile.save(p);
      profile = p;
      fillControls();
      render();
      $('use-status').textContent = 'Saved. Your Goals Profile and every page now use this plan.';
    } catch {
      $('use-status').textContent = 'Could not save. Your browser may be blocking storage.';
    }
  });

  $('start-over').addEventListener('click', () => {
    fillControls();
    $('use-status').textContent = '';
    render();
  });

  fillControls();
  render();
}


/* ---------------------------------------------------------
   5. Start: load the data, then set up
   --------------------------------------------------------- */

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

Promise.all([
  getJSON(DataFiles.byuhRequirements),
  getJSON(DataFiles.byuTransfer),
  getJSON(DataFiles.byuMarriott),
  getJSON(DataFiles.careerTimeline),
  getJSON(DataFiles.semesterCosts)
])
  .then(([req, eq, mar, car, cst]) => {
    costData = cst;
    requirements = req;
    equivalencies = eq;
    marriott = mar;
    career = car;
    $('whatif').hidden = false;
    setup();
  })
  .catch(() => { $('load-error').hidden = false; });
