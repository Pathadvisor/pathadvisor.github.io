/* =========================================================
   Semester Planner page
   Shows the plan from planner-engine.js and saves the settings.
   Uses: profile-store.js, planner-engine.js, cost-engine.js,
   data/byuh/2026-27/byuh-requirements.json (official BYU–Hawaii catalog data)
   and data/shared/semester-costs.json (official tuition and costs).
   ========================================================= */

const DATA_URL = DataFiles.byuhRequirements;

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let data = null;
let planner = null;   // created once the data has loaded
let costData = null;
let costs = null;     // cost estimator (cost-engine.js)

// Only the first semester starts open; the rest name their classes and credits while closed.
const foldState = new Map();   // folds the student opened or closed, kept across redraws

// A fold that remembers the student's choice when the plan is redrawn.
function remember(details, key, openByDefault) {
  details.open = foldState.has(key) ? foldState.get(key) : openByDefault;
  details.addEventListener('toggle', () => foldState.set(key, details.open));
  return details;
}

/* ---------------------------------------------------------
   1. Show it on the page
   --------------------------------------------------------- */

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

// Always in view, right under the first semester, because a "finished" plan still needs these.
const missing = () => el('p', 'hint not-in-plan', 'Not in this plan yet: your two minors or certificates, and electives to reach 120 credits.');

function render() {
  const settings = profile.plannerSettings;
  const { semesters, notes, unplaced, leftAtTransfer, total } = planner.buildPlan();
  const transfer = planner.transferTerm();
  // Students who transfer graduate from BYU, so the BYU–Hawaii plan isn't
  // compared with their graduation date.
  const grad = transfer ? null : planner.graduationTerm();

  // --- Alerts ---
  const alerts = $('alerts');
  alerts.innerHTML = '';
  if (!Object.values(settings.terms).some(Boolean)) {
    alerts.append(notice('warning', 'Choose at least one semester you plan to attend.'));
  }
  const last = semesters[semesters.length - 1];
  if (grad && last && planner.termIndex(last) > planner.termIndex(grad)) {
    alerts.append(notice('warning',
      `This plan finishes in ${planner.termName(last.term)} ${last.year}, after your expected graduation (${planner.termName(grad.term)} ${grad.year}). Try more credits per semester or attending more semesters, and talk to your advisor.`));
  }
  if (leftAtTransfer.length) {
    alerts.append(notice('',
      `Your plan stops before ${transfer.label}, when you start at BYU, and puts classes that count at BYU first (based on BYU's transfer records). These ${leftAtTransfer.length} BYU–Hawaii requirements don't fit before then. At BYU you'll meet requirements under BYU's rules instead, so check with BYU advisement:`,
      leftAtTransfer.map((n) => `${n.code} · ${n.title}`), 'requirements'));
  }
  if (unplaced.length) {
    alerts.append(notice('warning', 'These classes couldn\'t be placed in the next ' + MAX_SEMESTERS + ' semesters. Check their prerequisites and when they\'re offered:',
      unplaced.map((n) => `${n.code} · ${n.title}`), 'classes'));
  }
  if (notes.length) alerts.append(notice('', 'Things to check:', notes, 'things to check'));
  $('alerts-section').hidden = !alerts.children.length;

  // --- Semesters ---
  const plan = $('plan');
  plan.innerHTML = '';
  if (!semesters.length && !unplaced.length && !leftAtTransfer.length) {
    const done = el('div', 'card');
    done.append(el('h3', '', 'Nothing left to plan'), el('p', '', 'Every requirement this planner covers is already complete. Nice work! Confirm with your advisor.'));
    plan.append(done);
  }
  semesters.forEach((s, i) => {
    // Each semester is a fold: "Fall 2027 · 5 classes · 15 credits".
    const card = remember(el('details', 'card semester'), `semester-${s.term}-${s.year}`, i === 0);
    card.style.zIndex = semesters.length - i;   // each one tucks under the one before
    const late = grad && planner.termIndex(s) > planner.termIndex(grad);
    if (late) card.classList.add('is-late');
    const summary = el('summary', 'details-summary semester-summary');
    const head = el('div', 'semester-head');
    const count = s.courses.length;
    head.append(el('h3', '', `${planner.termName(s.term)} ${s.year}`),
      el('span', 'semester-credits', `${count} ${count === 1 ? 'class' : 'classes'} · ${s.credits} credits`));
    summary.append(head);
    card.append(summary);
    card.append(el('p', 'semester-cost', `Estimated cost: ${formatMoney(costs.byuhSemester(s.term).total)}`));
    if (late) card.append(el('p', 'hint', 'After your expected graduation'));

    if (!s.courses.length) {
      card.append(el('p', 'hint', 'No required classes fit this semester (waiting on prerequisites or offerings). Room for minor or elective classes.'));
    } else {
      const list = el('ul', 'course-list');
      s.courses.forEach((c) => {
        const li = el('li', 'course');
        const left = el('div');
        const title = el('span', 'course-code', c.code);
        left.append(title, document.createTextNode(' ' + c.title));
        if (c.retake) left.append(el('span', 'tag tag-warn', 'Retake'));
        if (!c.offered) left.append(el('span', 'tag tag-warn', 'Check schedule'));
        left.append(el('span', 'course-note', c.minGrade ? `${c.group} · needs ${c.minGrade} or better` : c.group));
        li.append(left, el('span', 'course-credits', `${c.credits} ${Number(c.credits) === 1 ? 'credit' : 'credits'}`));
        list.append(li);
      });
      card.append(list);
    }
    plan.append(card);
    if (i === 0) plan.append(missing());
  });
  if (!semesters.length) plan.append(missing());

  // --- Summary ---
  // When the plan stops at transfer, count only the classes planned here,
  // and show the requirements left for BYU on their own line.
  const atByu = leftAtTransfer.length;
  $('summary-remaining').textContent = String(total - atByu);
  $('summary-remaining-label').textContent = atByu ? 'Classes left at BYU–Hawaii' : 'Classes left';
  $('summary-remaining-extra').hidden = !atByu;
  $('summary-remaining-extra').textContent = atByu ? `+ ${atByu} to sort out at BYU` : '';
  $('summary-finish').textContent = last ? `${planner.termName(last.term)} ${last.year}` : (total ? '–' : 'Done');
  $('summary-finish-label').textContent = transfer ? 'Last BYU–Hawaii semester' : 'Planned finish';
  $('summary-cost').textContent = semesters.length ? formatMoney(costs.planCost(semesters)) : '–';

  renderCosts(semesters, transfer);
  describeSettings();
}

// The "Semester costs" card: what one semester costs, the plan's total,
// and what one extra semester costs (including income given up).
function renderCosts(semesters, transfer) {
  const box = $('cost-details');
  box.innerHTML = '';
  const fw = costs.byuhSemester('F');
  const sp = costs.byuhSemester('S');
  const credits = planner.loadFor('F');
  const spring = planner.loadFor('S');

  const table = el('table', 'compare cost-table');
  const head = el('thead');
  const hr = el('tr');
  ['', 'Fall or Winter', 'Spring'].forEach((t) => hr.append(el('th', '', t)));
  head.append(hr);
  const body = el('tbody');
  const row = (label, a, b, strong) => {
    const tr = el('tr');
    tr.append(el(strong ? 'th' : 'td', '', label), el('td', '', formatMoney(a)), el('td', '', formatMoney(b)));
    if (strong) tr.className = 'is-total';
    body.append(tr);
  };
  row(`Tuition (${credits} credits${spring < credits ? `, ${spring} in Spring` : ''})`, fw.tuition, sp.tuition);
  row('Food, housing, books and other costs', fw.living, sp.living);
  row('One BYU–Hawaii semester', fw.total, sp.total, true);
  table.append(head, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  box.append(wrap);

  const list = el('ul', 'cost-list');
  if (semesters.length) {
    list.append(el('li', '', `This plan's ${semesters.length} BYU–Hawaii semester${semesters.length === 1 ? '' : 's'}: about ${formatMoney(costs.planCost(semesters))} in all.`));
  }
  if (transfer) {
    list.append(el('li', '', `Each Fall or Winter semester at BYU: about ${formatMoney(costs.byuSemester().total)}` +
      (costs.settings().living === 'family' ? ' (BYU doesn\'t publish a living-with-family estimate, so this uses its off-campus one).' : '.')));
  }
  list.append(el('li', '',
    `Each extra Fall or Winter semester costs about ${formatMoney(fw.total)}, and you'd start full-time work about 4 months later: about ${formatMoney(costs.lostIncome('F'))} of income given up.`));
  list.append(el('li', '',
    `Each extra Spring semester costs about ${formatMoney(sp.total)}, plus about ${formatMoney(costs.lostIncome('S'))} of income given up (about 2 months).`));
  box.append(list);
}

function fillCostSettings() {
  const s = costs.settings();
  $('tuitionRate').value = s.tuitionRate;
  $('living').value = s.living;
  $('salary').value = s.salary || '';
  $('salary').placeholder = String(costData.salary.amount);
  $('salary-hint').textContent = `Used to estimate income given up by finishing later. Leave blank to use ${formatMoney(costData.salary.amount)}, the ${costData.salary.label}.`;
}

function notice(kind, text, items, noun) {
  const box = el('div', 'notice' + (kind ? ' ' + kind : ''));
  box.append(el('p', '', text));
  if (items && items.length) {
    const ul = el('ul');
    items.forEach((i) => ul.append(el('li', '', i)));
    if (items.length > 5) {
      // Long lists start folded so the plan stays near the top
      const label = (open) => `${open ? 'Hide' : 'Show'} all ${items.length} ${noun || 'items'}`;
      const fold = remember(el('details', 'notice-fold'), 'notice-' + (noun || text), false);
      const summary = el('summary', 'details-summary', label(fold.open));
      fold.addEventListener('toggle', () => { summary.textContent = label(fold.open); });
      fold.append(summary, ul);
      box.append(fold);
    } else {
      box.append(ul);
    }
  }
  return box;
}


/* ---------------------------------------------------------
   2. Settings: read, save and react to changes
   --------------------------------------------------------- */

function fillSettings() {
  const s = profile.plannerSettings;
  $('creditsPerSemester').value = planner.loadFor('F');
  $('credits-limit').innerHTML = creditLimitText(data.creditLimits);
  ['F', 'W', 'S'].forEach((t) => { $('term-' + t).checked = Boolean(s.terms[t]); });
  $('mathPlacement').checked = s.mathPlacement;

  // A dropdown for each "choose one" group in this major/concentration.
  const box = $('choices');
  box.innerHTML = '';
  planner.chooseOneGroups().forEach((g, i) => {
    const field = el('div', 'field');
    const id = 'choice-' + i;
    const label = el('label', '', g.label);
    label.htmlFor = id;
    const select = el('select');
    select.id = id;
    g.chooseOne.forEach((c) => {
      const info = planner.courseInfo(c.course);
      select.add(new Option(`${c.course} · ${info ? info.title : ''}`, c.course));
    });
    select.value = s.choices[g.label] || g.chooseOne[0].course;
    select.addEventListener('change', () => {
      s.choices[g.label] = select.value;
      saveAndRender();
    });
    field.append(label, select);
    box.append(field);
  });
}

// What the folded settings say while closed, e.g. "15 credits · Fall, Winter, Spring"
function describeSettings() {
  const s = profile.plannerSettings;
  const credits = planner.loadFor('F');
  const spring = planner.loadFor('S');
  const terms = [['F', 'Fall'], ['W', 'Winter'], ['S', 'Spring']].filter(([t]) => s.terms[t]).map(([, n]) => n);
  $('settings-summary').textContent = `Change: ${credits} credits${s.terms.S && spring < credits ? ` (${spring} in Spring)` : ''} · ${terms.join(', ') || 'no semesters chosen'}`;
  const rate = $('tuitionRate').selectedOptions[0];
  const living = $('living').selectedOptions[0];
  $('cost-summary').textContent = `Change: ${rate ? rate.text : ''} · ${living ? living.text : ''}`;
}

let statusTimer;
function saveAndRender() {
  try {
    AdvisorProfile.save(profile);
    $('save-status').textContent = 'Plan updated';
  } catch {
    $('save-status').textContent = 'Could not save. Your browser may be blocking storage.';
  }
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('save-status').textContent = ''; }, 2500);
  render();
}

$('settings-form').addEventListener('submit', (e) => e.preventDefault());

$('creditsPerSemester').addEventListener('change', () => {
  const n = Math.round(Number($('creditsPerSemester').value));
  // At least 3 so every class can fit, and no more than the school's limit.
  profile.plannerSettings.creditsPerSemester = Math.min(data.creditLimits.perTerm.F, Math.max(3, n || 15));
  $('creditsPerSemester').value = profile.plannerSettings.creditsPerSemester;
  saveAndRender();
});

['F', 'W', 'S'].forEach((t) => {
  $('term-' + t).addEventListener('change', () => {
    profile.plannerSettings.terms[t] = $('term-' + t).checked;
    saveAndRender();
  });
});

$('mathPlacement').addEventListener('change', () => {
  profile.plannerSettings.mathPlacement = $('mathPlacement').checked;
  saveAndRender();
});


$('cost-form').addEventListener('submit', (e) => e.preventDefault());
['tuitionRate', 'living'].forEach((id) => {
  $(id).addEventListener('change', () => {
    profile.costSettings[id] = $(id).value;
    saveAndRender();
  });
});
$('salary').addEventListener('change', () => {
  const n = Math.round(Number($('salary').value));
  profile.costSettings.salary = n > 0 ? n : null;   // blank or 0 = use the BYU Marriott average
  $('salary').value = profile.costSettings.salary || '';
  saveAndRender();
});

/* ---------------------------------------------------------
   3. Start: load the official data, then draw the plan
   --------------------------------------------------------- */

function showSetup(message) {
  $('setup-message').textContent = message;
  $('setup-needed').hidden = false;
  $('planner').hidden = true;
}

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

// BYU's transfer records are loaded too, so students who transfer get the
// classes that count at BYU first (the same plan the other pages show).
Promise.all([
  getJSON(DATA_URL),
  getJSON(DataFiles.byuTransfer),
  getJSON(DataFiles.byuMarriott),
  getJSON(DataFiles.semesterCosts)
])
  .then(([json, equivalencies, marriott, costJson]) => {
    data = json;
    costData = costJson;
    planner = createPlanner(profile, data, { transferValue: transferValue(profile, { equivalencies, marriott }) });
    costs = createCostEstimator(profile, costData, planner);
    if (!data.majors[profile.major]) {
      showSetup('Pick your major on the Goals Profile, then come back here to see your plan. Add the classes you\'ve already taken there too, so they\'re left out of the plan.');
      return;
    }
    $('plan-for').textContent = profile.major + (profile.concentration ? ` (${profile.concentration} concentration)` : '');
    $('retrieved').textContent = data._about.retrieved;
    const links = $('source-links');
    Object.entries(data._about.sources)
      .filter(([, url]) => url.startsWith('https://') && !url.includes('<'))
      .forEach(([name, url], i) => {
        if (i) links.append(', ');
        const a = el('a', '', name.replace(/([A-Z])/g, ' $1').toLowerCase());
        a.href = url;
        links.append(a);
      });
    const costLinks = $('cost-sources');
    Object.entries(costData._about.sources).forEach(([key, url], i) => {
      if (i) costLinks.append(', ');
      const a = el('a', '', { byuhCostOfAttendance: 'BYU–Hawaii cost of attendance', byuTuition: 'BYU tuition',
        byuCostOfAttendance: 'BYU cost of attendance', marriottFactSheet: 'BYU Marriott fact sheet' }[key] || key);
      a.href = url;
      costLinks.append(a);
    });
    $('planner').hidden = false;
    fillSettings();
    fillCostSettings();
    render();
  })
  .catch(() => {
    showSetup('The course data couldn\'t load. If you opened this page straight from a file on your computer, use the online version instead (browsers block data files opened that way).');
  });
