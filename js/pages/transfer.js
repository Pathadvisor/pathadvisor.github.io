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

// The labels list is open on laptops and one tap away on phones
$('key-fold').open = window.matchMedia('(min-width: 960px)').matches;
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

  const status = (p) => ({ prereq: p, ...transfer.prereqStatus(p, items) });
  const required = program.required.map(status);
  box.append(el('h3', 'sub-heading', 'Required'));
  box.append(list(required));

  const choice = program.chooseCredits ? transfer.chooseStatus(program.chooseCredits, items) : null;
  if (choice) {
    box.append(el('h3', 'sub-heading', `Plus ${choice.credits} credits you choose`));
    box.append(choiceList(choice));
  }

  // The rules are long, so they start folded
  const fold = el('details', 'counts-fold');
  fold.append(el('summary', 'details-summary', `BYU Marriott rules for transfer students (${marriott.rules.length})`));
  const rules = el('ul');
  marriott.rules.forEach((r) => rules.append(el('li', '', r)));
  fold.append(rules);
  box.append(fold);
  return { required, choice };
}

// The choices: what the student's classes cover, then the rest as plain names.
// They only need some of them, so the rest never get a warning label.
function choiceList({ credits, have, short, covered, others }) {
  const wrap = el('div');
  wrap.append(el('p', 'hint', !have ? `Choose ${credits} credits from this list.`
    : short ? `Your classes cover ${have} of the ${credits} credits. Choose ${short} more.`
    : `Your classes cover this. You don't need the other choices.`));
  if (covered.length) wrap.append(rowList(covered));
  const names = el('ul', 'choice-names');
  others.forEach((r) => names.append(el('li', '', r.label + (r.badge === 'Take at BYU' ? ' (only at BYU)' : ''))));
  if (short) wrap.append(names);
  else if (others.length) {
    const fold = el('details', 'counts-fold');
    fold.append(el('summary', 'details-summary', `See the other ${others.length} choices`), names);
    wrap.append(fold);
  }
  return wrap;
}

// "Your next steps": the few things to do, gathered from the rows below,
// so the same advice isn't repeated on every class.
function renderNextSteps(taken, planned, { required, choice }) {
  const box = $('next-steps');
  box.innerHTML = '';
  const all = [...taken, ...planned];
  const codes = (items) => [...new Set(items.map((i) => i.code))].join(', ');

  if (!all.length) {
    box.append(el('p', '', 'Add the classes you\'ve taken and pick your major, and this page will check each one against BYU\'s records.'));
    const actions = el('div', 'actions');
    actions.append(linkButton('Go to Goals Profile', 'index.html', 'btn-primary'), linkButton('Import my classes', 'import.html', 'btn-secondary'));
    box.append(actions);
    return;
  }

  box.append(el('p', 'hint', `Checked ${all.length} ${all.length === 1 ? 'class' : 'classes'}: ${taken.length} taken, ${planned.length} in your semester plan.`));
  const steps = el('ol', 'next-steps');
  const step = (title, text, link) => {
    const li = el('li');
    li.append(el('strong', '', title), ' ', text);
    if (link) {
      const row = el('div', 'next-step-action');
      row.append(link);
      li.append(row);
    }
    steps.append(li);
  };

  const toEvaluate = all.filter((i) => i.result.link && i.result.link.href === EVALUATION_URL);
  if (toEvaluate.length) {
    // Classes already taken and classes still planned need different words.
    const doneEval = toEvaluate.filter((i) => taken.includes(i));
    const laterEval = toEvaluate.filter((i) => !taken.includes(i));
    const why = [];
    if (doneEval.length) why.push(`BYU hasn't rated ${codes(doneEval)} yet.`);
    if (laterEval.length) why.push(`BYU has no answer yet for ${codes(laterEval)} in the semester you plan to take ${laterEval.length === 1 ? 'it' : 'them'}.`);
    step(`Ask BYU to check ${toEvaluate.length} ${toEvaluate.length === 1 ? 'class' : 'classes'}.`,
      `${why.join(' ')} It's free, and BYU says it answers within three business days.`,
      linkButton('Request a BYU evaluation (BYU site)', EVALUATION_URL, 'btn-secondary btn-small'));
  }
  const atByu = required.filter((r) => r.badge === 'Take at BYU');
  if (atByu.length) {
    step(`Plan ${atByu.map((r) => r.prereq).join(' and ')} at BYU.`,
      `BYU Marriott only accepts ${atByu.length === 1 ? 'this prerequisite' : 'these prerequisites'} from BYU itself.`);
  }
  const notCovered = required.filter((r) => r.badge === 'Not covered yet');
  if (notCovered.length) {
    step(`Cover ${notCovered.map((r) => r.prereq).join(' and ')}.`,
      'No class you\'ve taken or planned counts for it yet. Take it at BYU, or ask BYU to evaluate a BYU–Hawaii class.');
  }
  if (choice && choice.short) {
    step(`Choose ${choice.short}${choice.have ? ' more' : ''} credits for BYU Marriott.`,
      'Pick from the list under BYU Marriott admission prerequisites below. Take them at BYU, or ask BYU to evaluate a BYU–Hawaii class.');
  }
  const electives = all.filter((i) => i.result.headline.startsWith('Elective credit only'));
  if (electives.length) {
    step(`Ask the BYU major advisement center about ${electives.length} ${electives.length === 1 ? 'class' : 'classes'}.`,
      `BYU counts ${codes(electives)} as extra credit, not as a set BYU course. The advisement center decides whether ${electives.length === 1 ? 'it' : 'they'} can fill a major requirement.`);
  }
  if (!steps.children.length) {
    box.append(el('p', '', 'Nothing to do right now: BYU has an answer for every class.'));
  } else {
    box.append(steps);
  }
}

function linkButton(text, href, kind) {
  const a = el('a', `btn btn-link ${kind}`, text);
  a.href = href;
  return a;
}


function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

const BADGE_TEXT = { counts: 'Counts', maybe: 'Maybe', no: 'Doesn\'t count' };
const EVALUATION_URL = 'https://commtech.byu.edu/noauth/transferEquivalency/request/request.php';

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
    const prereq = !r.code && /^([A-Z]{2,5} \d{3}[A-Z]?): (.+)$/.exec(r.label);
    if (r.code) name.append(el('span', 'course-code', r.code), document.createTextNode(r.title ? ' ' + r.title : ''));
    else if (prereq) name.append(el('span', 'course-code', prereq[1]), document.createTextNode(' ' + prereq[2]));
    else name.append(el('strong', '', r.label));
    if (r.sub) name.append(el('span', 'course-note', r.sub));
    const look = r.badge === 'Take at BYU' ? 'take' : r.status;
    top.append(name, el('span', `badge status-${look}`, r.badge || BADGE_TEXT[r.status]));
    li.append(top);
    const detail = el('p', 'check-detail');
    // Classes BYU hasn't evaluated are gathered in "Your next steps",
    // so each row keeps only its short answer instead of the same paragraph and link.
    const toEvaluate = r.link && r.link.href === EVALUATION_URL;
    const text = toEvaluate && !r.byu && /^Not evaluated/.test(r.headline)
      ? 'Listed in your next steps above.'
      : (r.detail || '');
    detail.append(el('strong', '', r.headline + '. '), document.createTextNode(text));
    if (r.link && !toEvaluate) {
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

  renderNextSteps(taken, planned, renderMarriott(all));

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
    const suffix = name === defaultProgram() ? ' · your major' : '';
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
    const open = [...document.querySelectorAll('#transfer details')].map((d) => d.open);
    render();
    const folds = document.querySelectorAll('#transfer details');
    if (folds.length === open.length) folds.forEach((d, i) => { d.open = open[i]; });
  });
}


/* ---------------------------------------------------------
   2. Start: load BYU's records and the BYU–Hawaii requirements
   --------------------------------------------------------- */

// Students who are staying don't need this page: a short card says so.
const staying = AdvisorProfile.isStaying(profile);
$('staying').hidden = !staying;
$('summary').hidden = staying;

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

if (!staying) Promise.all([
  getJSON(DataFiles.byuhRequirements),
  getJSON(DataFiles.byuTransfer),
  getJSON(DataFiles.byuMarriott)
])
  .then(([req, eq, mar]) => {
    requirements = req;
    equivalencies = eq;
    marriott = mar;
    if (requirements.majors[profile.major]) {
      planner = createPlanner(profile, requirements, { transferValue: transferValue(profile, { equivalencies, marriott }) });
    }
    transfer = createTransferCheck(profile, { equivalencies, marriott, planner });
    $('retrieved').textContent = new Date(equivalencies._about.retrieved + 'T12:00:00')
      .toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    $('transfer').hidden = false;
    fillProgramChoice();
    render();
  })
  .catch(() => { $('load-error').hidden = false; });
