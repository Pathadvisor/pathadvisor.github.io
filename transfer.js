/* =========================================================
   Transfer Check page
   Marks each BYU–Hawaii class (taken or planned) as:
     counts : BYU lists an equal BYU course
     maybe  : elective credit only, not evaluated, outside BYU's
              evaluation dates, or a grade below C-
     no     : BYU doesn't accept it, or the class was failed
   Every answer comes from BYU's own records (data/ folder).
   It never guesses: when BYU hasn't decided, the answer is "maybe".
   The checking itself is in transfer-engine.js; this file draws the page.
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let requirements, equivalencies, marriott, planner, transfer;
const defaultProgram = () => AdvisorProfile.defaultProgram(profile);


/* ---------------------------------------------------------
   1. Draw the page
   --------------------------------------------------------- */

function renderMarriott(items) {
  const box = $('marriott');
  box.innerHTML = '';
  const name = profile.transferSettings.byuProgram || defaultProgram();
  const program = marriott.programs[name];

  const facts = el('p', 'hint');
  const stats = program.admitted2026;
  facts.textContent = `${name}: ${stats.admittedPercent}% of ${stats.applicants} applicants were admitted for Fall 2026 (average prerequisite GPA ${stats.averagePrereqGPA}).`
    + (program.minPrereqGPA ? ` A prerequisite GPA of at least ${program.minPrereqGPA.toFixed(1)} is required to apply.` : ' A 3.0 prerequisite GPA is preferred but not required.');
  box.append(facts);

  box.append(el('h3', 'sub-heading', 'Required'));
  box.append(list(program.required.map((p) => transfer.prereqStatus(p, items))));

  if (program.chooseCredits) {
    box.append(el('h3', 'sub-heading', `Plus ${program.chooseCredits.credits} credits from this list`));
    box.append(list(program.chooseCredits.from.map((p) => transfer.prereqStatus(p, items))));
  }

  box.append(el('h3', 'sub-heading', 'BYU Marriott rules for transfer students'));
  const rules = el('ul');
  marriott.rules.forEach((r) => rules.append(el('li', '', r)));
  box.append(rules);
}


function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

const BADGE_TEXT = { counts: 'Counts', maybe: 'Maybe', no: 'Doesn\'t count' };

// A list of rows: name on the left, status badge on the right, details below.
// Classes that count are folded away when there are several, so the
// Maybe and Doesn't count classes (the ones to act on) stay in view.
function list(rows) {
  const counted = rows.filter((r) => r.status === 'counts');
  if (counted.length < 3) return rowList(rows);
  const wrap = el('div');
  const rest = rows.filter((r) => r.status !== 'counts');
  if (rest.length) wrap.append(rowList(rest));
  const fold = el('details', 'counts-fold');
  const label = el('summary', 'details-summary', `Show ${counted.length} classes that count`);
  fold.addEventListener('toggle', () => {
    label.textContent = `${fold.open ? 'Hide' : 'Show'} ${counted.length} classes that count`;
  });
  fold.append(label, rowList(counted));
  wrap.append(fold);
  return wrap;
}

function rowList(rows) {
  const ul = el('ul', 'check-list');
  rows.forEach((r) => {
    const li = el('li', 'check-item');
    const top = el('div', 'check-top');
    const name = el('div');
    if (r.code) name.append(el('span', 'course-code', r.code), document.createTextNode(r.title ? ' ' + r.title : ''));
    else name.append(el('strong', '', r.label));
    if (r.sub) name.append(el('span', 'course-note', r.sub));
    top.append(name, el('span', `badge status-${r.status}`, r.badge || BADGE_TEXT[r.status]));
    li.append(top);
    const detail = el('p', 'check-detail');
    detail.append(el('strong', '', r.headline + '. '), document.createTextNode(r.detail || ''));
    if (r.link) {
      detail.append(' ');
      const a = el('a', '', r.link.text);
      a.href = r.link.href;
      detail.append(a);
    }
    li.append(detail);
    ul.append(li);
  });
  return ul;
}

function asRow(i) {
  const sub = i.source === 'taken'
    ? [i.grade ? `Grade: ${i.grade}` : '', i.when ? transfer.termLabel(i.when) : ''].filter(Boolean).join(' · ')
    : transfer.termLabel(i.when);
  return { code: i.code, title: i.title, sub, ...i.result };
}

function render() {
  const taken = transfer.takenItems();
  const planned = transfer.plannedItems();
  const all = [...taken, ...planned];

  renderMarriott(all);

  const takenBox = $('taken');
  takenBox.innerHTML = '';
  if (taken.length) takenBox.append(list(taken.map(asRow)));
  else {
    const p = el('p', 'empty');
    p.append('No classes yet. Add them on your ');
    const a = el('a', '', 'Goals Profile');
    a.href = 'index.html';
    p.append(a, '.');
    takenBox.append(p);
  }

  const plannedBox = $('planned');
  plannedBox.innerHTML = '';
  if (planned.length) plannedBox.append(list(planned.map(asRow)));
  else plannedBox.append(el('p', 'empty', planner
    ? 'No planned classes. Your plan is complete or empty.'
    : 'Pick your major on the Goals Profile to build a semester plan.'));

  const count = (s) => String(all.filter((i) => i.result.status === s).length);
  $('summary-counts').textContent = count('counts');
  $('summary-maybe').textContent = count('maybe');
  $('summary-no').textContent = count('no');
}

function fillProgramChoice() {
  const select = $('byuProgram');
  Object.keys(marriott.programs).forEach((name) => {
    const suffix = name === defaultProgram() ? ' (matches your major)' : '';
    select.add(new Option(name + suffix, name));
  });
  select.value = profile.transferSettings.byuProgram || defaultProgram();
  select.addEventListener('change', () => {
    profile.transferSettings.byuProgram = select.value === defaultProgram() ? '' : select.value;
    try {
      AdvisorProfile.save(profile);
      $('save-status').textContent = 'Saved';
    } catch {
      $('save-status').textContent = 'Could not save. Your browser may be blocking storage.';
    }
    render();
  });
}


/* ---------------------------------------------------------
   2. Start: load BYU's records and the BYU–Hawaii requirements
   --------------------------------------------------------- */

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

Promise.all([
  getJSON('data/byuh-requirements.json'),
  getJSON('data/byu-transfer-equivalencies.json'),
  getJSON('data/byu-marriott-prerequisites.json')
])
  .then(([req, eq, mar]) => {
    requirements = req;
    equivalencies = eq;
    marriott = mar;
    if (requirements.majors[profile.major]) {
      planner = createPlanner(profile, requirements, { transferValue: transferValue(profile, { equivalencies, marriott }) });
    }
    transfer = createTransferCheck(profile, { equivalencies, marriott, planner });
    $('retrieved').textContent = equivalencies._about.retrieved;
    $('transfer').hidden = false;
    fillProgramChoice();
    render();
  })
  .catch(() => { $('load-error').hidden = false; });
