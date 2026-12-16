/* Checks the My Path logic (js/engines/path-engine.js) with made-up students
   on pretend dates. Run from the project folder:  node tests/check-path.js
   Uses the real data files, so it also notices if a data change breaks it. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const DataFiles = require('../js/shared/data-paths.js');
const json = (key) => JSON.parse(fs.readFileSync(path.join(ROOT, DataFiles[key]), 'utf8'));
const data = { radarData: json('recruitingRadar'), career: json('careerTimeline'), requirements: json('byuhRequirements'),
  equivalencies: json('byuTransfer'), marriott: json('byuMarriott'), costData: json('semesterCosts') };
const ENGINES = ['js/shared/profile-store.js', 'js/engines/planner-engine.js', 'js/engines/transfer-engine.js',
  'js/engines/career-engine.js', 'js/engines/radar-engine.js', 'js/engines/cost-engine.js', 'js/engines/path-engine.js']
  .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');

// BYU's official minimums (BYU's graduation policy; the link is in the data file).
const BYU_TOTALS = data.marriott.graduation;

// The app as one student sees it on one day. `profile` is kept between days.
function open(day, profile, { byu = BYU_TOTALS } = {}) {
  const [y, m, d] = day.split('-').map(Number);
  const now = new Date(y, m - 1, d, 12).getTime();
  class PretendDate extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
  const store = { advisorProfile: JSON.stringify(profile) };
  const box = { Date: PretendDate, data, byuTotals: byu, window: {}, localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } } };
  return vm.runInNewContext(`${ENGINES}
    (() => {
      const profile = AdvisorProfile.load();
      const ok = data.requirements.majors[profile.major];
      const plannerOf = (p) => createPlanner(p, data.requirements, { transferValue: transferValue(p, data) });
      const planner = ok ? plannerOf(profile) : null;
      const timeline = ok ? createCareerTimeline(profile, { career: data.career, marriott: data.marriott, planner }) : null;
      const radar = ok ? createRadar(profile, { radarData: data.radarData, planner, timeline }) : null;
      const path = createMyPath(profile, { radarData: data.radarData, planner, timeline, radar,
        transfer: createTransferCheck(profile, { ...data, planner }), costs: createCostEstimator(profile, data.costData, planner),
        totals: { byuh: data.requirements.university.totalCredits, byu: byuTotals },
        plannerFor: (credits) => plannerOf({ ...profile, plannerSettings: { ...profile.plannerSettings, creditsPerSemester: credits } }) });
      return { profile, path, planner, setDone: (key) => AdvisorProfile.setDone(profile, key, true) };
    })()`, box);
}

const CLASS = { id: 'a', code: 'ACCT 200', name: 'Principles of Accounting I', credits: 3, grade: 'A', semester: 'Fall 2026' };
const DONE_SETUP = { version: 2, name: 'Test', major: 'Accounting', careerGoal: 'Auditor', graduation: { month: '4', year: '2030' }, classesTaken: [CLASS] };
const MOVER = { ...DONE_SETUP, transferSchool: 'BYU Provo', transferTerm: 'F-2027' };
const STAYER = { ...DONE_SETUP, transferSchool: '', transferTerm: '' };

const problems = [];
const check = (ok, message) => { if (!ok) problems.push(message); };
const keys = (list) => list.map((i) => i.key).join(', ');

// 1. A new student is asked for one thing only.
{
  const week = open('2027-01-12', { version: 2 }).path.thisWeek();
  check(keys(week.items) === 'setup-major', `new student should only be asked for a major, got: ${keys(week.items)}`);
}

// 2. A real step comes first, then the answers the class plan depends on, and the list stays short.
{
  const { path: p } = open('2027-02-10', { version: 2, major: 'Business Management' });
  const week = p.thisWeek();
  check(/^todo-[\w-]+, setup-concentration, setup-classes$/.test(keys(week.items)), `a real step, then setup, got: ${keys(week.items)}`);
  check(keys(week.more).endsWith('setup-graduation, setup-goal'), `the date and goal should come after everything else, got: ${keys(week.more)}`);
  check(week.more.some((i) => i.key === 'setup-graduation'), 'the rest of the setup should be waiting in "more"');
}

// 2b. A missing concentration or first semester at BYU keeps its spot, after one real step, until it's answered.
for (const [missing, who] of [['setup-concentration', { ...DONE_SETUP, major: 'Business Management', path: 'stay' }], ['setup-transfer', { ...DONE_SETUP, path: 'transfer' }]]) {
  for (const day of ['2026-12-15', '2027-01-12', '2027-04-06', '2027-07-20', '2027-10-05']) {
    const now = open(day, who);
    for (let done = 0; done < 3; done++) {
      const open3 = now.path.thisWeek().items.filter((i) => !i.done);
      check(open3.some((i) => i.key === missing), `${day}, ${done} done: ${missing} lost its spot: ${keys(open3)}`);
      check(done === 2 || !/^setup-/.test(open3[0].key), `${day}, ${done} done: setup came first: ${keys(open3)}`);
      now.setDone(open3.find((i) => !/^setup-/.test(i.key))?.key || 'none');
    }
  }
}
// 2c. "No finished classes" isn't asked again until the next semester.
{
  const none = { ...DONE_SETUP, path: 'stay', classesTaken: [], noClassesAsOf: 'Fall 2026' };
  const all = (day) => { const week = open(day, none).path.thisWeek(); return keys([...week.items, ...week.more]); };
  check(!all('2026-12-15').includes('setup-classes'), 'asked for classes right after "no finished classes"');
  check(all('2027-01-12').includes('setup-classes'), 'a new semester should ask for finished classes again');
  check(open('2026-12-15', none).path.graduationEstimate().when || !open('2026-12-15', none).path.graduationEstimate().missing?.includes('classes'), 'the estimate still waits for classes');
}

// 3. Students who are staying are never sent toward BYU Provo.
for (const day of ['2027-01-12', '2027-04-20', '2027-07-05', '2027-09-03', '2027-12-10', '2028-03-05', '2028-06-25']) {
  const { path: p } = open(day, STAYER);
  const all = [...p.thisWeek().items, ...p.thisWeek().more];
  check(!all.some((i) => /setup-transfer|application|byu-recruiting|early-admission/.test(i.key)), `${day}: a staying student got a BYU step: ${keys(all)}`);
  check(p.whereAmI().finish.type === 'graduate', `${day}: a staying student should be heading to graduation`);
}

// 4. The end of a semester brings the look-back and look-ahead items; finished ones go away.
{
  const inProgress = { ...MOVER, classesTaken: [{ ...CLASS, grade: 'In progress' }] };
  const dec = open('2026-12-14', inProgress).path.thisWeek();
  const decAll = keys([...dec.items, ...dec.more]);
  check(decAll.includes('checkin-F-2026') && decAll.includes('plan-W-2027'), `December should have the check-in and next semester, got: ${decAll}`);
  check(!decAll.includes('grades-'), 'grades should not be asked for while the semester is still going');
  const jan = open('2027-01-12', inProgress).path.thisWeek();
  check(jan.items[0].key === 'grades-F-2026' && jan.items[0].text.includes('ACCT 200'), `January should ask for Fall grades first, got: ${keys(jan.items)}`);
  const checkedIn = open('2026-12-14', { ...MOVER, resume: { checkIns: { 'F-2026': 'none' } } }).path.thisWeek();
  check(!keys([...checkedIn.items, ...checkedIn.more]).includes('checkin-'), 'a finished check-in is still listed');
}

// 5. A close deadline always makes the list, and leaves once it has passed.
{
  // Starting Fall 2027 means applying by the last business day of June 2028 (June 30).
  const near = open('2028-06-20', MOVER).path.thisWeek();
  check(near.items[0].key === 'application-deadline-2028-6' && near.items[0].url, `June 20: the deadline should be first with its source, got: ${keys(near.items)}`);
  const missing = open('2028-06-20', { ...MOVER, careerGoal: '', graduation: {}, classesTaken: [] }).path.thisWeek();
  check(missing.items[0].key === 'application-deadline-2028-6', 'the deadline should come before missing setup');
  const after = open('2028-07-01', MOVER).path.thisWeek();
  check(!keys([...after.items, ...after.more]).includes('application-deadline'), 'a deadline that has passed is still listed');
}

// 6. Three check-marks finish the week; next week brings new things and nothing twice.
{
  const monday = open('2027-02-08', STAYER);   // a Monday
  const first = monday.path.thisWeek();
  check(first.items.length === 3 && first.doneCount === 0 && !first.finished, `a week should start with 3 open items, got: ${keys(first.items)}`);
  first.items.forEach((i) => monday.setDone(i.key));
  const sunday = open('2027-02-14', monday.profile).path.thisWeek();
  check(sunday.finished && sunday.doneCount === 3 && sunday.items.length === 3, 'three check-marks should finish the week through Sunday');
  check(sunday.more.length > 0, 'there should be more to do for students who want it');
  const next = open('2027-02-15', monday.profile).path.thisWeek();
  check(next.doneCount === 0 && next.items.length === 3 && !next.items.some((i) => first.items.some((f) => f.key === i.key)),
    `the next week should have 3 new items, got: ${keys(next.items)}`);
}

// 7. Reminders already checked off on the Recruiting Radar (saved as "true") stay off the list.
{
  const before = open('2027-09-03', STAYER).path.thisWeek();
  check(keys([...before.items, ...before.more]).includes('byuh-career-fair-2027-9'), 'September should include the career fair');
  const after = open('2027-09-03', { ...STAYER, radarDone: { 'byuh-career-fair-2027-9': true } }).path.thisWeek();
  check(!keys([...after.items, ...after.more]).includes('byuh-career-fair'), 'a reminder done on the Radar is still listed');
}

// 8. There is always something to do, and nothing is listed twice.
for (const who of [MOVER, STAYER, { ...MOVER, major: 'Business Management', concentration: 'Finance' }]) {
  for (let y = 2026; y <= 2029; y++) for (let m = 1; m <= 12; m++) {
    const day = `${y}-${m}-15`;
    const week = open(day, who).path.thisWeek();
    const all = [...week.items, ...week.more];
    check(week.items.length >= 2, `${day}: only ${week.items.length} item(s): ${keys(week.items)}`);
    check(new Set(all.map((i) => i.key)).size === all.length, `${day}: listed twice: ${keys(all)}`);
    check(all.every((i) => i.title && (i.type !== 'official' || i.url) && (i.checkable || i.href)), `${day}: an item is missing its title, source or page`);
  }
}

// 9. Where the student is.
{
  const here = open('2027-01-12', { ...MOVER, classesTaken: [CLASS, { ...CLASS, id: 'b', code: 'MATH 110', semester: 'Winter 2026' }] }).path.whereAmI();
  check(here.credits === 6 && here.semestersDone === 2 && here.now === 'Winter 2027', `wrong place: ${JSON.stringify({ ...here, ahead: undefined, next: undefined })}`);
  check(here.next && here.next.label === 'Spring 2027' && here.next.courses.length > 0, 'the next semester is missing');
  check(here.finish.type === 'transfer' && here.finish.label === 'Fall 2027', 'the path should end at BYU in Fall 2027');
  const there = open('2027-10-01', MOVER);
  check(there.path.whereAmI().atByu && !there.path.whereAmI().next, 'a student at BYU should have no BYU–Hawaii semester next');
  const list = [...there.path.thisWeek().items, ...there.path.thisWeek().more];
  check(!list.some((i) => /todo-(peer-counselor|handshake|pas|ohana|career-connect)|plan-/.test(i.key)), `a student at BYU still gets BYU–Hawaii steps: ${keys(list)}`);
}

// 10. Transfer, stay or not sure: old plans keep their answer, and new ones start with none.
{
  const pathOf = (p) => open('2027-01-12', p).profile;
  check(pathOf({ version: 2 }).path === '', 'a new student should have no answer chosen');
  check(pathOf({ version: 2, transferSchool: 'BYU Provo', transferTerm: 'F-2027' }).path === 'transfer', 'a saved first BYU semester should mean transferring');
  check(pathOf({ version: 2, transferSchool: '', transferTerm: '' }).path === 'stay', 'an emptied transfer school should mean staying');
  const unclear = pathOf({ version: 2, transferSchool: 'BYU Provo', transferTerm: '' });
  check(unclear.path === '' && unclear.transferSchool === 'BYU Provo', 'a plan that only had the filled-in school should be asked, with nothing lost');
  check(pathOf({ ...STAYER, path: 'unsure' }).path === 'unsure', '"not sure yet" was not kept');
  const asks = (p) => keys(open('2027-02-10', p).path.thisWeek().items);
  check(asks({ ...DONE_SETUP, transferSchool: 'BYU Provo' }).includes(', setup-path'), 'an unanswered plan should be asked where they will graduate');
  check(asks({ ...DONE_SETUP, path: 'transfer' }).includes(', setup-transfer'), 'a transferring student should be asked for a first semester');
  check(!/setup-/.test(asks({ ...DONE_SETUP, path: 'unsure' })), 'a student who is not sure should not be asked again');
}

// 11. The sample page's student: 13 credits finished and 14 this semester.
const CLASSES = [['STDEV 101', 2, 'A'], ['ACCT 200', 3, 'A-'], ['MATH 110', 3, 'B+'], ['REL 200', 2, 'A'], ['ENGL 101', 3, 'B']]
  .map(([code, credits, grade], i) => ({ id: `f${i}`, code, name: code, credits, grade, semester: 'Fall 2026' }))
  .concat([['BUSM 186', 3], ['ACCT 210', 3], ['ECON 200', 3], ['MATH 121', 3], ['REL 225', 2]]
    .map(([code, credits], i) => ({ id: `w${i}`, code, name: code, credits, grade: 'In progress', semester: 'Winter 2027' })));
const ALEX = { version: 2, name: 'Alex', major: 'Business Management', concentration: 'Finance', careerGoal: 'Financial analyst',
  graduation: { month: '4', year: '2030' }, classesTaken: CLASSES, plannerSettings: { creditsPerSemester: 14, terms: { F: true, W: true, S: true } } };
const ALEX_MOVES = { ...ALEX, path: 'transfer', transferSchool: 'BYU Provo', transferTerm: 'F-2027' };
const ALEX_STAYS = { ...ALEX, path: 'stay' };
const ALEX_UNSURE = { ...ALEX, path: 'unsure' };
{
  for (const who of [ALEX_MOVES, ALEX_STAYS]) {
    const april = open('2027-04-06', who).path.thisWeek().items;
    check(keys(april) === 'plan-S-2027, checkin-W-2027, todo-peer-counselor', `April: wrong order: ${keys(april)}`);
    check(april[0].action === 'classes' && april[0].classes.length && april[1].action === 'resume', 'April: the steps can\'t be done on the page');
    check(april[0].classes.some((c) => c.byu) === (who === ALEX_MOVES), 'only transferring students should see what BYU says about a class');
    const may = open('2027-05-04', who).path.thisWeek().items;
    check(keys(may) === 'grades-W-2027, todo-peer-counselor, todo-handshake', `May: wrong order: ${keys(may)}`);
    check(may[0].classes.length === 5 && may[0].title === 'Add Winter grades', 'May: the five classes are not ready for grades');
  }
}

// 12. Grades and the résumé check-in count toward the week once they're done.
{
  const may = open('2027-05-04', ALEX_STAYS);
  may.profile.classesTaken.forEach((c) => { if (c.grade === 'In progress') c.grade = 'B'; });
  may.setDone('grades-W-2027');
  const after = open('2027-05-06', may.profile).path.thisWeek();
  check(after.doneCount === 1 && after.items.length === 3, `finished grades should stay on the week's list: ${keys(after.items)}`);
  const april = open('2027-04-06', { ...ALEX_STAYS, resume: { checkIns: { 'W-2027': 'none' } } });
  april.setDone('checkin-W-2027');
  check(april.path.thisWeek().doneCount === 1, 'a finished résumé check-in should count toward the week');
}

// 13. "Not for me" brings in the next step, can be undone, and is never offered on deadlines, grades or setup.
{
  const day = open('2027-05-04', ALEX_STAYS);
  const step = day.path.thisWeek().items[1];
  check(step.canSkip, 'an optional step should offer "Not for me"');
  day.path.putAway(step);
  const week = day.path.thisWeek();
  check(week.items.length === 3 && !week.items.some((i) => i.key === step.key) && week.away.length === 1, `the next step should take its place: ${keys(week.items)}`);
  check(!open('2027-06-04', day.profile).path.thisWeek().away.length, 'a step put away last month should not be listed again');
  day.path.putAway(step, false);
  check(keys(day.path.thisWeek().items) === 'grades-W-2027, todo-peer-counselor, todo-handshake', 'undo should bring the step back');
  day.path.putAway(day.path.thisWeek().items[0]);
  check(!keys(day.path.thisWeek().items).includes('grades-'), '"I don\'t have them yet" should put grades away');
  check(keys(open('2027-05-11', day.profile).path.thisWeek().items).startsWith('grades-'), 'grades should be asked for again a week later');
  for (const d of ['2027-01-12', '2028-02-21', '2028-06-20']) {
    const t = open(d, { ...ALEX_MOVES, concentration: '' }).path.thisWeek();
    check([...t.items, ...t.more].every((i) => !i.canSkip || !/^(setup|grades|plan|checkin|application)/.test(i.key)), `${d}: "Not for me" is offered on something that matters`);
  }
}

// 14. The warning: one real problem, or nothing.
{
  const moving = open('2027-04-06', ALEX_MOVES);
  const w = moving.path.warning();
  check(w.kind === 'byu-check' && w.codes.length && w.url, `a transferring student should hear about unchecked classes: ${JSON.stringify(w)}`);
  moving.path.setAsked(w.codes);
  const then = moving.path.warning();
  check(!then || then.kind !== 'byu-check', 'the same classes are still listed after "I\'ve asked"');
  moving.path.setAsked(w.codes, false);
  check(moving.path.warning().kind === 'byu-check', '"I\'ve asked" could not be undone');

  for (const who of [ALEX_STAYS, ALEX_UNSURE]) {
    const s = open('2027-04-06', who).path.warning();
    check(s.kind === 'min-grade' && s.needs.length && s.needs.every((n) => n.minGrade), `a student who isn't transferring should hear about minimum grades: ${JSON.stringify(s)}`);
    check(open('2027-05-04', who).path.warning() === null, 'no warning once the semester is over');
  }
  check(open('2027-02-10', { ...STAYER, classesTaken: [CLASS] }).path.warning() === null, 'a student with no problem got a warning');
}

// 15. The graduation estimate, worked out by hand for the same student.
//     27 credits done or in progress on April 6, 2027.
{
  const est = (who, credits, day = '2027-04-06') => open(day, who).path.graduationEstimate(credits);
  const spring = est(ALEX_MOVES, 14).next.credits;
  // Transferring: 120 - 27 - 11 in Spring (its limit is 12) = 82 left at BYU, Fall and Winter only.
  //   14 a semester: 82 / 14 = 5.9, so 6 semesters: F27 W28 F28 W29 F29 W30 = April 2030 (the goal)
  //   13 a semester: 82 / 13 = 6.3, so 7 semesters: ... F30 = December 2030 (1 later)
  //   17 a semester: 82 / 17 = 4.8, so 5 semesters: ... F29 = December 2029 (1 sooner)
  check(spring === 11, `expected 11 credits planned in Spring, got ${spring}`);
  [[14, 'April 2030', 0], [13, 'December 2030', 1], [17, 'December 2029', -1]].forEach(([n, when, diff]) => {
    const e = est(ALEX_MOVES, n);
    check(e.finish.label === when && e.difference === diff && e.toGo === 82, `${n} credits: expected ${when} (${diff}), got ${e.finish.label} (${e.difference}), ${e.toGo} to go`);
  });
  // One extra BYU semester: $3,548 tuition + $8,156 living on campus.
  check(est(ALEX_MOVES, 13).cost.join() === '11704,11704', `wrong cost: ${est(ALEX_MOVES, 13).cost}`);
  // Staying, Fall and Winter only: 120 - 27 = 93 left, from Fall 2027.
  //   14 a semester: 93 / 14 = 6.6, so 7 semesters: F27 W28 F28 W29 F29 W30 F30 = December 2030 (1 later)
  const noSpring = { ...ALEX_STAYS, plannerSettings: { creditsPerSemester: 14, terms: { F: true, W: true, S: false } } };
  const stay = est(noSpring, 14);
  check(stay.finish.label === 'December 2030' && stay.difference === 1, `staying: expected December 2030 (1), got ${stay.finish.label} (${stay.difference})`);
  // BYU needs 30 credits earned there, even if fewer are left.
  const nearly = { ...ALEX_MOVES, classesTaken: [...CLASSES, { id: 'x', code: 'OLD 100', name: 'x', credits: 70, grade: 'A', semester: 'Fall 2025' }] };
  const r = est(nearly, 15);
  check(r.semesters.filter((s) => s.byu).reduce((n, s) => n + s.credits, 0) >= 30, 'a transferring student should earn at least 30 credits at BYU');
  // Never before the planner's last semester, at any pace.
  for (const who of [ALEX_STAYS, ALEX_UNSURE, noSpring, STAYER]) for (const n of [12, 14, 18]) {
    const day = open('2027-04-06', { ...who, plannerSettings: { ...(who.plannerSettings || {}), creditsPerSemester: n } });
    const last = day.planner.buildPlan().semesters.pop();
    check(day.planner.termIndex(day.path.graduationEstimate(n).finish) >= day.planner.termIndex(last), `${n} credits: the estimate is before the planner's last semester`);
  }
  // Once Spring starts, its classes only count after the student adds them, and the page says so.
  check(est(ALEX_STAYS, 14).notAdded === null && est(ALEX_STAYS, 14, '2027-05-04').notAdded === 'Spring 2027', 'a semester with no classes added should be pointed out');
  // Anything missing is asked for, not guessed.
  check(est({ ...ALEX_STAYS, graduation: {}, classesTaken: [] }, 14).missing.join() === 'classes', 'missing classes should be asked for');
  check(est({ ...ALEX_MOVES, graduation: {}, transferTerm: '' }, 14).missing.join() === 'transfer', 'a missing first semester at BYU should be asked for');
  // No goal date: the same estimate, with nothing to compare and no goal made up.
  for (const who of [ALEX_MOVES, ALEX_STAYS, ALEX_UNSURE]) for (const n of [12, 14, 18]) {
    const { difference, cost, ...same } = est(who, n);
    const without = est({ ...who, graduation: { month: '', year: '' } }, n);
    check(without.difference === null && without.cost === null, `${who.path}: compared with a goal that isn't there`);
    check(typeof difference === 'number' && JSON.stringify({ ...without, difference: 0, cost: 0 }) === JSON.stringify({ ...est(who, n), difference: 0, cost: 0 }) && same.finish, `${who.path}, ${n} credits: the estimate changed without a goal date`);
  }
  check(est({ version: 2 }, 14).missing.includes('major'), 'a missing major should be asked for');
  check(open('2027-04-06', ALEX_MOVES, { byu: null }).path.graduationEstimate(14).unknown, 'without an official BYU total there should be no estimate');
}

check(BYU_TOTALS.totalCredits === 120 && BYU_TOTALS.residencyCredits === 30 && /^https:\/\/policy\.byu\.edu\//.test(BYU_TOTALS.source), 'BYU\'s graduation minimums or their source are missing');

// BYU–Hawaii's credit limits: 18 in Fall and Winter, 12 in Spring, whatever the student chose.
{
  const { perTerm, source } = data.requirements.creditLimits;
  check(perTerm.F === 18 && perTerm.W === 18 && perTerm.S === 12 && /^https:\/\/policies\.byuh\.edu\//.test(source), 'BYU–Hawaii\'s credit limits or their source are missing');
  for (const who of [ALEX_MOVES, ALEX_STAYS, STAYER]) for (const n of [10, 15, 24]) {
    const day = open('2027-04-06', { ...who, plannerSettings: { creditsPerSemester: n, terms: { F: true, W: true, S: true } } });
    const most = (s) => Math.min(n, perTerm[s.term]);
    const estimate = day.path.graduationEstimate(n).semesters.filter((s) => !s.byu);
    const over = [...day.planner.buildPlan().semesters, ...estimate].filter((s) => s.credits > most(s));
    check(!over.length, `${n} credits chosen, but ${over.map((s) => `${s.term} ${s.year} has ${s.credits}`).join(', ')}`);
    check(day.planner.loadFor('S') === Math.min(n, 12) && day.planner.loadFor('F') === Math.min(n, 18), `${n} credits: wrong limit for a semester`);
  }
  check(open('2027-04-06', ALEX_STAYS).path.graduationEstimate(16).limited && !open('2027-04-06', ALEX_STAYS).path.graduationEstimate(12).limited, 'the estimate should say when the Spring limit changes it');
}

// 16. The next dates: staying and undecided students never see BYU Provo's.
{
  const up = open('2028-03-06', ALEX_MOVES).path.comingUp();
  check(up[0].id === 'application-deadline' && up[0].count === '16' && up[0].unit === 'weeks' && up[0].soon, `March 2028: expected 16 weeks to apply, got ${JSON.stringify(up[0])}`);
  const start = open('2027-04-06', ALEX_MOVES).path.comingUp()[0];
  check(start.id === 'byu-recruiting-season' && start.count === '5' && start.unit === 'months', `April 2027: expected 5 months to recruiting, got ${JSON.stringify(start)}`);
  for (const who of [ALEX_STAYS, ALEX_UNSURE]) for (const d of ['2027-04-06', '2027-09-10', '2028-02-08', '2029-10-01']) {
    const day = open(d, who).path;
    const text = JSON.stringify([day.comingUp(), day.thisWeek(), day.warning()]).replace(/BYU[–-]Hawaii|byuh/gi, '');
    check(!/Marriott|application-|byu-recruiting|byu-check/.test(text), `${d}: a student who isn't transferring got a BYU Provo date`);
  }
  check(open('2027-04-06', ALEX_STAYS).path.comingUp()[0].count === 'Fall 2027', 'the Career Fair has no set date, so it should show its season');
}

if (process.argv.includes('--show')) {
  for (const [name, who] of [['Transferring', MOVER], ['Staying', STAYER]]) for (const day of ['2027-01-12', '2027-04-12', '2027-09-03']) {
    const { path: p } = open(day, who);
    console.log(`\n${name}, ${day}`);
    p.thisWeek().items.forEach((i) => console.log(`  [ ] ${i.title} (${i.type})`));
  }
}
if (problems.length) { console.log('My Path problems:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('My Path: all checks passed');
