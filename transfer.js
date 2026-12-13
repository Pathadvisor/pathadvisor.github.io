/* =========================================================
   Transfer Check page
   Marks each BYU–Hawaii class (taken or planned) as:
     counts : BYU lists an equal BYU course
     maybe  : elective credit only, not evaluated, outside BYU's
              evaluation dates, or a grade below C-
     no     : BYU doesn't accept it, or the class was failed
   Every answer comes from BYU's own records (data/ folder).
   It never guesses: when BYU hasn't decided, the answer is "maybe".
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let requirements, equivalencies, marriott, planner;

const EVALUATION_REQUEST_URL = 'https://commtech.byu.edu/noauth/transferEquivalency/request/request.php';


/* ---------------------------------------------------------
   1. Semesters and BYU's date codes
   --------------------------------------------------------- */

// BYU year-term codes: year + 1 Winter, 3 Spring, 4 Summer, 5 Fall.
const BYU_TERM_DIGIT = { W: '1', S: '3', F: '5' };
const BYU_TERM_NAME = { 1: 'Winter', 3: 'Spring', 4: 'Summer', 5: 'Fall' };

function byuCode({ term, year }) { return String(year) + BYU_TERM_DIGIT[term]; }
function byuCodeLabel(code) {
  if (!code || code === '19001') return null;
  return `${BYU_TERM_NAME[code[4]] || 'Term ' + code[4]} ${code.slice(0, 4)}`;
}

// Reads what the student typed, like "Fall 2025" or "2025 fall".
// BYU–Hawaii has no summer semester, so "Summer" is read as Spring.
function parseSemester(text) {
  const t = String(text || '').toLowerCase();
  const year = (t.match(/\b(19|20)\d{2}\b/) || [])[0];
  const season = (t.match(/fall|winter|spring|summer/) || [])[0];
  if (!year || !season) return null;
  return { term: { fall: 'F', winter: 'W', spring: 'S', summer: 'S' }[season], year: Number(year) };
}

const termLabel = ({ term, year }) => `${{ F: 'Fall', W: 'Winter', S: 'Spring' }[term]} ${year}`;


/* ---------------------------------------------------------
   2. Check one class against BYU's records
   --------------------------------------------------------- */

function check(code, { grade = '', when = null } = {}) {
  const rows = equivalencies.classes.filter((r) => normCode(r.code) === normCode(code));
  const evaluationLink = { text: 'Request a BYU evaluation', href: EVALUATION_REQUEST_URL };

  if (!rows.length) {
    return { status: 'maybe', headline: 'Not evaluated by BYU yet',
      detail: 'BYU has no record for this BYU–Hawaii class. Ask BYU to evaluate it (free; BYU says it answers within three business days).',
      link: evaluationLink };
  }
  if (grade === 'E') {
    return { status: 'no', headline: 'Failed class', detail: 'A failing grade earns no credit to transfer.' };
  }

  // Pick BYU's evaluation for the semester the class was (or will be) taken.
  const latest = rows.reduce((a, b) => (b.validThrough > a.validThrough ? b : a));
  let row = latest;
  const notes = [];
  if (when) {
    const c = byuCode(when);
    row = rows.find((r) => r.validFrom <= c && c <= r.validThrough);
    if (!row) {
      const after = c > latest.validThrough;
      return { status: 'maybe', headline: after ? 'Outside BYU\'s evaluation dates' : 'Taken before BYU\'s current evaluation',
        detail: after
          ? `BYU's evaluation covers this class only through ${byuCodeLabel(latest.validThrough)}. Taken in ${termLabel(when)}, it will need a new evaluation. (Before then it ${describe(latest)}.)`
          : `BYU's evaluation of this class starts ${byuCodeLabel(latest.validFrom)}. Ask BYU how the ${termLabel(when)} version counts.`,
        link: evaluationLink };
    }
  } else {
    notes.push('Add the semester you took it on your Goals Profile for a more exact check.');
  }

  if (!row.accepted) {
    return { status: 'no', headline: 'Not accepted by BYU', detail: 'BYU doesn\'t accept this class for transfer credit.' };
  }
  if (['D+', 'D', 'D-'].includes(grade)) {
    return { status: 'maybe', headline: 'Elective credit only (grade below C-)',
      detail: 'BYU gives classes below C- elective credit, but not as an equal BYU course.' };
  }

  const validity = row.validThrough ? `BYU evaluation valid through ${byuCodeLabel(row.validThrough)}.` : '';
  if (row.byuEquivalent) {
    const fills = [...row.byuGE.map((g) => `GE: ${g}`), ...row.byuReligion.map((r) => `Religion: ${r}`)];
    return { status: 'counts', headline: `Counts as BYU ${row.byuEquivalent}`, byu: row.byuEquivalent,
      detail: [fills.length ? 'Fills ' + fills.join('; ') + '.' : '', validity, ...notes].filter(Boolean).join(' ') };
  }
  return { status: 'maybe', headline: 'Elective credit only',
    detail: ['Counts toward BYU\'s 120 credits, but not as a specific BYU course. The BYU major advisement center decides if it can fill a major requirement.', validity, ...notes].filter(Boolean).join(' ') };
}

function describe(row) {
  if (!row.accepted) return 'wasn\'t accepted';
  return row.byuEquivalent ? `counted as BYU ${row.byuEquivalent}` : 'counted as elective credit';
}


/* ---------------------------------------------------------
   3. Gather taken and planned classes
   --------------------------------------------------------- */

function takenItems() {
  return profile.classesTaken.map((c) => {
    const when = parseSemester(c.semester);
    return { code: c.code, title: c.name, grade: c.grade, when, source: 'taken',
      result: check(c.code, { grade: c.grade, when }) };
  });
}

function plannedItems() {
  if (!planner) return [];
  const items = [];
  planner.buildPlan().semesters.forEach((s) => {
    s.courses.forEach((c) => {
      const when = { term: s.term, year: s.year };
      const result = c.placeholder
        ? { status: 'maybe', headline: 'Depends on the class you choose',
            detail: 'Most BYU–Hawaii religion classes count toward BYU religion hours. Check the one you pick in BYU\'s Transfer Equivalency Search.' }
        : check(c.code, { when });
      items.push({ code: c.code, title: c.title, when, source: 'planned', result });
    });
  });
  return items;
}


/* ---------------------------------------------------------
   4. BYU Marriott prerequisites
   --------------------------------------------------------- */

function defaultProgram() {
  if (profile.major === 'Accounting') return 'Accounting';
  return { Finance: 'Finance', Marketing: 'Marketing', 'Supply Chain Management': 'Global Supply Chain Management' }[profile.concentration]
    || 'Business Management';
}

// Which of the student's classes count as a given BYU course.
function coveredBy(byuCourse, items) {
  return items.filter((i) => i.result.status === 'counts' && normCode(i.result.byu) === normCode(byuCourse));
}

// One prerequisite line, e.g. "ACC 200", "IS 303 or CS 111", "GSCM 201 and GSCM 211".
function prereqStatus(item, items) {
  const options = item.split(' or ').map((o) => o.split(' and '));
  const title = (c) => marriott.courseTitles[c] ? `${c}: ${marriott.courseTitles[c]}` : c;
  const label = options.map((parts) => parts.map(title).join(' and ')).join(', or ');

  if (options.every((parts) => parts.some((c) => marriott.nonTransferable.includes(c)))) {
    return { status: 'no', badge: 'Take at BYU', label, headline: 'Must be taken at BYU',
      detail: 'BYU Marriott doesn\'t evaluate transfer credit for this course.' };
  }
  for (const parts of options) {
    const found = parts.map((c) => coveredBy(c, items));
    if (found.every((f) => f.length)) {
      const all = found.flat();
      const taken = all.filter((i) => i.source === 'taken');
      const names = all.map((i) => `${i.code}${i.source === 'planned' ? ' (planned ' + termLabel(i.when) + ')' : ''}`).join(', ');
      return { status: 'counts', badge: 'Covered', label,
        headline: taken.length ? `Covered by your ${names}` : `Covered by ${names} in your plan`,
        detail: 'Transfer prerequisites must be graded and on your BYU transcript before the application deadline, and their grades are discounted one step on the application (for example, A to A-).' };
    }
  }
  return { status: 'maybe', badge: 'Not covered yet', label, headline: 'Not covered by your BYU–Hawaii classes yet',
    detail: 'None of your taken or planned BYU–Hawaii classes is listed by BYU as equal to this course. Plan to take it at BYU, or ask BYU to evaluate a BYU–Hawaii class.' };
}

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
  box.append(list(program.required.map((p) => prereqStatus(p, items))));

  if (program.chooseCredits) {
    box.append(el('h3', 'sub-heading', `Plus ${program.chooseCredits.credits} credits from this list`));
    box.append(list(program.chooseCredits.from.map((p) => prereqStatus(p, items))));
  }

  box.append(el('h3', 'sub-heading', 'BYU Marriott rules for transfer students'));
  const rules = el('ul');
  marriott.rules.forEach((r) => rules.append(el('li', '', r)));
  box.append(rules);
}


/* ---------------------------------------------------------
   5. Draw the page
   --------------------------------------------------------- */

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

const BADGE_TEXT = { counts: 'Counts', maybe: 'Maybe', no: 'Doesn\'t count' };

// A list of rows: name on the left, status badge on the right, details below.
function list(rows) {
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
    ? [i.grade ? `Grade: ${i.grade}` : '', i.when ? termLabel(i.when) : ''].filter(Boolean).join(' · ')
    : termLabel(i.when);
  return { code: i.code, title: i.title, sub, ...i.result };
}

function render() {
  const taken = takenItems();
  const planned = plannedItems();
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
   6. Start: load BYU's records and the BYU–Hawaii requirements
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
    if (requirements.majors[profile.major]) planner = createPlanner(profile, requirements);
    $('retrieved').textContent = equivalencies._about.retrieved;
    $('transfer').hidden = false;
    fillProgramChoice();
    render();
  })
  .catch(() => { $('load-error').hidden = false; });
