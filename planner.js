/* =========================================================
   Semester Planner
   Reads the saved profile (profile-store.js) and the official
   BYU–Hawaii requirements (data/byuh-requirements.json), then
   places each remaining class in the earliest semester where:
     - its prerequisites are already done,
     - it's offered that semester,
     - it fits under the student's credit limit,
     - and (for religion) it's the only religion class that semester.
   The plan never guesses: anything uncertain gets a note.
   ========================================================= */

const DATA_URL = 'data/byuh-requirements.json';
const MAX_SEMESTERS = 16;              // safety stop for the planning loop
const GRADE_ORDER = ['E', 'D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A'];
const TERM_ORDER = ['W', 'S', 'F'];    // order of semesters within a calendar year

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let data = null;


/* ---------------------------------------------------------
   1. Small helpers
   --------------------------------------------------------- */

// "acct 200", "ACCT200" and "ACCT-200" all become "ACCT200".
const norm = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// How good a grade is. Pass, "In progress" and blank are treated as
// meeting any minimum (we can't know yet), so they rank highest.
function gradeRank(grade) {
  if (!grade || grade === 'P' || grade === 'In progress') return 99;
  const i = GRADE_ORDER.indexOf(grade);
  return i === -1 ? 99 : i;
}
function meetsGrade(record, minGrade) {
  return !minGrade || gradeRank(record.grade) >= GRADE_ORDER.indexOf(minGrade);
}
function higherGrade(a, b) {
  if (!a) return b;
  if (!b) return a;
  return GRADE_ORDER.indexOf(a) >= GRADE_ORDER.indexOf(b) ? a : b;
}

function courseInfo(code) {
  const key = Object.keys(data.courses).find((k) => norm(k) === norm(code));
  return key ? { code: key, ...data.courses[key] } : null;
}

// Classes the student has taken (failed classes don't count).
// If a class was repeated, keep the best grade.
function takenClasses() {
  const map = new Map();
  for (const c of profile.classesTaken) {
    if (c.grade === 'E') continue;
    const key = norm(c.code);
    const prev = map.get(key);
    if (!prev || gradeRank(c.grade) > gradeRank(prev.grade)) map.set(key, c);
  }
  return map;
}


/* ---------------------------------------------------------
   2. Semesters: "Winter 2027", "Spring 2027", "Fall 2027", ...
   --------------------------------------------------------- */

function termName(t) { return data.termNames[t]; }

// The first semester to plan is the one after the current one.
function firstPlanTerm(today = new Date()) {
  const m = today.getMonth() + 1;
  const y = today.getFullYear();
  if (m <= 4) return { term: 'S', year: y };   // Winter is under way
  if (m <= 8) return { term: 'F', year: y };   // Spring is under way
  return { term: 'W', year: y + 1 };           // Fall is under way
}

function nextTerm({ term, year }) {
  const i = TERM_ORDER.indexOf(term);
  return i === TERM_ORDER.length - 1 ? { term: TERM_ORDER[0], year: year + 1 } : { term: TERM_ORDER[i + 1], year };
}

// A number that grows with time, so semesters can be compared.
const termIndex = ({ term, year }) => year * 3 + TERM_ORDER.indexOf(term);

// Expected graduation month -> the semester that ends then (approximate).
function graduationTerm() {
  const m = Number(profile.graduation.month);
  const y = Number(profile.graduation.year);
  if (!m || !y) return null;
  return { term: m <= 4 ? 'W' : m <= 8 ? 'S' : 'F', year: y };
}


/* ---------------------------------------------------------
   3. Work out which classes are still needed
   --------------------------------------------------------- */

function chooseOneGroups() {
  const major = data.majors[profile.major];
  const conc = major.concentrations && major.concentrations[profile.concentration];
  return [...major.groups, ...(conc ? conc.groups : [])].filter((g) => g.chooseOne);
}

function buildNeeds() {
  const taken = takenClasses();
  const settings = profile.plannerSettings;
  const needs = [];
  const notes = [];
  const has = (code) => needs.some((n) => norm(n.code) === norm(code));

  function addCourse(code, group, minGrade) {
    if (has(code)) return;
    const info = courseInfo(code);
    if (!info) return;
    const record = taken.get(norm(code));
    if (record && meetsGrade(record, minGrade)) return;          // already done
    const need = { ...info, group, minGrade, retake: Boolean(record) };
    if (record) {
      notes.push(`${info.code}: your grade is ${record.grade}, but this requirement needs ${minGrade} or better. The plan includes a retake. Retakes are limited, so talk to your advisor.`);
    }
    needs.push(need);
  }

  // --- Major (and concentration) ---
  const major = data.majors[profile.major];
  const conc = major.concentrations ? major.concentrations[profile.concentration] : null;
  if (major.concentrations && !conc) {
    notes.push('Choose a concentration (Finance, Marketing or Supply Chain Management) on your Goals Profile to add its classes to the plan.');
  }
  const gradeRules = {};
  (conc ? conc.gradeRules : []).forEach((r) => { gradeRules[norm(r.course)] = r.minGrade; });
  const groups = [...major.groups, ...(conc ? conc.groups : [])];

  for (const g of groups) {
    if (g.courses) {
      g.courses.forEach((c) => addCourse(c.course, g.label, higherGrade(c.minGrade, gradeRules[norm(c.course)])));
    } else if (g.chooseOne) {
      // Already finished one of the options? Then this group is done.
      const done = g.chooseOne.some((c) => {
        const r = taken.get(norm(c.course));
        return r && meetsGrade(r, c.minGrade);
      });
      if (done) continue;
      const chosen = g.chooseOne.find((c) => c.course === settings.choices[g.label]) || g.chooseOne[0];
      addCourse(chosen.course, g.label, chosen.minGrade);
    }
  }

  // --- University core ---
  for (const g of data.university.groups) {
    if (g.courses) g.courses.forEach((c) => addCourse(c.course, g.label, c.minGrade));
    if (g.satisfiedBy && !g.satisfiedBy.some((code) => taken.has(norm(code)) || has(code))) {
      notes.push(`${g.label}: none of the approved classes is in your plan. Check with your advisor.`);
    }
  }

  // --- Religion ---
  const usedForCornerstone = new Set();
  for (const c of data.religion.cornerstones) {
    const done = c.anyOf.find((alt) => alt.every((code) => taken.has(norm(code))));
    if (done) { done.forEach((code) => usedForCornerstone.add(norm(code))); continue; }
    // Partly done (e.g. REL 121 but not REL 122)? Finish that path; otherwise use the first one.
    const partial = c.anyOf.find((alt) => alt.some((code) => taken.has(norm(code))));
    const path = partial || c.anyOf[0];
    path.forEach((code) => {
      if (taken.has(norm(code))) usedForCornerstone.add(norm(code));
      else addCourse(code, 'Religion: cornerstone');
    });
  }
  const scripture = data.religion.electives.scripture.map(norm);
  const electivesTaken = [...taken.keys()].filter((k) => k.startsWith('REL') && !usedForCornerstone.has(k));
  const scriptureTaken = electivesTaken.some((k) => scripture.includes(k));
  let electivesNeeded = Math.max(0, data.religion.electives.count - electivesTaken.length);
  if (!scriptureTaken && electivesNeeded === 0) electivesNeeded = 1;
  for (let i = 0; i < electivesNeeded; i++) {
    const needsScripture = !scriptureTaken && i === 0;
    needs.push({
      code: `Religion elective ${i + 1}`,
      title: needsScripture ? 'Choose a scripture course (for example REL 211 or REL 301)' : 'Choose any religion elective',
      credits: data.religion.electives.creditsEach,
      offered: null,
      prereqs: [],
      religion: true,
      placeholder: true,
      group: 'Religion: elective'
    });
  }

  // --- Missing prerequisites (for example MATH 107 before MATH 121) ---
  let added = true;
  while (added) {
    added = false;
    for (const need of [...needs]) {
      for (const options of need.prereqs) {
        const met = options.some((o) =>
          (o.test && settings.mathPlacement) ||
          (o.course && ((taken.has(norm(o.course)) && meetsGrade(taken.get(norm(o.course)), o.minGrade)) || has(o.course))));
        if (met) continue;
        const pick = options.find((o) => o.course && courseInfo(o.course) && courseInfo(o.course).schedulable !== false);
        if (pick && !has(pick.course)) {
          addCourse(pick.course, `Prerequisite for ${need.code}`, pick.minGrade);
          added = true;
        }
      }
    }
  }

  return { needs, notes, taken };
}


/* ---------------------------------------------------------
   4. Place classes into semesters
   --------------------------------------------------------- */

function buildPlan() {
  const { needs, notes, taken } = buildNeeds();
  const settings = profile.plannerSettings;
  const limit = settings.creditsPerSemester;

  // Classes that unlock long chains of other classes go first.
  const unlocks = (n) => needs.filter((m) => m.prereqs.some((opts) => opts.some((o) => o.course && norm(o.course) === norm(n.code))));
  const depthMemo = new Map();
  const depth = (n) => {
    if (depthMemo.has(n.code)) return depthMemo.get(n.code);
    depthMemo.set(n.code, 0);   // guards against loops
    const d = 1 + Math.max(0, ...unlocks(n).map(depth));
    depthMemo.set(n.code, d);
    return d;
  };
  const queue = [...needs].sort((a, b) =>
    (b.firstSemester ? 1 : 0) - (a.firstSemester ? 1 : 0) || depth(b) - depth(a) || a.code.localeCompare(b.code));

  // Credits now: completed + in progress (those finish before the plan starts).
  const startCredits = profile.classesTaken
    .filter((c) => c.grade !== 'E')
    .reduce((sum, c) => sum + (Number(c.credits) || 0), 0);

  const placedAt = new Map();   // norm(code) -> semester number in the plan
  const semesters = [];
  let t = firstPlanTerm();
  let attended = 0;

  function prereqsMet(need, semNum) {
    return need.prereqs.every((options) => options.some((o) => {
      if (o.test) return settings.mathPlacement;
      const k = norm(o.course);
      if (placedAt.has(k) && placedAt.get(k) < semNum) return true;
      const r = taken.get(k);
      // A class being retaken doesn't count until the retake is done.
      return r && meetsGrade(r, o.minGrade) && !needs.some((n) => n.retake && norm(n.code) === k);
    }));
  }

  const anyTerm = Object.values(settings.terms).some(Boolean);
  while (anyTerm && placedAt.size < queue.length && attended < MAX_SEMESTERS) {
    if (settings.terms[t.term]) {
      const semNum = attended;
      // Assume each earlier semester adds a full load (major + minor classes) toward class standing.
      const standing = startCredits + semNum * limit;
      const sem = { ...t, courses: [], credits: 0 };
      let religionCount = 0;

      // Religion classes are limited to one per semester, so place one first
      // each semester; otherwise they pile up at the end of the plan.
      const order = [...queue.filter((n) => n.religion), ...queue.filter((n) => !n.religion)];
      for (const need of order) {
        const key = norm(need.code);
        if (placedAt.has(key)) continue;
        if (need.offered && !need.offered.includes(t.term)) continue;
        if (need.minCredits && standing < need.minCredits) continue;
        if (need.religion && religionCount >= data.religion.maxClassesPerSemester) continue;
        if (sem.credits + need.credits > limit) continue;
        if (!prereqsMet(need, semNum)) continue;
        sem.courses.push(need);
        sem.credits += need.credits;
        if (need.religion) religionCount++;
        placedAt.set(key, semNum);
      }
      semesters.push(sem);
      attended++;
    }
    t = nextTerm(t);
  }

  // Drop empty semesters at the end.
  while (semesters.length && !semesters[semesters.length - 1].courses.length) semesters.pop();

  const unplaced = queue.filter((n) => !placedAt.has(norm(n.code)));
  return { semesters, notes, unplaced, total: needs.length };
}


/* ---------------------------------------------------------
   5. Show it on the page
   --------------------------------------------------------- */

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

function render() {
  const settings = profile.plannerSettings;
  const { semesters, notes, unplaced, total } = buildPlan();
  const grad = graduationTerm();

  // --- Alerts ---
  const alerts = $('alerts');
  alerts.innerHTML = '';
  if (!Object.values(settings.terms).some(Boolean)) {
    alerts.append(notice('warning', 'Choose at least one semester you plan to attend.'));
  }
  const last = semesters[semesters.length - 1];
  if (grad && last && termIndex(last) > termIndex(grad)) {
    alerts.append(notice('warning',
      `This plan finishes in ${termName(last.term)} ${last.year}, after your expected graduation (${termName(grad.term)} ${grad.year}). Try more credits per semester or attending more semesters, and talk to your advisor.`));
  }
  if (unplaced.length) {
    alerts.append(notice('warning', 'These classes couldn\'t be placed in the next ' + MAX_SEMESTERS + ' semesters. Check their prerequisites and when they\'re offered:',
      unplaced.map((n) => `${n.code} · ${n.title}`)));
  }
  if (notes.length) alerts.append(notice('', 'Things to check:', notes));
  $('alerts-section').hidden = !alerts.children.length;

  // --- Semesters ---
  const plan = $('plan');
  plan.innerHTML = '';
  if (!semesters.length && !unplaced.length) {
    const done = el('div', 'card');
    done.append(el('h3', '', 'Nothing left to plan'), el('p', '', 'Every requirement this planner covers is already complete. Nice work! Confirm with your advisor.'));
    plan.append(done);
  }
  semesters.forEach((s) => {
    const card = el('article', 'card semester');
    const late = grad && termIndex(s) > termIndex(grad);
    if (late) card.classList.add('is-late');
    const head = el('div', 'semester-head');
    head.append(el('h3', '', `${termName(s.term)} ${s.year}`), el('span', 'semester-credits', `${s.credits} credits`));
    card.append(head);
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
        if (c.retake) left.append(el('span', 'tag', 'Retake'));
        if (!c.offered) left.append(el('span', 'tag', 'Check schedule'));
        left.append(el('span', 'course-note', c.minGrade ? `${c.group} · needs ${c.minGrade} or better` : c.group));
        li.append(left, el('span', 'course-credits', `${c.credits} cr`));
        list.append(li);
      });
      card.append(list);
    }
    plan.append(card);
  });

  // --- Summary ---
  $('summary-remaining').textContent = String(total);
  $('summary-finish').textContent = last ? `${termName(last.term)} ${last.year}` : (total ? '–' : 'Done');
}

function notice(kind, text, items) {
  const box = el('div', 'notice' + (kind ? ' ' + kind : ''));
  box.append(el('p', '', text));
  if (items && items.length) {
    const ul = el('ul');
    items.forEach((i) => ul.append(el('li', '', i)));
    box.append(ul);
  }
  return box;
}


/* ---------------------------------------------------------
   6. Settings: read, save and react to changes
   --------------------------------------------------------- */

function fillSettings() {
  const s = profile.plannerSettings;
  $('creditsPerSemester').value = s.creditsPerSemester;
  ['F', 'W', 'S'].forEach((t) => { $('term-' + t).checked = Boolean(s.terms[t]); });
  $('mathPlacement').checked = s.mathPlacement;

  // A dropdown for each "choose one" group in this major/concentration.
  const box = $('choices');
  box.innerHTML = '';
  chooseOneGroups().forEach((g, i) => {
    const field = el('div', 'field');
    const id = 'choice-' + i;
    const label = el('label', '', g.label);
    label.htmlFor = id;
    const select = el('select');
    select.id = id;
    g.chooseOne.forEach((c) => {
      const info = courseInfo(c.course);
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
  // Keep it between 3 and 24 so every class can fit.
  profile.plannerSettings.creditsPerSemester = Math.min(24, Math.max(3, n || 15));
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


/* ---------------------------------------------------------
   7. Start: load the official data, then draw the plan
   --------------------------------------------------------- */

function showSetup(message) {
  $('setup-message').textContent = message;
  $('setup-needed').hidden = false;
  $('planner').hidden = true;
}

fetch(DATA_URL)
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((json) => {
    data = json;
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
    $('planner').hidden = false;
    fillSettings();
    render();
  })
  .catch(() => {
    showSetup('The course data couldn\'t load. If you opened this page straight from a file on your computer, use the online version instead (browsers block data files opened that way).');
  });
