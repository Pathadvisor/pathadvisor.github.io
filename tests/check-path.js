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
  equivalencies: json('byuTransfer'), marriott: json('byuMarriott') };
const ENGINES = ['js/shared/profile-store.js', 'js/engines/planner-engine.js', 'js/engines/transfer-engine.js',
  'js/engines/career-engine.js', 'js/engines/radar-engine.js', 'js/engines/path-engine.js']
  .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');

// The app as one student sees it on one day. `profile` is kept between days.
function open(day, profile) {
  const [y, m, d] = day.split('-').map(Number);
  const now = new Date(y, m - 1, d, 12).getTime();
  class PretendDate extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
  const store = { advisorProfile: JSON.stringify(profile) };
  const box = { Date: PretendDate, data, window: {}, localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } } };
  return vm.runInNewContext(`${ENGINES}
    (() => {
      const profile = AdvisorProfile.load();
      const ok = data.requirements.majors[profile.major];
      const planner = ok ? createPlanner(profile, data.requirements, { transferValue: transferValue(profile, data) }) : null;
      const timeline = ok ? createCareerTimeline(profile, { career: data.career, marriott: data.marriott, planner }) : null;
      const radar = ok ? createRadar(profile, { radarData: data.radarData, planner, timeline }) : null;
      const path = createMyPath(profile, { radarData: data.radarData, planner, timeline, radar });
      return { profile, path, setDone: (key) => AdvisorProfile.setDone(profile, key, true) };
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

// 2. Missing goals come first, and the list stays short.
{
  const { path: p } = open('2027-02-10', { version: 2, major: 'Business Management' });
  const week = p.thisWeek();
  check(keys(week.items) === 'setup-concentration, setup-classes, setup-transfer', `setup should come first, got: ${keys(week.items)}`);
  check(week.more.some((i) => i.key === 'setup-graduation'), 'the rest of the setup should be waiting in "more"');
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
  check(!decAll.includes('semester-grades'), 'grades should not be asked for while the semester is still going');
  const jan = open('2027-01-12', inProgress).path.thisWeek();
  check(jan.items[0].key === 'semester-grades' && jan.items[0].text.includes('ACCT 200'), `January should ask for Fall grades first, got: ${keys(jan.items)}`);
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

if (process.argv.includes('--show')) {
  for (const [name, who] of [['Transferring', MOVER], ['Staying', STAYER]]) for (const day of ['2027-01-12', '2027-04-12', '2027-09-03']) {
    const { path: p } = open(day, who);
    console.log(`\n${name}, ${day}`);
    p.thisWeek().items.forEach((i) => console.log(`  [ ] ${i.title} (${i.type})`));
  }
}
if (problems.length) { console.log('My Path problems:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('My Path: all checks passed');
