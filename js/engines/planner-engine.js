/* =========================================================
   Planner engine (shared)
   The semester-planning logic, used by the Semester Planner
   and the Transfer Check. It doesn't touch the page.

   Usage:
     const planner = createPlanner(profile, data);
     const plan = planner.buildPlan();
   where data is data/byuh/2026-27/byuh-requirements.json.

   It places each remaining class in the earliest semester where:
     - its prerequisites are already done,
     - it's offered that semester,
     - it fits under the student's credit limit and the school's (loadFor),
     - and (for religion) it's the only religion class that semester.
   ========================================================= */

const MAX_SEMESTERS = 16;              // safety stop for the planning loop
const GRADE_ORDER = ['E', 'D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A'];
const TERM_ORDER = ['W', 'S', 'F'];    // order of semesters within a calendar year

// "acct 200", "ACCT200" and "ACCT-200" all become "ACCT200".
const normCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// The school's credit limits in words, with links (HTML). Used by the Semester Planner and What If.
const creditLimitText = ({ perTerm, source, requestPage }) =>
  `<a href="${source}" target="_blank" rel="noopener">BYU–Hawaii's limit</a> is ${perTerm.F} credits in Fall or Winter and ${perTerm.S} in Spring, so your plan stays within that. `
  + `To take more, <a href="${requestPage}" target="_blank" rel="noopener">ask your major program dean for approval</a>.`;

// options.transferValue (optional): a function from transfer-engine.js that
// says how much each class is worth at BYU. Used only when the student has
// a first semester at BYU, to put those classes first.
function createPlanner(profile, data, options = {}) {
  const norm = normCode;

  /* ---------------------------------------------------------
     1. Small helpers
     --------------------------------------------------------- */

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

  // Credits that fit in one semester ('F', 'W' or 'S'): the student's choice, up to the
  // school's official limit. Everything that counts semesters uses this one rule.
  function loadFor(term, wanted = profile.plannerSettings.creditsPerSemester) {
    return Math.min(wanted, data.creditLimits.perTerm[term]);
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

  // The student's first semester at BYU (Goals Profile), e.g. 'F-2027'.
  // BYU has Winter, Spring, Summer and Fall; month = when it starts.
  const BYU_TERMS = { W: ['Winter', 1], SP: ['Spring', 5], SU: ['Summer', 7], F: ['Fall', 9] };
  const BYUH_START_MONTH = { W: 1, S: 5, F: 9 };
  function transferTerm() {
    const m = /^(W|SP|SU|F)-(\d{4})$/.exec(profile.transferTerm || '');
    if (!m) return null;
    const [name, month] = BYU_TERMS[m[1]];
    return { code: m[1], year: Number(m[2]), month, label: `${name} ${m[2]}` };
  }

  // A BYU–Hawaii semester is planned only if it starts before the BYU one does.
  function beforeTransfer(t) {
    const tr = transferTerm();
    return !tr || t.year * 12 + BYUH_START_MONTH[t.term] < tr.year * 12 + tr.month;
  }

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
    // Students who transfer: classes worth more at BYU go first, and so do
    // the classes that lead to them (a class gets the highest value of
    // anything it unlocks, so prerequisites are never left behind).
    const value = options.transferValue && transferTerm() ? options.transferValue : null;
    const worthMemo = new Map();
    const worth = (n) => {
      if (!value) return 0;
      if (worthMemo.has(n.code)) return worthMemo.get(n.code);
      worthMemo.set(n.code, 0);   // guards against loops
      const w = Math.max(value(n), ...unlocks(n).map(worth));
      worthMemo.set(n.code, w);
      return w;
    };

    const queue = [...needs].sort((a, b) =>
      (b.firstSemester ? 1 : 0) - (a.firstSemester ? 1 : 0) || worth(b) - worth(a) ||
      depth(b) - depth(a) || a.code.localeCompare(b.code));

    // Credits now: completed + in progress (those finish before the plan starts).
    const startCredits = profile.classesTaken
      .filter((c) => c.grade !== 'E')
      .reduce((sum, c) => sum + (Number(c.credits) || 0), 0);

    const placedAt = new Map();   // norm(code) -> semester number in the plan
    const semesters = [];
    let t = firstPlanTerm();
    let attended = 0;
    // Assume each semester adds a full load (major + minor classes) toward class standing.
    let standing = startCredits;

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
    let stoppedAtTransfer = false;
    while (anyTerm && placedAt.size < queue.length && attended < MAX_SEMESTERS) {
      // Students who transfer stop planning BYU–Hawaii classes when they start at BYU.
      if (!beforeTransfer(t)) { stoppedAtTransfer = true; break; }
      if (settings.terms[t.term]) {
        const semNum = attended;
        const limit = loadFor(t.term);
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
        standing += limit;
        attended++;
      }
      t = nextTerm(t);
    }

    // Drop empty semesters at the end.
    while (semesters.length && !semesters[semesters.length - 1].courses.length) semesters.pop();

    // Classes not placed: either they don't fit before the student transfers
    // (leftAtTransfer), or they couldn't be placed at all (unplaced).
    const remaining = queue.filter((n) => !placedAt.has(norm(n.code)));
    return {
      semesters, notes, total: needs.length,
      unplaced: stoppedAtTransfer ? [] : remaining,
      leftAtTransfer: stoppedAtTransfer ? remaining : []
    };
  }



  return { buildPlan, loadFor, chooseOneGroups, courseInfo, graduationTerm, transferTerm, beforeTransfer, termIndex, termName, firstPlanTerm, nextTerm, gradeRank };
}
