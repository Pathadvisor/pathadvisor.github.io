/* Safety-net tests: run every check with one command.
     node tests/run-tests.js
   On this computer it uses the Playwright that comes with the Playwright CLI
   (already installed) and Google Chrome. On GitHub, the test workflow
   (.github/workflows/tests.yml) installs Playwright just for that run.
   Nothing is saved in the project.
   It checks that:
   - every page loads at phone (375px) and laptop (1280px) sizes with no
     console errors, no missing files (scripts, styles, pictures, data)
     and no sideways scrolling, with and without a profile
   - an older saved profile (version 1) still loads
   - a plan can be saved to a file and restored on another device
   - adding, editing and removing a class works on the Goals Profile
   - the class import reads every sample in tests/import-samples
   - the app can be installed on a phone (manifest.webmanifest and icons)
   - every data file in js/shared/data-paths.js loads, is valid JSON and
     has its source and date
   The import reader's own checks (tests/check-import.js) and My Path's
   (tests/check-path.js) run first. */
const { execSync, spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');
const DataFiles = require('../js/shared/data-paths.js');

const ROOT = path.join(__dirname, '..');
const SAMPLES = path.join(__dirname, 'import-samples');
const PAGES = ['profile.html', 'import.html', 'planner.html', 'transfer.html', 'career.html', 'ask.html',
  'whatif.html', 'resume.html', 'gap.html', 'radar.html', 'friends.html', 'advisor.html'];
// My Path isn't linked from the other pages yet, so it's checked on its own.
const MY_PATH = 'index.html';
const SIZES = { phone: { width: 375, height: 812 }, laptop: { width: 1280, height: 800 } };

// A version 1 profile, as the first version of the app saved it.
const OLD_PROFILE = {
  version: 1, name: 'Old Test Student', currentSchool: 'BYU–Hawaii', major: 'Finance',
  transferSchool: 'BYU Provo', careerGoal: 'Financial analyst', graduation: { month: '4', year: '2029' },
  classesTaken: [
    { id: 'old1', code: 'ACCT 200', name: 'Principles of Accounting I', credits: 3, grade: 'A', semester: 'Fall 2025' },
    { id: 'old2', code: 'MATH 110', name: 'College Algebra', credits: 3, grade: 'B+', semester: 'Fall 2025' }
  ],
  plannerSettings: { creditsPerSemester: 15 },
  updatedAt: '2025-12-01T00:00:00.000Z'
};

/* ---------- finding Playwright ---------- */
function loadPlaywright() {
  try { return require('playwright-core'); } catch { /* not in this folder */ }
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return require(path.join(globalRoot, '@playwright/cli/node_modules/playwright-core'));
}

async function launch(chromium) {
  try { return await chromium.launch({ channel: 'chrome' }); } catch { /* no Chrome: try Playwright's own */ }
  return chromium.launch();
}

/* ---------- a tiny local web server for this folder ---------- */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.woff2': 'font/woff2' };

function startServer() {
  const server = http.createServer((req, res) => {
    let file = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (file.endsWith('/')) file += 'index.html';
    const full = path.join(ROOT, path.normalize(file));
    if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/* ---------- results ---------- */
let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`  ✗ ${name}\n      ${String(err && err.message || err).split('\n').join('\n      ')}`);
  }
}
function expect(ok, message) { if (!ok) throw new Error(message); }

/* ---------- helpers ---------- */
async function newPage(browser, base, size, profile, { motion = false, timezoneId } = {}) {
  // Reduced motion, so summary numbers show their final value at once.
  const context = await browser.newContext({ viewport: typeof size === 'string' ? SIZES[size] : size, reducedMotion: motion ? 'no-preference' : 'reduce', timezoneId });
  // Fonts come from Google; answer with empty files so the tests work offline.
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  if (profile) {
    await context.addInitScript((p) => {
      if (!sessionStorage.getItem('test-seeded')) {
        localStorage.setItem('advisorProfile', p);
        sessionStorage.setItem('test-seeded', '1');
      }
    }, JSON.stringify(profile));
  }
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  // Any file the page asks this site for and doesn't get is a broken path.
  page.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith(base)) errors.push(`missing file (${r.status()}): ${r.url().slice(base.length)}`);
  });
  page.on('requestfailed', (r) => {
    // The browser cancels downloads when a page reloads; that isn't a broken file.
    if (r.failure() && r.failure().errorText === 'net::ERR_ABORTED') return;
    if (r.url().startsWith(base)) errors.push(`file failed to load: ${r.url().slice(base.length)}`);
  });
  page.on('dialog', (d) => d.accept());
  page.errors = errors;
  return page;
}

async function checkPage(page, url) {
  const response = await page.goto(url, { waitUntil: 'load' });
  expect(response && response.ok(), `page did not load (status ${response && response.status()})`);
  await page.waitForTimeout(300);   // let fetches and entrance motion settle
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow <= 0, `scrolls sideways by ${overflow}px`);
  expect(page.errors.length === 0, `console errors:\n${page.errors.join('\n')}`);
}

/* ---------- My Path ---------- */
const ALEX = {
  version: 2, name: 'Alex Kahananui', major: 'Business Management', concentration: 'Finance', careerGoal: 'Financial analyst',
  graduation: { month: '4', year: '2030' }, plannerSettings: { creditsPerSemester: 14, terms: { F: true, W: true, S: true } },
  classesTaken: [['STDEV 101', 2, 'A'], ['ACCT 200', 3, 'A-'], ['MATH 110', 3, 'B+'], ['REL 200', 2, 'A'], ['ENGL 101', 3, 'B']]
    .map(([code, credits, grade], i) => ({ id: `f${i}`, code, name: code, credits, grade, semester: 'Fall 2026' }))
    .concat([['BUSM 186', 3], ['ACCT 210', 3], ['ECON 200', 3], ['MATH 121', 3], ['REL 225', 2]]
      .map(([code, credits], i) => ({ id: `w${i}`, code, name: code, credits, grade: 'In progress', semester: 'Winter 2027' })))
};
const ALEX_MOVES = { ...ALEX, path: 'transfer', transferSchool: 'BYU Provo', transferTerm: 'F-2027' };
const ALEX_STAYS = { ...ALEX, path: 'stay' };

// For tests that measure what fits on a phone.
async function useStandInFont(page) {
  // Tests run without the real font (see newPage), and each computer's stand-in has its own
  // widths. Arial and Liberation Sans (GitHub) are the same width; 93% is close to Nunito.
  await page.addStyleTag({ content: `
    @font-face { font-family: Nunito; font-weight: 400 600; src: local("Arial"), local("Liberation Sans"); size-adjust: 93%; }
    @font-face { font-family: Nunito; font-weight: 700 900; src: local("Arial Bold"), local("Liberation Sans Bold"); size-adjust: 93%; }` });
  const loaded = await page.evaluate(async () => (await Promise.all([document.fonts.load('600 16px Nunito'), document.fonts.load('900 16px Nunito')])).every((f) => f.length));
  expect(loaded, 'the stand-in font (Arial or Liberation Sans) is not on this computer');
}

/* ---------- The first visit (start.html) ---------- */
async function testFirstVisit(browser, base) {
  const createStart = require('../js/engines/start-engine.js');
  const requirements = JSON.parse(fs.readFileSync(path.join(ROOT, DataFiles.byuhRequirements), 'utf8'));
  const start = createStart(requirements);
  const START = base + 'start.html';
  const DAY = '2026-12-15T10:00:00';
  const small = { width: 390, height: 660 };

  async function visit(profile, run, { size = small, day = DAY, motion = false } = {}) {
    const page = await newPage(browser, base, size, profile, { motion });
    page.setDefaultTimeout(8000);
    page.taps = 0;
    page.tap = async (target) => { page.taps++; await target.click(); };
    page.pick = (label) => page.tap(page.getByRole('button', { name: label, exact: true }));
    page.check1 = (code) => page.tap(page.locator('.pick-row').filter({ hasText: code }));
    page.ask = () => page.textContent('#count');
    page.plan = () => page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')));
    page.marker = () => page.evaluate(() => localStorage.getItem('advisorFirstVisit'));
    try {
      await page.clock.setFixedTime(new Date(day));
      await run(page);
      expect(page.errors.length === 0, `console errors:\n${page.errors.join('\n')}`);
    } finally { await page.context().close(); }
  }
  const atQuestion = (page, n) => page.waitForFunction((x) => document.getElementById('count').textContent.startsWith(`Question ${x} `), n);

  await test('the class lists come from the official data, with nothing missing or listed twice', () => {
    for (const m of start.majors()) {
      const groups = start.groups(m);
      const codes = groups.flatMap((g) => g.codes);
      for (const code of ['STDEV 101', 'ENGL 101', 'MATH 107', 'MATH 110', 'MATH 121', 'REL 121', 'REL 122', 'REL 275', 'ENGL 315']) expect(codes.includes(code), `${m.label}: ${code} is missing`);
      expect(new Set(codes).size === codes.length, `${m.label}: a class is listed twice: ${codes}`);
      expect(codes.every((c) => requirements.courses[c] && requirements.courses[c].title), `${m.label}: a class has no official title`);
      const program = requirements.majors[m.major];
      const own = [...program.groups, ...(m.concentration ? program.concentrations[m.concentration].groups : [])];
      own.flatMap((g) => [...(g.courses || []), ...(g.chooseOne || [])]).filter((c) => requirements.courses[c.course]).forEach((c) => expect(codes.includes(c.course), `${m.label}: required ${c.course} is missing`));
    }
    expect(start.groups(start.majors()[0]).some((g) => g.codes.includes('CS 311')), 'Accounting needs CS 311, a prerequisite');
  });

  await test('only classes these questions added, still without a grade, can be taken back', () => {
    const p = { major: 'Accounting', classesTaken: [{ id: 'x1', code: 'acct 200', name: 'Mine', credits: 3, grade: 'B+', semester: 'Fall 2025' }, { id: 'x2', code: 'ART 105', name: 'Art', credits: 3, grade: '', semester: '' }] };
    const before = JSON.stringify(p.classesTaken);
    for (const when of ['done', 'now', '']) for (const code of ['ACCT 200', 'ART 105']) expect(start.choose(p, code, when) === false, `${code} could be changed`);
    expect(JSON.stringify(p.classesTaken) === before, 'a class added elsewhere changed');
    expect(start.others(p).join() === 'ART 105', 'a class outside the lists should still show');
    start.choose(p, 'REL 200', 'done');
    start.choose(p, 'REL 200', 'now', 'Fall 2026');
    expect(p.classesTaken.length === 3 && p.classesTaken[2].grade === 'In progress' && p.classesTaken[2].semester === 'Fall 2026', 'finished could not become in progress');
    start.choose(p, 'REL 200', '');
    expect(JSON.stringify(p.classesTaken) === before, 'taking it back left something behind');
    start.choose(p, 'REL 200', 'done');
    p.classesTaken[2].grade = 'A';   // added later on the Goals Profile
    expect(start.choose(p, 'REL 200', '') === false && p.classesTaken[2].grade === 'A', 'a grade was erased');
    p.classesTaken[2] = { ...p.classesTaken[2], grade: '', semester: 'Fall 2025' };
    expect(start.choose(p, 'REL 200', '') === false, 'a semester added later was erased');
  });

  const EIGHT = ['STDEV 101', 'ENGL 101', 'MATH 110', 'REL 200', 'REL 225', 'BUSM 186', 'ACCT 200', 'ECON 200'];
  const STUDENTS = [
    { who: 'transferring', major: 'Accounting', where: 'Transfer to BYU Provo', when: 'Fall 2027', done: EIGHT.slice(0, 5), now: EIGHT.slice(5), taps: 14,
      saved: { major: 'Accounting', concentration: '', path: 'transfer', transferSchool: 'BYU Provo', transferTerm: 'F-2027', noClassesAsOf: '' } },
    { who: 'staying', major: 'Finance', where: 'Stay at BYU–Hawaii', when: 'April 2030', done: EIGHT, now: [], taps: 14,
      saved: { major: 'Business Management', concentration: 'Finance', path: 'stay', transferSchool: '', transferTerm: '', noClassesAsOf: '' } },
    { who: 'undecided', major: 'Business Management, still choosing', where: 'Not sure yet', when: 'Not sure yet', done: ['STDEV 101'], now: [], taps: 7, second: 'Choose your concentration',
      saved: { major: 'Business Management', concentration: '', path: 'unsure', transferTerm: '', noClassesAsOf: '' } },
    { who: 'no classes', major: 'Marketing', where: 'Stay at BYU–Hawaii', when: 'December 2030', done: [], now: [], taps: 6,
      saved: { major: 'Business Management', concentration: 'Marketing', path: 'stay', noClassesAsOf: 'Fall 2026' } },
    { who: 'transferring, not sure when', major: 'Finance', where: 'Transfer to BYU Provo', when: 'Not sure yet', done: [], now: ['ENGL 101'], taps: 7, second: 'Choose your first semester at BYU',
      saved: { path: 'transfer', transferSchool: 'BYU Provo', transferTerm: '', noClassesAsOf: 'Fall 2026' } }
  ];
  for (const s of STUDENTS) {
    await test(`${s.who}: ${s.taps} taps from the home page to a useful first step, nothing typed`, () => visit(null, async (page) => {
      await checkPage(page, base + MY_PATH);
      await page.tap(page.getByRole('link', { name: 'Find my next step' }));
      await atQuestion(page, 1);
      await page.pick(s.major);
      await atQuestion(page, 2);
      await page.pick(s.where);
      await atQuestion(page, 3);
      await page.pick(s.when);
      await atQuestion(page, 4);
      for (const c of s.done) await page.check1(c);
      await page.tap(page.locator('#tray-go'));
      await atQuestion(page, 5);
      for (const c of s.done) expect(await page.locator('.pick-row').filter({ hasText: c }).count() === 0, `${c} is finished, so it shouldn't be offered again`);
      for (const c of s.now) await page.check1(c);
      await page.tap(page.locator('#tray-go'));
      await page.locator('#deck .step').first().waitFor();
      expect(page.taps === s.taps, `it took ${page.taps} taps`);
      const p = await page.plan();
      for (const [key, value] of Object.entries(s.saved)) expect(p[key] === value, `${key} was saved as "${p[key]}"`);
      const list = (grade) => p.classesTaken.filter((c) => c.grade === grade).map((c) => c.code).join();
      expect(list('') === s.done.join() && list('In progress') === s.now.join(), `saved: ${JSON.stringify(p.classesTaken)}`);
      expect(await page.marker() === null, 'a finished first visit should leave no marker');
      // The graduation estimate is the reward for finishing. Only a missing first semester at BYU holds it back.
      const tile = await page.textContent('#tile-grad');
      expect(s.who === 'transferring, not sure when' ? /Add your first semester at BYU/.test(tile) : /20\d\d/.test(tile), `graduation: ${tile}`);
      const steps = await page.locator('#deck .step h3').allTextContents();
      expect(/^Check Winter classes/.test(steps[0]), `first step: ${steps}`);
      expect(s.second ? steps.slice(1, 3).some((t) => t.includes(s.second)) : !steps.some((t) => /concentration|semester at BYU|Add the classes|graduation|career goal|major/i.test(t)), `steps: ${steps}`);
    }));
  }
  await test('"Something else" says which majors there are, and saves nothing', () => visit(null, async (page) => {
    await checkPage(page, START);
    await page.pick('Something else');
    const said = await page.textContent('.note:not([hidden])');
    expect(/Accounting and Business Management/.test(said), said);
    expect(await page.plan() === null && await page.marker() === null, 'something was saved');
    await Promise.all([page.waitForURL('**/index.html'), page.getByRole('link', { name: 'Go back' }).click()]);
    await page.locator('#welcome').waitFor();   // the welcome is still there
  }));

  await test('anyone with a saved plan goes to My Path, and nothing in the plan changes', async () => {
    const one = { version: 2, classesTaken: [{ id: 'a', code: 'ART 105', name: 'Art', credits: 3, grade: 'A', semester: 'Fall 2025' }] };
    for (const plan of [{ version: 2, major: 'Accounting' }, one, OLD_PROFILE, ALEX_STAYS]) {
      await visit(plan, async (page) => {
        await page.goto(START + '#q4');
        await page.waitForURL('**/index.html');
        await page.locator('#app').waitFor();
        expect(JSON.stringify(await page.plan()) === JSON.stringify(plan), 'the plan changed');
        expect(await page.marker() === null && !await page.locator('#halfway').isVisible(), 'an old plan looks unfinished');
      });
    }
  });
  await test('a name or a friend\'s plan alone isn\'t a plan, and both are kept', () => {
    const friends = [{ id: 'f1', name: 'Kai', major: 'Accounting', concentration: '', sharedOn: '2026-12-01', semesters: [] }];
    return visit({ version: 2, name: 'Alex', friends }, async (page) => {
      await checkPage(page, base + MY_PATH);
      await Promise.all([page.waitForURL('**/start.html*'), page.getByRole('link', { name: 'Choose my major' }).click()]);
      await atQuestion(page, 1);
      await page.pick('Finance');
      await atQuestion(page, 2);
      const p = await page.plan();
      expect(p.name === 'Alex' && JSON.stringify(p.friends) === JSON.stringify(friends) && p.concentration === 'Finance', 'the name or friend was lost');
    });
  });
  await test('a saved plan that can\'t be read is never written over', () => visit(null, async (page) => {
    await page.goto(base + 'profile.html');
    await page.evaluate(() => localStorage.setItem('advisorProfile', '{"major":"Acc'));
    await page.goto(START);
    await page.waitForURL('**/index.html');
    await page.getByText('We couldn\'t read your saved plan').waitFor();
    expect(await page.evaluate(() => localStorage.getItem('advisorProfile')) === '{"major":"Acc', 'it was changed');
  }));

  await test('left halfway: My Path offers to keep going or skip, and the marker never reaches the plan or backup', () => visit(null, async (page) => {
    await checkPage(page, START);
    await page.pick('Finance');
    await atQuestion(page, 2);
    await checkPage(page, base + MY_PATH);
    expect(await page.locator('#halfway').isVisible() && !await page.locator('#app').isVisible(), 'the halfway card is missing');
    expect(/Question 2 of 5/.test(await page.textContent('#halfway')), await page.textContent('#halfway'));
    await page.getByRole('link', { name: 'Keep going' }).click();
    await atQuestion(page, 2);
    await page.pick('Stay at BYU–Hawaii');
    await atQuestion(page, 3);
    await page.pick('Not sure yet');
    await atQuestion(page, 4);
    await page.check1('REL 200');
    // A class ticked just before leaving is kept too
    await checkPage(page, START);
    expect(/Question 4 of 5/.test(await page.ask()) && await page.locator('.pick-row').filter({ hasText: 'REL 200' }).locator('input').isChecked(), 'it did not pick up at question 4');
    const raw = JSON.stringify(await page.plan());
    expect(!/FirstVisit|answered/.test(raw), 'the marker is in the plan');
    expect(await page.evaluate(() => Object.keys(AdvisorProfile.blank()).sort().join()) === Object.keys(JSON.parse(raw)).sort().join(), 'the plan has an unknown part');
    await checkPage(page, base + MY_PATH);
    await page.getByRole('button', { name: 'Skip to My Path' }).click();
    await page.locator('#deck .step').first().waitFor();
    expect(await page.marker() === null && (await page.plan()).classesTaken.length === 1, 'skipping should clear the marker and keep the answers');
    await page.goto(START);
    await page.waitForURL('**/index.html');
  }));
  await test('a restored plan, "See my path" and the sample student all end or hide a halfway visit', () => visit(null, async (page) => {
    await checkPage(page, START);
    await page.pick('Accounting');
    await atQuestion(page, 2);
    await checkPage(page, base + 'profile.html');
    const file = { kind: 'ai-advisor-plan', savedOn: '2026-12-01', profile: ALEX_STAYS };
    await Promise.all([page.waitForEvent('load'), page.setInputFiles('#backup-file', { name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })]);
    expect(await page.marker() === null, 'the restored plan looks unfinished');
    const half = () => page.evaluate(() => localStorage.setItem('advisorFirstVisit', '["major"]'));
    await half();
    await page.evaluate(() => localStorage.setItem('advisorSampleActive', '1'));
    await checkPage(page, base + MY_PATH);
    expect(await page.locator('#app').isVisible(), 'the sample student got the halfway card');
    await page.evaluate(() => localStorage.removeItem('advisorSampleActive'));
    await checkPage(page, base + 'profile.html');
    await page.locator('#see-path').click();
    await page.locator('#deck .step').first().waitFor();
    expect(await page.marker() === null, '"See my path" should end it');
  }));
  await test('"See my path" on the Goals Profile waits for a major, and says so', () => visit(null, async (page) => {
    await checkPage(page, base + 'profile.html');
    expect(await page.locator('.see-path a:visible').count() === 0 && await page.getByText('Choose your major to see your path.').count() === 2, 'it should say what is missing');
    await page.selectOption('#major', 'Accounting');
    expect(await page.locator('.see-path a:visible').count() === 2 && await page.locator('.see-path p:visible').count() === 0, 'both buttons should show');
  }));

  await test('phone Back goes to the question before, and changing answers never loses a class or a grade', () => visit(null, async (page) => {
    await checkPage(page, base + MY_PATH);
    await page.getByRole('link', { name: 'Find my next step' }).click();
    await atQuestion(page, 1);
    await page.pick('Accounting');
    await atQuestion(page, 2);
    await page.pick('Transfer to BYU Provo');
    await atQuestion(page, 3);
    await page.pick('Fall 2027');
    await atQuestion(page, 4);
    for (const c of ['ACCT 200', 'REL 200', 'CS 250'].slice(0, 2)) await page.check1(c);
    for (const n of [3, 2, 1]) { await page.goBack(); await atQuestion(page, n); }
    expect(await page.getByRole('button', { name: 'Accounting', exact: true }).getAttribute('aria-pressed') === 'true', 'the answer is not shown as chosen');
    await page.goForward();
    await atQuestion(page, 2);
    // Staying asks the date again; the classes stay
    await page.pick('Stay at BYU–Hawaii');
    await atQuestion(page, 3);
    expect((await page.plan()).transferTerm === '', 'the BYU start should be cleared');
    await page.pick('June 2030');
    await atQuestion(page, 4);
    // A grade and a class added on the Goals Profile in between
    await page.evaluate(() => { const p = AdvisorProfile.load(); p.classesTaken.find((c) => c.code === 'ACCT 200').grade = 'B+'; p.classesTaken.push({ id: 'mine', code: 'ART 105', name: 'Art', credits: 3, grade: 'A', semester: 'Fall 2025' }); AdvisorProfile.save(p); });
    await page.locator('.hd').first().click();
    await atQuestion(page, 1);
    await page.pick('Marketing');
    await atQuestion(page, 4);
    const row = (code) => page.locator('.pick-row').filter({ hasText: code });
    expect(await row('ACCT 200').locator('input').isDisabled() && await row('ART 105').locator('input').isDisabled(), 'a graded class can be unticked');
    expect(await row('REL 200').locator('input').isEnabled(), 'an ungraded class from here should stay changeable');
    await row('REL 200').click();
    await page.locator('#tray-go').click();
    await atQuestion(page, 5);
    await page.locator('#tray-go').click();
    await page.locator('#deck .step').first().waitFor();
    let p = await page.plan();
    expect(p.concentration === 'Marketing' && p.classesTaken.map((c) => c.code + c.grade).join() === 'ACCT 200B+,ART 105A' && p.graduation.month === '6', JSON.stringify(p.classesTaken));
    // Back from My Path, in the same tab, can still fix an answer
    await page.goBack();
    await atQuestion(page, 5);
    await page.check1('REL 200');
    await page.locator('#tray-go').click();
    await page.locator('#deck .step').first().waitFor();
    p = await page.plan();
    expect(p.classesTaken.length === 3 && p.classesTaken[2].grade === 'In progress' && await page.marker() === null, 'the change after Back was not saved');
  }));

  // The real clock here: Playwright's fake one hides how a page was opened.
  await test('after finishing, Back reopens the last question, and a new visit goes to My Path', async () => {
    const page = await newPage(browser, base, small, null, { motion: false });
    page.setDefaultTimeout(8000);
    try {
      await checkPage(page, START);
      const total = await page.evaluate(() => FirstVisit.questions().length);
      for (const label of ['Finance', 'Not sure yet', 'Not sure yet']) await page.getByRole('button', { name: label, exact: true }).click();
      for (let n = 4; n <= total; n++) { await atQuestion(page, n); await page.locator('#tray-go').click(); }
      await page.locator('#deck .step').first().waitFor();
      await page.goBack();
      await atQuestion(page, total);
      await page.goto(base + MY_PATH);
      await page.goto(START);
      await page.waitForURL('**/index.html');
      await page.locator('#deck .step').first().waitFor();
      expect(page.errors.length === 0, page.errors.join());
    } finally { await page.context().close(); }
  });

  await test('July and August: four questions from the start, and no "classes now"', () => visit(null, async (page) => {
    await checkPage(page, START);
    expect(await page.ask() === 'Question 1 of 4', await page.ask());
    for (const [n, label] of [[2, 'Finance'], [3, 'Not sure yet'], [4, 'Not sure yet']]) { await page.pick(label); await atQuestion(page, n); }
    expect(await page.textContent('#tray-go') === 'Show my path', 'question 4 should be the last');
    await page.locator('#tray-go').click();
    await page.locator('#deck .step').first().waitFor();
  }, { day: '2027-07-20T10:00:00' }));
  await test('graduation dates start with the next one that hasn\'t passed', async () => {
    for (const [day, first] of [['2026-12-15', 'December 2026'], ['2027-01-12', 'April 2027'], ['2027-05-04', 'June 2027']]) {
      await visit(null, async (page) => {
        await checkPage(page, START);
        await page.pick('Accounting');
        await atQuestion(page, 2);
        await page.pick('Stay at BYU–Hawaii');
        await atQuestion(page, 3);
        expect(await page.locator('.years .opt').first().getAttribute('aria-label') === first, `${day}: starts with ${await page.locator('.years .opt').first().getAttribute('aria-label')}`);
      }, { day: `${day}T10:00:00` });
    }
  });

  await test('on a phone, every answer and the Next button are in view, while the class list scrolls', async () => {
    for (const where of ['Stay at BYU–Hawaii', 'Transfer to BYU Provo']) {
      await visit(null, async (page) => {
        await checkPage(page, START);
        await useStandInFont(page);
        const last = () => page.evaluate(() => Math.round([...document.querySelectorAll('.opt')].pop().getBoundingClientRect().bottom));
        for (const [n, label] of [[2, 'Business Management, still choosing'], [3, where], [4, 'Not sure yet']]) {
          expect(await last() <= 660, `question ${n - 1}: the last answer ends at ${await last()}`);
          await page.pick(label);
          await atQuestion(page, n);
        }
        for (const y of [0, 300, 9999]) {
          await page.evaluate((to) => scrollTo(0, to), y);
          const go = await page.locator('#tray-go').boundingBox();
          expect(go.y > 500 && go.y + go.height <= 660, `scrolled to ${y}: Next is at ${go.y}`);
        }
        const hint = await page.evaluate(() => [...document.querySelectorAll('.ask-body > .hint')].pop().getBoundingClientRect().bottom - document.getElementById('tray').getBoundingClientRect().top);
        expect(hint <= 0, `the end of the list is ${hint}px under the Next button`);
      });
    }
  });
  await test('no question scrolls sideways from 320 to 1440 wide', async () => {
    for (const width of [320, 375, 430, 768, 960, 1440]) {
      await visit(null, async (page) => {
        await checkPage(page, START);
        for (const [n, label] of [[2, 'Business Management, still choosing'], [3, 'Stay at BYU–Hawaii'], [4, 'Not sure yet'], [5, null]]) {
          if (label) await page.pick(label); else await page.locator('#tray-go').click();
          await atQuestion(page, n);
          const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(wide <= 0, `${width} wide, question ${n}: ${wide}px too wide`);
        }
      }, { size: { width, height: 700 } });
    }
  });
  await test('works by keyboard alone, and the new question is read out', () => visit(null, async (page) => {
    await checkPage(page, START);
    const tabTo = async (name) => {
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press('Tab');
        if (await page.evaluate((x) => { const e = document.activeElement; return (e.closest('.pick-row') || e).textContent.trim().startsWith(x); }, name)) return;
      }
      throw new Error(`Tab never reached "${name}"`);
    };
    for (const [n, label] of [[2, 'Accounting'], [3, 'Not sure yet'], [4, 'Not sure yet']]) {
      await tabTo(label);
      await page.keyboard.press('Enter');
      await atQuestion(page, n);
      expect(await page.evaluate(() => document.activeElement.id) === 'question', 'focus should move to the new question');
    }
    await tabTo('ENGL 101');
    await page.keyboard.press('Space');
    expect(await page.textContent('#tray-credits') === '3 credits', await page.textContent('#tray-credits'));
    await tabTo('Next');
    await page.keyboard.press('Enter');
    await atQuestion(page, 5);
    await tabTo('Show my path');
    await page.keyboard.press('Enter');
    await page.locator('#deck .step').first().waitFor();
    expect((await page.plan()).classesTaken.map((c) => c.code).join() === 'ENGL 101', 'the class was not saved');
  }));
  await test('a quick double tap answers one question, not two', () => visit(null, async (page) => {
    await checkPage(page, START);
    const box = await page.getByRole('button', { name: 'Finance', exact: true }).boundingBox();
    await page.mouse.dblclick(box.x + 80, box.y + 20, { delay: 20 });
    await page.waitForTimeout(500);
    expect(/Question 2 /.test(await page.ask()) && !(await page.plan()).path, 'the second tap answered the next question');
  }, { motion: true }));
  await test('if the class data can\'t load, it says so, with a readable way to try again', async () => {
    const page = await newPage(browser, base, small, null, { motion: false });
    try {
      await page.route('**/byuh-requirements.json*', (r) => r.abort());
      await page.goto(START);
      const again = page.getByRole('button', { name: 'Try again' });
      await again.waitFor();
      const look = await again.evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
      expect(look[0] !== look[1], `"Try again" can't be read: ${look}`);
      await page.unroute('**/byuh-requirements.json*');
      await again.click();
      await atQuestion(page, 1);
    } finally { await page.context().close(); }
  });
  await test('if the browser blocks saving, it says so and stays on the question', () => visit(null, async (page) => {
    await checkPage(page, START);
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('blocked'); }; });
    await page.pick('Finance');
    expect(await page.getByText('Couldn\'t save that.').isVisible() && /Question 1 /.test(await page.ask()), 'it did not say the answer wasn\'t saved');
  }));

  await test('"No finished classes" is safe in older plans, backups and share links', () => visit({ ...ALEX_STAYS, classesTaken: [], noClassesAsOf: 'Fall 2026' }, async (page) => {
    await checkPage(page, base + MY_PATH);
    expect(!/Add the classes/.test(await page.textContent('#app')), 'it was asked again');
    const r = await page.evaluate((old) => ({ old: AdvisorProfile.upgrade(old).noClassesAsOf }), OLD_PROFILE);
    expect(r.old === '', 'an older plan should get a blank answer');
    await page.addScriptTag({ url: 'js/engines/backup-engine.js' });
    expect(await page.evaluate(() => PlanBackup.read(PlanBackup.write(AdvisorProfile.load())).profile.noClassesAsOf) === 'Fall 2026', 'the backup lost it');
    expect(await page.evaluate(() => PlanBackup.read(JSON.stringify({ kind: 'ai-advisor-plan', profile: { major: 'Accounting', noClassesAsOf: 5 } })).profile.noClassesAsOf) === '', 'a damaged answer was kept');
    await checkPage(page, base + 'friends.html');
    const link = await page.evaluate(() => atob(shareLink().split('plan=')[1].replace(/-/g, '+').replace(/_/g, '/')));
    expect(!/noClasses|Fall 2026/.test(link), 'it is in the share link');
  }));
}

async function testMyPath(browser, base) {
  // Open My Path on a pretend day, run the test, and make sure nothing went wrong on the way.
  async function on(day, profile, run, { size = 'phone', motion = false, noByuTotal = false, saved } = {}) {
    const page = await newPage(browser, base, size, profile, { motion });
    try {
      await page.clock.setFixedTime(new Date(`${day}T10:00:00`));
      if (saved !== undefined) await page.addInitScript((v) => { if (!sessionStorage.seeded) { localStorage.setItem('advisorProfile', v); sessionStorage.seeded = 1; } }, saved);
      if (noByuTotal) {
        await page.route('**/byu-marriott-prerequisites.json', (route) => route.fulfill({ json: {
          ...JSON.parse(fs.readFileSync(path.join(ROOT, DataFiles.byuMarriott), 'utf8')), graduation: undefined } }));
      }
      await checkPage(page, base + MY_PATH);
      await run(page);
      expect(page.errors.length === 0, `console errors:\n${page.errors.join('\n')}`);
    } finally { await page.context().close(); }
  }
  const saved = (page) => page.evaluate(() => AdvisorProfile.load());
  const titles = (page) => page.locator('#deck .step h3').allTextContents();
  const tap = (page, name) => page.locator('.step.open').getByRole('button', { name, exact: true }).click();

  await test('fits every screen from 320 to 1440 wide, for every kind of student', async () => {
    const students = [null, { version: 2, name: 'New' }, { ...ALEX, path: 'unsure' }, ALEX_MOVES, ALEX_STAYS];
    for (const width of [320, 375, 430, 768, 960, 1440]) {
      for (const student of students) await on('2027-04-06', student, async () => {}, { size: { width, height: 800 } });
    }
  });
  await test('on a phone, a normal week fits above the menu', async () => {
    for (const [day, who] of [['2027-04-06', ALEX_MOVES], ['2027-04-06', ALEX_STAYS], ['2027-05-04', ALEX_STAYS]]) {
      await on(day, who, async (page) => {
        await useStandInFont(page);
        // iPhone Safari's visible size, then a small iPhone SE.
        const under = (what) => page.evaluate((sel) => Math.round(Math.max(...[...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect().bottom))
          - document.querySelector('.dock nav').getBoundingClientRect().top), what);
        await page.setViewportSize({ width: 390, height: 660 });
        expect(await under('.tiles button') <= 0, `the two boxes are ${await under('.tiles button')}px under the menu`);
        await page.setViewportSize({ width: 375, height: 553 });
        expect(await under('.step.open .b, .step.open .gs button') <= 0, 'the open step\'s buttons are under the menu on a small phone');
      });
    }
  });
  await test('grades: one tap for each class, saved to the Goals Profile, and undo takes them back', () =>
    on('2027-05-04', ALEX_STAYS, async (page) => {
      expect((await page.locator('.gs button[data-grade]').evaluateAll((all) => all.map((b) => b.dataset.grade))).join() === 'A,A-,B+,B,B-,C+,C,C-,D+,D,D-,E,P', 'the grades are not the app\'s grades');
      for (const g of ['A', 'B', 'E']) await page.locator(`.gs button[data-grade=\"${g}\"]`).click();
      await page.reload();      // half-finished answers stay
      await page.getByText('4 of 5').waitFor();
      for (const g of ['P', 'C-']) await page.locator(`.gs button[data-grade=\"${g}\"]`).click();
      expect((await page.textContent('.tally')).trim() === '24 credits finished', `an E should earn nothing: ${await page.textContent('.tally')}`);
      expect((await saved(page)).classesTaken.filter((c) => c.grade === 'In progress').length === 5, 'grades were saved before the student said so');
      await tap(page, 'Save my grades');
      expect((await saved(page)).classesTaken.slice(5).map((c) => c.grade).join() === 'A,B,E,P,C-', 'the grades were not saved');
      expect((await page.textContent('#headline')) === 'Two things left', `wrong headline: ${await page.textContent('#headline')}`);
      await page.reload();
      await page.getByRole('button', { name: 'Undo: Add Winter grades' }).click();
      expect((await saved(page)).classesTaken.filter((c) => c.grade === 'In progress').length === 5, 'undo did not take the grades back');
    }));
  await test('grades show on the Goals Profile, and "I don\'t have them yet" waits a week', () =>
    on('2027-05-04', ALEX_STAYS, async (page) => {
      await tap(page, 'I don\'t have them yet');
      expect(!(await titles(page)).includes('Add Winter grades'), 'grades are still asked for');
      await page.locator('#away button').click();
      expect((await titles(page))[0] === 'Add Winter grades', 'undo did not bring the step back');
      for (let i = 0; i < 5; i++) await page.locator(`.gs button[data-grade=\"${'A-'}\"]`).click();
      await tap(page, 'Save my grades');
      await page.goto(base + 'profile.html');
      expect(!(await page.textContent('main')).includes('BUSM 186 · In progress') && (await saved(page)).classesTaken[5].grade === 'A-', 'the grade is not on the Goals Profile');
    }));
  await test('résumé: one line is a complete entry, a job needs where, and undo removes it', () =>
    on('2027-04-06', ALEX_STAYS, async (page) => {
      await tap(page, 'I\'ve checked these');
      expect((await saved(page)).radarDone['plan-S-2027'] === '2027-04-06', '"I\'ve checked these" was not saved');
      await page.fill('[name=what]', 'Math tutor');
      await tap(page, 'Add');
      expect((await page.textContent('.step.open .error')).includes('where'), 'a job without a place was accepted');
      await page.fill('[name=where]', 'Reading Center <b>');
      await tap(page, 'Add');
      await page.locator('.chips').getByText('Skill').click();
      await page.fill('[name=what]', 'Excel');
      await tap(page, 'Add');
      const { entries, checkIns } = (await saved(page)).resume;
      expect(entries.length === 2 && entries[0].section === 'experience' && entries[0].org === 'Reading Center <b>' && entries[1].section === 'skills', `wrong entries: ${JSON.stringify(entries)}`);
      expect(checkIns['W-2027'] === 'added', 'the check-in was not recorded');
      await tap(page, 'Done');
      await page.goto(base + 'resume.html');
      await page.getByText('Math tutor').first().waitFor();
      await page.goto(base + MY_PATH);
      await page.getByRole('button', { name: /^Undo: Add this semester/ }).click();
      const after = (await saved(page)).resume;
      expect(!after.entries.length && !after.checkIns['W-2027'], 'undo left something on the résumé');
      await tap(page, 'Nothing to add');
      expect((await saved(page)).resume.checkIns['W-2027'] === 'none', '"Nothing to add" was not saved');
    }));
  await test('"Not for me" brings in the next step, can be undone, and is never on grades or classes', () =>
    on('2027-05-04', ALEX_STAYS, async (page) => {
      expect(!(await page.locator('.step.open').getByText('Not for me').count()), '"Not for me" is offered on grades');
      await page.locator('.step .hd').nth(1).click();
      const before = await titles(page);
      await tap(page, 'Not for me');
      const after = await titles(page);
      expect(after.length === 3 && !after.includes(before[1]) && after[2] !== before[2], `the next step did not take its place: ${after}`);
      await page.locator('#away button').click();
      expect((await titles(page)).join() === before.join(), 'undo did not bring the step back');
    }));
  await test('quick repeated taps never skip or lose a step', async () => {
    await on('2027-05-04', ALEX_STAYS, async (page) => {
      await page.locator('.step .hd').nth(1).click();
      await page.evaluate(async () => {
        for (let i = 0; i < 40; i++) {
          const b = [...document.querySelectorAll('.step.open .in button')].find((x) => /^(Done|I've met them|I've checked these|It's set up)$/.test(x.textContent));
          if (b && i < 12) b.click();
          const hd = document.querySelectorAll('.step .hd')[i % 3];
          if (hd && hd.tagName === 'BUTTON' && i >= 12) hd.click();
          await new Promise((r) => setTimeout(r, 15));
        }
      });
      await page.waitForTimeout(900);
      const p = await saved(page);
      expect(Object.keys(p.radarDone).length === 1, `quick taps finished ${Object.keys(p.radarDone)}`);
      expect((await titles(page)).length === 3, 'a step went missing');
    }, { motion: true });
    await on('2027-05-04', ALEX_STAYS, async (page) => {
      await page.evaluate(async () => {
        for (let i = 0; i < 60; i++) { const b = document.querySelector('.gs button'); if (b) b.click(); await new Promise((r) => setTimeout(r, 20)); }
      });
      await page.waitForTimeout(800);
      expect((await page.locator('.step.open .codes li').allTextContents()).length === 5, 'a class was skipped');
      expect((await saved(page)).classesTaken.filter((c) => c.grade === 'In progress').length === 5, 'quick taps saved the grades');
    }, { motion: true });
  });
  await test('the warning: "I\'ve asked" is remembered and can be undone; staying students get their own', async () => {
    await on('2027-04-06', ALEX_MOVES, async (page) => {
      expect((await page.textContent('#warn')).includes('BYU hasn\'t checked 4 earlier classes'), 'the warning is missing');
      await page.click('#warn button');
      await page.locator('#sheet').getByRole('button', { name: 'I\'ve asked' }).click();
      expect(Object.keys((await saved(page)).byuAsked).length === 4, '"I\'ve asked" was not saved');
      expect(!(await page.textContent('#warn')).includes('hasn\'t checked'), 'the warning should go away');
      await page.click('#warn button');
      expect((await page.textContent('#sheet')).includes('Waiting to hear from BYU'), 'it should say BYU\'s answer is on the way');
      await page.locator('#sheet').getByRole('button', { name: 'I haven\'t asked yet' }).click();
      expect((await page.textContent('#warn')).includes('hasn\'t checked'), 'it could not be undone');
    });
    for (const who of [ALEX_STAYS, { ...ALEX, path: 'unsure' }]) {
      await on('2027-04-06', who, async (page) => {
        expect((await page.textContent('#warn')).trim() === 'Earn a C- to take BUSM 301', `wrong warning: ${await page.textContent('#warn')}`);
        const words = await page.evaluate(() => document.querySelector('#app').textContent);
        expect(!/Provo|Marriott appl|transfers/.test(words), 'a student who isn\'t transferring sees transfer words');
        expect(!(await page.isVisible('#nav-transfer')) && await page.isVisible('#nav-whatif'), 'the menu should show What If');
      });
    }
  });
  await test('the graduation estimate moves with the credits, not the plan, and is never made up', async () => {
    await on('2027-04-06', ALEX_MOVES, async (page) => {
      expect((await page.textContent('#when')) === 'April 2030', `expected April 2030, got ${await page.textContent('#when')}`);
      const before = JSON.stringify((await saved(page)).plannerSettings);
      await page.getByRole('button', { name: 'One credit fewer' }).click();
      expect((await page.textContent('#when')) === 'December 2030' && (await page.textContent('#sub')).includes('One semester later than your goal, if every credit transfers. Adds about $11,700.'), `13 credits: ${await page.textContent('#when')}, ${await page.textContent('#sub')}`);
      expect(JSON.stringify((await saved(page)).plannerSettings) === before, 'the slider changed the plan');
      expect((await page.locator('#rule i').count()) === 120, 'there should be one line for each credit');
    }, { size: 'laptop' });
    await on('2027-04-06', ALEX_MOVES, async (page) => {
      expect(!(await page.locator('#when').count()) && (await page.textContent('#tile-grad')).includes('your goal'), 'without an official total, a date was made up');
    }, { noByuTotal: true });
    await on('2027-04-06', { ...ALEX, path: 'stay', classesTaken: [], graduation: {} }, async (page) => {
      await page.click('#tile-grad');
      expect((await page.textContent('#sheet')).includes('Add your classes to see an estimate'), 'missing answers should be asked for');
    });
  });
  await test('without a goal date: the same estimate, what it assumes, and no comparison', async () => {
    const path = (who) => ({ ...who, graduation: { month: '', year: '' } });
    for (const [who, tile, says] of [
      [ALEX_STAYS, 'est. graduation', 'Add your graduation goal to compare.'],
      [{ ...ALEX_STAYS, path: 'unsure' }, 'est. if you stay', 'This assumes you stay at BYU–Hawaii. Add your graduation goal to compare.'],
      [ALEX_MOVES, 'est. graduation', 'This assumes every credit transfers. Add your graduation goal to compare.']]) {
      let when;
      await on('2027-04-06', who, async (page) => { when = await page.textContent('#when'); }, { size: 'laptop' });
      await on('2027-04-06', path(who), async (page) => {
        expect(await page.textContent('#when') === when, `${who.path}: ${await page.textContent('#when')}, expected ${when}`);
        expect((await page.textContent('#sub')).trim() === says, `${who.path}: ${await page.textContent('#sub')}`);
        expect(await page.getAttribute('#sub a', 'href') === 'profile.html', 'the goal link should open the Goals Profile');
        expect(!/\$|sooner|later|costs|null|NaN/.test(await page.textContent('#grad')), `${who.path}: ${await page.textContent('#grad')}`);
        await page.getByRole('button', { name: 'One credit fewer' }).click();
        expect(/20\d\d$/.test(await page.textContent('#when')), 'the slider stopped working');
      }, { size: 'laptop' });
      await on('2027-04-06', path(who), async (page) => {
        expect((await page.textContent('#tile-grad')) === `${when.replace('December', 'Dec.')}${tile}`, `${who.path}: ${await page.textContent('#tile-grad')}`);
        expect(await page.locator('#tile-grad .mini').isVisible(), 'the progress bar is missing');
      });
    }
    await on('2027-04-06', path(ALEX_MOVES), async (page) => {
      expect(!/undefined|20\d\d/.test(await page.textContent('#tile-grad')), `made something up: ${await page.textContent('#tile-grad')}`);
    }, { noByuTotal: true });
  });
  await test('in-between moments: new visitor, damaged plan, all done, already at BYU', async () => {
    await on('2027-04-06', null, async (page) => {
      expect(await page.isVisible('#welcome') && !(await page.isVisible('#app')), 'a new visitor should be welcomed');
      await page.click('#sample-load');
      await page.locator('.sample-banner').waitFor();
      await page.locator('#deck .step').first().waitFor();
    });
    await on('2027-04-06', null, async (page) => {
      expect(await page.isVisible('#problem') && !(await page.isVisible('#app')), 'a damaged plan should be explained');
      expect(await page.evaluate(() => localStorage.getItem('advisorProfile')) === '{"name":"Al', 'the damaged plan was overwritten');
    }, { saved: '{"name":"Al' });
    await on('2027-04-06', ALEX_STAYS, async (page) => {
      await tap(page, 'I\'ve checked these');
      await tap(page, 'Nothing to add');
      await tap(page, 'I\'ve met them');
      expect((await page.textContent('#headline')) === 'You\'re done this week' && (await page.locator('.step.done').count()) === 3, 'three finished steps should finish the week');
      await page.click('#one-more');
      expect((await page.textContent('#headline')) === 'One thing left' && (await page.locator('.step.open').count()) === 1, '"Show me one more" did nothing');
    });
    await on('2028-10-10', { ...ALEX_MOVES, classesTaken: ALEX.classesTaken.map((c) => ({ ...c, grade: 'A' })) }, async (page) => {
      expect(!/BYU–Hawaii (class|internship|Career)|Spring classes/.test((await titles(page)).join()), 'a BYU student got a BYU–Hawaii step');
    });
  });
  await test('My Path: "Pick a time" is only on steps that happen with people', async () => {
    const found = new Set();
    for (const [day, who] of [['2027-01-12', ALEX_MOVES], ['2027-01-12', { ...ALEX_STAYS, major: 'Accounting', concentration: '' }], ['2027-04-06', ALEX_STAYS],
      ['2027-05-04', ALEX_STAYS], ['2027-06-20', ALEX_MOVES], ['2027-01-12', { version: 2, major: 'Accounting' }]]) {
      await on(day, who, async (page) => {
        // Every step there is, not only this week's three
        const all = await page.evaluate(() => { const w = path.thisWeek(); return [...w.items, ...w.more].map((i) => ({ id: i.id || i.key, meet: i.meet, dated: i.dateLabel, action: i.action,
          button: stepBody(i).some((e) => [...e.querySelectorAll('button')].some((b) => b.textContent === 'Pick a time')) })); });
        all.forEach((i) => {
          expect(i.button === Boolean(i.meet), `${i.id}: the button doesn't match the step`);
          expect(!i.button || (i.action === 'link' && !i.dated && !/^setup/.test(i.id)), `${i.id} shouldn't offer a time`);
          if (i.button) found.add(i.id);
        });
      });
    }
    expect([...found].sort().join() === 'ohana,pas,peer-counselor,tip-informational,tip-professors', `offered on: ${[...found]}`);
    await on('2027-01-12', ALEX_MOVES, async (page) => {
      await tap(page, 'Pick a time');
      expect(await page.evaluate(() => document.activeElement.closest('.pt-days') !== null), 'focus did not move to the days');
      expect(/Check that they're open first/.test(await page.locator('.pt-note').textContent()), 'a campus office needs the opening-hours reminder');
      await tap(page, 'Pick a time');
      expect(await page.locator('.pt').count() === 0, 'a second tap should close it');
    });
    // The peer counselor step: what to do first, the rest one tap away, and every official word kept.
    for (const who of [ALEX_MOVES, ALEX_STAYS]) {
      await on('2027-01-12', who, async (page) => {
        await useStandInFont(page);
        const step = page.locator('.step.open');
        const [about, toDo, full] = await step.evaluate((li) => [li.querySelector('.about p').textContent, li.querySelector('.in > p').textContent,
          steps().items.find((i) => i.id === 'peer-counselor').text]);
        expect(toDo === 'Schedule with your assigned peer counselor from the Career Services homepage.', toDo);
        expect(`${about} ${toDo}` === full, `some official words are missing: ${about} ${toDo}`);
        const menu = await page.evaluate(() => document.querySelector('.dock').getBoundingClientRect().top);
        const boxes = await page.evaluate(() => document.querySelector('.tiles').getBoundingClientRect().bottom);
        expect(boxes < menu, `the two boxes end at ${boxes}, under the menu at ${menu}`);
        await tap(page, 'Pick a time');
        const file = await page.locator('.pt-go').boundingBox();
        expect(file.y > 0 && file.y + file.height < menu, `"Get the calendar file" ends at ${file.y + file.height}, the menu starts at ${menu}`);
      }, { size: { width: 390, height: 660 } });
    }
    // People who aren't a campus office may be free on a Saturday.
    await on('2027-01-12', ALEX_MOVES, async (page) => {
      const said = await page.evaluate(() => {
        const picker = planTime({ key: 'x', title: 'x' });
        const day = picker.querySelector('input');
        day.value = '2027-01-16';
        day.dispatchEvent(new Event('change'));
        return [picker.querySelector('.pt-said').textContent, picker.querySelector('.pt-note').textContent].join('|');
      });
      expect(said === '|This is a reminder for you. It doesn\'t book anything.', `a Saturday with a person: ${said}`);
    });
  });
  await test('Ask: the sentence about grades is always true, whatever is included', async () => {
    const graded = { ...ALEX_MOVES, classesTaken: ALEX.classesTaken.map((c) => (c.code === 'ACCT 200' ? { ...c, grade: 'C' } : c)) };   // its retake note names the grade
    const waiting = { ...ALEX_STAYS, classesTaken: ALEX.classesTaken.filter((c) => c.grade === 'In progress') };
    for (const who of [ALEX_MOVES, ALEX_STAYS, { ...ALEX, path: 'unsure' }, graded, waiting, null]) {
      await on('2027-04-06', who, async (page) => {
        await checkPage(page, base + 'ask.html');
        const wrong = await page.evaluate(() => {
          const boxes = [...document.querySelectorAll('#share input:not(:disabled)')];
          const bad = [];
          for (let n = 0; n < 2 ** boxes.length; n++) {
            boxes.forEach((b, i) => { b.checked = Boolean(n & (1 << i)); });
            boxes[0].dispatchEvent(new Event('change'));
            const said = document.getElementById('includes').textContent;
            const text = document.getElementById('preview').value;
            const grades = /grade [A-EP][+-]?, |, grade [A-EP][+-]?\)|your grade is /.test(text);
            const classes = /\n- (?:[A-Z]{2,} \d{3}[A-Z]? |(?:Fall|Winter|Spring) \d{4} \(\d+ credits\))/.test(text);
            const right = grades ? 'Includes your classes and grades.' : classes ? 'Includes your classes, but no grades.' : 'Doesn\'t include any classes or grades.';
            if (said !== right) bad.push(`${boxes.filter((b) => b.checked).map((b) => b.id)}: said "${said}", should be "${right}"`);
          }
          return bad;
        });
        expect(!wrong.length, wrong.slice(0, 4).join('\n'));
      });
    }
  });
  await test('Ask: question, copy, done. Nothing is copied without a question, and it still works when copying is blocked', async () => {
    for (const who of [ALEX_MOVES, ALEX_STAYS, null]) {
      await on('2027-04-06', who, async (page) => {
        await checkPage(page, base + 'ask.html');
        await useStandInFont(page);
        const menu = await page.evaluate(() => document.querySelector('.dock nav').getBoundingClientRect().top);
        const button = await page.locator('#copy').boundingBox();
        expect(button.y + button.height < menu, `"Copy for AI" ends at ${button.y + button.height}, the menu starts at ${menu}`);
      }, { size: { width: 390, height: 660 } });
    }
    await on('2027-04-06', ALEX_MOVES, async (page) => {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await checkPage(page, base + 'ask.html');
      const read = () => page.evaluate(() => navigator.clipboard.readText());
      await page.evaluate(() => navigator.clipboard.writeText('before'));
      await page.click('#copy');
      expect(await page.textContent('#copy-status') === 'Type a question or tap an example first.', await page.textContent('#copy-status'));
      expect(await read() === 'before', 'it copied without a question');
      await page.locator('#examples button').first().click();
      await page.click('#copy');
      await page.waitForFunction(() => /^Copied/.test(document.getElementById('copy-status').textContent));
      const text = await read();
      for (const part of ['RULES FOR YOUR ANSWER', 'Never guess whether a class transfers', 'MY QUESTION\nWhich of my classes will count', 'ABOUT ME', 'CLASSES I\'VE TAKEN', 'SEMESTER PLAN', 'TRANSFER CHECK', 'CAREER TIMELINE', 'OFFICIAL SOURCES']) {
        expect(text.includes(part), `the copied text has no "${part}"`);
      }
      expect(text === await page.inputValue('#preview'), 'the preview is not what was copied');
      expect(!/Alex|Kahananui/.test(text), 'the name was copied');
      // The choices are one tap away, by keyboard too
      await page.focus('#change-share');
      await page.keyboard.press('Enter');
      expect(await page.evaluate(() => document.getElementById('share-fold').open && document.activeElement.id === 'share-profile'), 'the choices did not open');
      // All three warnings stay on the page without a tap
      for (const words of ['AI chats can be wrong', 'Confirm anything important', 'run by another company']) expect(await page.getByText(words).isVisible(), `"${words}" is hidden`);
      // Copying blocked: the text opens, selected, so it can be copied by hand
      await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); document.execCommand = () => false; });
      await page.click('#copy');
      await page.waitForFunction(() => /^Couldn't copy/.test(document.getElementById('copy-status').textContent));
      expect(await page.isVisible('#preview'), 'the text to copy by hand is hidden');
      expect(await page.evaluate(() => { const t = document.getElementById('preview'); return document.activeElement === t && t.selectionStart === 0 && t.selectionEnd === t.value.length; }), 'the text is not selected');
    });
  });
  await test('Ask: after copying, the AI chats show above the menu, and a laptop doesn\'t move', async () => {
    for (const [size, motion, who] of [[{ width: 390, height: 660 }, false, ALEX_MOVES], [{ width: 390, height: 660 }, true, ALEX_MOVES], [{ width: 390, height: 660 }, false, null], [{ width: 1280, height: 860 }, false, ALEX_MOVES]]) {
      await on('2027-04-06', who, async (page) => {
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await checkPage(page, base + 'ask.html');
        await page.locator('#examples button').first().click();
        const before = await page.evaluate(() => scrollY);
        await page.click('#copy');
        await page.waitForFunction(() => /^Copied/.test(document.getElementById('copy-status').textContent));
        await page.waitForTimeout(motion ? 900 : 100);
        const at = await page.evaluate(() => { const box = (sel) => document.querySelector(sel).getBoundingClientRect();
          return { moved: scrollY, said: box('#copy-status').top, chats: box('.ai-links').bottom, menu: box('.dock').top, focus: document.activeElement.id }; });
        expect(at.focus === 'copy', `focus moved to ${at.focus}`);
        if (size.width > 900) expect(at.moved === before, `a laptop scrolled by ${at.moved - before}`);
        else expect(at.said >= 0 && at.chats <= at.menu, `"Copied" is at ${at.said}, the chats end at ${at.chats}, the menu starts at ${at.menu}`);
      }, { size, motion });
    }
  });
  await test('Ask copies the question with the plan, without the student\'s name', () =>
    on('2027-04-06', ALEX_STAYS, async (page) => {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.click('#ask-open');
      await page.locator('#questions button').first().click();
      await page.getByRole('button', { name: 'Copy question and plan' }).click();
      await page.locator('#chats').waitFor();
      const text = await page.evaluate(() => navigator.clipboard.readText());
      expect(text.includes('BUSM 186') && !text.includes('Alex') && !text.includes('Kahananui'), 'the copied text is wrong');
    }));
}

/* ---------- the tests ---------- */
async function main() {
  console.log('Import reader (tests/check-import.js)');
  const reader = spawnSync(process.execPath, [path.join(__dirname, 'check-import.js')], { encoding: 'utf8' });
  await test('import reader reads every sample correctly', () =>
    expect(reader.status === 0, (reader.stdout + reader.stderr).trim()));

  console.log('\nPhone app (manifest.webmanifest)');
  await test('the app can be installed from every page, and its icons exist', () => {
    const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
    expect(app.name && app.short_name && app.display === 'standalone', 'the name or display setting is missing');
    expect(fs.existsSync(path.join(ROOT, app.start_url)), `start page not found: ${app.start_url}`);
    const pngSize = (file) => {
      const b = fs.readFileSync(path.join(ROOT, file));
      return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
    };
    app.icons.forEach((i) => expect(pngSize(i.src) === i.sizes, `${i.src} is ${pngSize(i.src)}, not ${i.sizes}`));
    expect(pngSize('assets/app-icon-180.png') === '180x180', 'the iPhone icon is the wrong size');
    PAGES.forEach((p) => {
      const html = fs.readFileSync(path.join(ROOT, p), 'utf8');
      ['rel="manifest" href="manifest.webmanifest"', 'rel="apple-touch-icon" href="assets/app-icon-180.png"']
        .forEach((link) => expect(html.includes(link), `${p} is missing ${link}`));
    });
  });

  console.log('\nMy Path (tests/check-path.js)');
  const myPath = spawnSync(process.execPath, [path.join(__dirname, 'check-path.js')], { encoding: 'utf8' });
  await test('My Path gives the right place and weekly list', () =>
    expect(myPath.status === 0, (myPath.stdout + myPath.stderr).trim()));

  console.log('\nFile versions (tests/set-version.js)');
  await test('every page asks for the newest stylesheet and scripts', async () => {
    const old = require('./set-version.js').outOfDate();
    expect(!old.length, `run "node tests/set-version.js": ${old.join(', ')} would load older files`);
  });

  console.log('\nData files (js/shared/data-paths.js)');
  // The app's own lists have no official source; they must say so instead.
  const OWN_LISTS = ['job-skills.json'];
  const listed = new Set();
  for (const [key, rel] of Object.entries(DataFiles)) {
    if (['year', 'schools', 'advising'].includes(key)) continue;   // not files
    listed.add(path.normalize(rel));
    await test(`data · ${rel}`, () => {
      const full = path.join(ROOT, rel);
      expect(fs.existsSync(full), 'file is missing');
      let data;
      try { data = JSON.parse(fs.readFileSync(full, 'utf8')); } catch (err) { throw new Error(`not valid JSON: ${err.message}`); }
      const about = data._about || {};
      expect(/^\d{4}-\d{2}/.test(about.retrieved || about.updated || ''), 'no retrieved (or updated) date in _about');
      if (OWN_LISTS.includes(path.basename(rel))) {
        expect(/not an official/i.test(about.description || ''), 'app\'s own list must say it is not an official list');
      } else {
        const sources = about.sources || about.source || data.sources;
        expect(sources && Object.keys(sources).length > 0, 'no source listed');
      }
    });
  }
  await test('every data file is listed in data-paths.js', () => {
    const all = [];
    (function walk(dir) {
      for (const f of fs.readdirSync(path.join(ROOT, dir))) {
        const rel = path.join(dir, f);
        if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
        else if (f.endsWith('.json')) all.push(path.normalize(rel));
      }
    })('data');
    const extra = all.filter((f) => !listed.has(f));
    expect(extra.length === 0, `not in data-paths.js: ${extra.join(', ')}`);
  });

  const { chromium } = loadPlaywright();
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await launch(chromium);

  try {
    console.log('\nEvery page loads with no console errors and no sideways scrolling');
    const sample = { ...OLD_PROFILE, version: 2, major: 'Accounting', concentration: '', transferTerm: 'F-2027' };
    for (const size of Object.keys(SIZES)) {
      for (const [label, profile] of [['no profile', null], ['saved profile', sample]]) {
        for (const file of PAGES) {
          await test(`${file} · ${size} · ${label}`, async () => {
            const page = await newPage(browser, base, size, profile);
            try { await checkPage(page, base + file); } finally { await page.context().close(); }
          });
        }
      }
    }

    console.log('\nAn older saved profile still works');
    await test('version 1 profile loads on the Goals Profile', async () => {
      const page = await newPage(browser, base, 'laptop', OLD_PROFILE);
      try {
        await checkPage(page, base + 'profile.html');
        expect(await page.inputValue('#name') === 'Old Test Student', 'name was not filled in');
        expect(await page.inputValue('#major') === 'Business Management', 'old "Finance" major was not moved to Business Management');
        expect(await page.inputValue('#concentration') === 'Finance', 'Finance concentration was not set');
        expect(await page.locator('#class-list li').count() === 2, 'the two saved classes are not listed');
        expect((await page.textContent('#summary-credits')).trim() === '6', 'credits completed should be 6');
      } finally { await page.context().close(); }
    });
    for (const file of PAGES) {
      await test(`version 1 profile · ${file}`, async () => {
        const page = await newPage(browser, base, 'phone', OLD_PROFILE);
        try { await checkPage(page, base + file); } finally { await page.context().close(); }
      });
    }

    console.log('\nTransfer or stay, and the welcome card');
    await test('staying clears the transfer plan everywhere, and switching back restores it', async () => {
      const page = await newPage(browser, base, 'phone', sample);
      try {
        await checkPage(page, base + 'profile.html');
        const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')));
        expect(await page.isChecked('#path-transfer'), 'transfer should be chosen for a transferring student');
        await page.check('#path-stay');
        let p = await stored();
        expect(p.transferSchool === '' && p.transferTerm === '', 'staying did not clear the transfer school and semester');
        expect(!(await page.isVisible('#transferTerm')), 'first semester at BYU still shows');
        await page.check('#path-transfer');
        p = await stored();
        expect(p.transferSchool === 'BYU Provo' && p.transferTerm === 'F-2027', 'switching back did not restore the transfer plan');

        await page.check('#path-stay');
        await page.reload();
        expect(await page.isChecked('#path-stay'), 'staying was not remembered after reloading');
        await checkPage(page, base + 'planner.html');
        expect((await page.textContent('#summary-remaining-label')).trim() === 'Classes left', 'planner still plans for a transfer');
        await checkPage(page, base + 'career.html');
        expect(!(await page.textContent('#alerts')).includes('first semester at BYU'), 'career page still asks for a semester at BYU');
        expect(!(await page.textContent('#timeline')).includes('BYU Marriott application'), 'career page still shows a BYU deadline');
        await checkPage(page, base + 'ask.html');
        expect((await page.inputValue('#preview')).includes('stay at BYU–Hawaii'), 'the AI text does not say the student is staying');
        expect(!(await page.inputValue('#preview')).includes('BYU program I'), 'the AI text still names a BYU program');
      } finally { await page.context().close(); }
    });
    await test('new students have nothing chosen, and "not sure yet" sees no transfer dates', async () => {
      const page = await newPage(browser, base, 'phone', null);
      try {
        await checkPage(page, base + 'profile.html');
        expect(await page.locator('input[name="path"]:checked').count() === 0, 'an answer is chosen for new students');
        expect(!(await page.isVisible('#transferTerm')), 'first semester at BYU shows before the student chooses to transfer');
        await page.selectOption('#major', 'Accounting');
        await page.check('#path-unsure');
        await page.reload();
        expect(await page.isChecked('#path-unsure'), '"Not sure yet" was not remembered');
        await checkPage(page, base + 'career.html');
        expect(!(await page.textContent('#timeline')).includes('BYU Marriott application'), 'career page shows a BYU deadline');
        expect(!(await page.textContent('#alerts')).includes('BYU'), 'career page asks for a semester at BYU');
        await checkPage(page, base + 'ask.html');
        expect((await page.inputValue('#preview')).includes('haven\'t decided yet'), 'the AI text does not say the student is undecided');
        await checkPage(page, base + 'transfer.html');
        expect(await page.isVisible('#transfer'), 'Transfer Check should still open');
        await checkPage(page, base + 'whatif.html');
        await page.selectOption('#wi-transfer', { index: 1 });
        await page.click('#use-plan');
        const p = await page.evaluate(() => AdvisorProfile.load());
        expect(p.path === 'transfer' && p.transferSchool === 'BYU Provo' && p.transferTerm, 'using a What If plan with a BYU semester should mean transferring');
      } finally { await page.context().close(); }
    });
    await test('a plan that never answered is asked once, and keeps everything', async () => {
      const page = await newPage(browser, base, 'phone', { ...sample, transferTerm: '' });
      try {
        await checkPage(page, base + 'profile.html');
        expect(await page.locator('input[name="path"]:checked').count() === 0, 'an answer was guessed');
        await page.check('#path-transfer');
        const p = await page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')));
        expect(p.path === 'transfer' && p.classesTaken.length === sample.classesTaken.length, 'the answer or the classes were lost');
      } finally { await page.context().close(); }
    });
    await test('a saved profile with another transfer school is not changed', async () => {
      const page = await newPage(browser, base, 'phone', { ...sample, transferSchool: 'Another school' });
      try {
        await checkPage(page, base + 'profile.html');
        await page.fill('#name', 'New Name');
        const p = await page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')));
        expect(p.name === 'New Name' && p.transferSchool === 'Another school', 'the saved transfer school was changed');
      } finally { await page.context().close(); }
    });
    await test('the Goals Profile starts with the form, and shows credits once something is filled in', async () => {
      const page = await newPage(browser, base, 'phone', null);
      try {
        await checkPage(page, base + 'profile.html');
        expect(await page.evaluate(() => document.querySelector('main').innerText.trim().startsWith('About you')), 'something comes before the form');
        expect(!(await page.isVisible('#summary')), 'first-time visitors still see a zero');
        await page.fill('#name', 'Test Student');
        await page.reload();
        expect(await page.isVisible('#summary'), 'the summary number is missing');
      } finally { await page.context().close(); }
    });
    await test('the sample student opens at the top, with focus on the heading', async () => {
      const page = await newPage(browser, base, { width: 390, height: 660 }, null);
      try {
        await checkPage(page, base + MY_PATH);
        const gap = await page.evaluate(() => document.querySelector('.dock .ask').getBoundingClientRect().top - document.querySelector('#sample-load').getBoundingClientRect().bottom);
        expect(gap >= 4, `the sample link is ${gap}px above the menu`);
        // Start partway down, which is where the browser would like to go back to.
        await page.evaluate(() => scrollTo(0, 200));
        await page.waitForTimeout(300);
        await page.evaluate(() => document.querySelector('#sample-load').click());
        await page.locator('#deck .step').first().waitFor();
        await page.waitForTimeout(900);
        const at = await page.evaluate(() => [scrollY, document.activeElement.id, document.querySelector('#headline').getBoundingClientRect().top]);
        expect(at[0] === 0 && at[1] === 'headline' && at[2] >= 0, `scrolled to ${at[0]}, focus on ${at[1]}`);
      } finally { await page.context().close(); }
    });

    console.log('\nEvery page leads back to My Path');
    await test('the link at the end goes to My Path, or to choosing a major first', async () => {
      for (const [profile, text, href] of [[sample, 'Back to My Path', MY_PATH], [null, 'Choose your major first', 'profile.html']]) {
        const page = await newPage(browser, base, 'phone', profile);
        try {
          for (const file of PAGES) {
            await checkPage(page, base + file);
            const asks = !profile && (file === 'profile.html' || await page.isVisible('#setup-needed'));   // already asks for a major
            expect(await page.isVisible('#next-page') === !asks, `${file}: the link is ${asks ? 'repeated' : 'missing'}`);
            if (!asks) expect((await page.textContent('#next-page')).trim() === text && await page.getAttribute('#next-page', 'href') === href, `${file} leads to ${await page.getAttribute('#next-page', 'href')}`);
          }
        } finally { await page.context().close(); }
      }
    });
    await test('one menu on every page: it marks the page you are on, and More lists every page', async () => {
      for (const [path, shown, hidden] of [['transfer', '#nav-transfer', '#nav-whatif'], ['stay', '#nav-whatif', '#nav-transfer']]) {
        const page = await newPage(browser, base, 'phone', { ...sample, path });
        try {
          for (const file of [MY_PATH, ...PAGES]) {
            await checkPage(page, base + file);
            const marked = await page.evaluate(() => [...document.querySelectorAll('.dock [aria-current]')].filter((e) => e.offsetParent).map((e) => e.getAttribute('href') || 'more'));
            expect(marked.length === 1 && (marked[0] === file || marked[0] === 'more'), `${file} marks ${marked.join(', ') || 'nothing'}`);
            if (file !== 'transfer.html' && file !== 'whatif.html') expect(await page.isVisible(shown) && !(await page.isVisible(hidden)), `${file}: wrong menu for ${path}`);
            await page.click('.dock [data-dialog="more"]');
            const links = await page.$$eval('#more a', (a) => a.map((x) => x.getAttribute('href')));
            expect(PAGES.every((f) => f === 'import.html' || links.includes(f)), `${file}: More is missing a page`);
            await page.keyboard.press('Escape');
            expect(!(await page.isVisible('#more')), `${file}: More did not close`);
          }
        } finally { await page.context().close(); }
      }
    });

    console.log('\nEach page shows the useful part first');
    await test('every page fits from 320 to 1440 wide', async () => {
      for (const width of [320, 768, 960, 1440]) {
        const page = await newPage(browser, base, { width, height: 800 }, ALEX_MOVES);
        try { for (const file of PAGES) await checkPage(page, base + file); } finally { await page.context().close(); }
      }
    });
    await test('planner, career and transfer: one thing open, and nothing important is dropped', async () => {
      const page = await newPage(browser, base, 'phone', ALEX_MOVES);
      try {
        await page.clock.setFixedTime(new Date('2027-04-06T10:00:00'));
        await checkPage(page, base + 'planner.html');
        expect(await page.locator('#plan > details[open]').count() === 1, 'only the first semester should be open');
        expect(await page.evaluate(() => document.querySelector('#plan').children[1].textContent.startsWith('Not in this plan yet: your two minors or certificates, and electives')), 'what the plan leaves out is not right under the first semester');
        await checkPage(page, base + 'career.html');
        const steps = page.locator('#timeline > details').first().locator('.step-item > details');
        expect(await steps.evaluateAll((d) => d.filter((x) => x.open && x.offsetParent).length) === 1, 'one step should be open under the first date');
        await steps.nth(1).locator('summary').click();
        expect(await steps.nth(1).evaluate((d) => d.open) && !(await steps.nth(0).evaluate((d) => d.open)), 'opening a step should close the other');
        const text = await page.textContent('#timeline');
        expect(text.includes('Apply before reaching 90 credit hours'), 'the 90-credit warning is gone');
        expect(!/Not set yet/.test(await page.textContent('main')), '"Not set yet" is still on the page');
        await checkPage(page, base + 'transfer.html');
        expect(await page.locator('.next-steps details[open]').count() === 0, 'the explanations should start folded');
        expect(await page.locator('.next-steps').getByText('Request a BYU evaluation').isVisible(), 'the evaluation button is hidden');
        const [steps1, counts] = await page.evaluate(() => ['#next-steps', '#summary'].map((q) => document.querySelector(q).getBoundingClientRect().top));
        expect(steps1 < counts, 'the next steps should come before the counts');
        expect((await page.textContent('.key')).includes('BYU Marriott only accepts this prerequisite from BYU itself'), 'the label meanings are gone');
      } finally { await page.context().close(); }
    });
    await test('career: warnings come before the timeline, and the plain note after it', async () => {
      const done = Array.from({ length: 25 }, (_, i) => ({ id: `c${i}`, code: `TEST ${100 + i}`, name: 'Test class', credits: 3, grade: 'A', semester: 'Fall 2026' }));
      const cases = [
        [{ ...ALEX_MOVES, classesTaken: done }, 'before reaching 90 credit hours', true],
        [{ ...ALEX_MOVES, transferTerm: 'W-2028' }, 'finishing the BYU-only prerequisites that same semester', true],
        [{ ...ALEX_MOVES, transferTerm: '' }, 'Choose your first semester at BYU', true],
        [ALEX_MOVES, 'won\'t reach 60 credits', false]
      ];
      for (const size of ['phone', 'laptop']) for (const [student, text, above] of cases) {
        const page = await newPage(browser, base, size, student);
        try {
          await page.clock.setFixedTime(new Date('2027-04-06T10:00:00'));
          await checkPage(page, base + 'career.html');
          const note = page.locator('#career .notice', { hasText: text });
          expect(await note.isVisible(), `"${text}" is missing`);
          expect((await note.boundingBox()).y < (await page.locator('#timeline').boundingBox()).y === above, `"${text}" should be ${above ? 'above' : 'under'} the timeline (${size})`);
        } finally { await page.context().close(); }
      }
    });
    await test('What If shows only what a change affects', async () => {
      const page = await newPage(browser, base, 'phone', sample);
      try {
        await checkPage(page, base + 'whatif.html');
        expect(!(await page.isVisible('#results')), 'results show before anything is tried');
        await page.selectOption('#wi-major', 'Business Management');
        await page.selectOption('#wi-concentration', 'Finance');
        expect(await page.isVisible('#results'), 'trying a change shows nothing');
        const rows = await page.$$eval('#compare-rows tr', (all) => all.map((r) => [...r.children].map((c) => c.textContent)));
        expect(rows.length && rows.every((r) => r.length === 1 || r[1] !== r[2] || r[2].includes('⚠')), `an unchanged row shows: ${JSON.stringify(rows)}`);
        await page.click('#use-plan');
        expect(await page.isVisible('#use-status'), 'saving is not confirmed');
      } finally { await page.context().close(); }
    });
    await test('Résumé check-in: a button opens its short form, and one line is saved', async () => {
      const page = await newPage(browser, base, 'phone', sample);
      try {
        await checkPage(page, base + 'resume.html');
        const card = page.locator('#checkin-body');
        expect(await card.locator('.kinds .btn').allTextContents().then((t) => t.join()) === 'Job,Club,Service,Skill', 'the four buttons are missing');
        expect(!(await card.locator('input').count()), 'a form is open before a button is tapped');
        await card.getByRole('button', { name: 'Job' }).click();
        await card.locator('input').first().fill('Math tutor');
        await card.getByRole('button', { name: 'Add', exact: true }).click();
        expect((await card.locator('.error').textContent()).includes('where'), 'a job without a place was accepted');
        await card.locator('input').nth(1).fill('Reading Center');
        await card.getByRole('button', { name: 'Add', exact: true }).click();
        const r = await page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')).resume);
        expect(r.entries.length === 1 && r.entries[0].org === 'Reading Center' && r.entries[0].section === 'experience' && Object.values(r.checkIns)[0] === 'added', `wrong entry: ${JSON.stringify(r)}`);
        expect((await page.textContent('#resume-preview')).includes('Math tutor'), 'it is not on the résumé');
      } finally { await page.context().close(); }
    });
    await test('a selected button keeps its dark fill under the mouse, and the menu is solid', async () => {
      const page = await newPage(browser, base, 'laptop', { ...sample, careerGoal: '' });
      const fill = (l) => l.evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.color]; });
      try {
        for (const [file, group] of [['resume.html', '.kinds .btn'], ['profile.html', '#goal-picks .btn']]) {
          await checkPage(page, base + file);
          await page.locator(group).first().click();
          const pressed = page.locator(`${group}[aria-pressed="true"]`);
          await pressed.hover();
          await page.waitForTimeout(300);
          const under = await fill(pressed);
          await page.mouse.move(2, 790);
          await page.waitForTimeout(300);
          expect(JSON.stringify(under) === JSON.stringify(await fill(pressed)) && !/rgba/.test(under[0]), `${file}: under the mouse it turns ${under.join(' with text ')}`);
        }
        expect(!/rgba|\//.test((await fill(page.locator('.dock nav')))[0]), 'page text can show through the menu');
      } finally { await page.context().close(); }
    });
    await test('Résumé: the long form is folded, and Edit opens it filled in', async () => {
      const page = await newPage(browser, base, 'phone', { ...sample, resume: { entries: [{ id: 'e1', section: 'experience', title: 'Math tutor', org: 'Reading Center', location: 'Laie, HI', start: '2026-09', end: '', bullets: ['Helped 12 students'] }], checkIns: {} } });
      try {
        await checkPage(page, base + 'resume.html');
        expect(!(await page.isVisible('#eTitle')), 'the long form should start folded');
        await page.click('[data-edit="e1"]');
        expect(await page.isVisible('#eTitle') && await page.inputValue('#eOrg') === 'Reading Center' && await page.inputValue('#eStart') === '2026-09' && await page.inputValue('#eBullets') === 'Helped 12 students', 'Edit did not open the form filled in');
        await page.fill('#eTitle', 'Lead tutor');
        await page.click('#entry-submit');
        expect(!(await page.isVisible('#eTitle')) && (await page.textContent('#entry-list')).includes('Lead tutor'), 'the change was not saved, or the form stayed open');
        expect(await page.evaluate(() => document.activeElement.dataset.edit) === 'e1', 'focus was lost after saving');
        await page.getByText('Add with dates and details').click();
        await page.click('#entry-submit');
        expect((await page.textContent('#entry-error')).length > 0 && await page.isVisible('#eTitle'), 'an empty item was accepted');
        await page.fill('#eTitle', 'Cashier');
        await page.fill('#eOrg', 'Campus Store');
        await page.click('#entry-submit');
        expect(await page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')).resume.entries.length) === 2, 'adding with details did not work');
      } finally { await page.context().close(); }
    });
    await test('laptops: one centered column when the right side has only notes', async () => {
      const page = await newPage(browser, base, 'laptop', { ...ALEX_MOVES, jobPosting: '' });
      const width = (id) => page.evaluate((q) => { const c = document.querySelectorAll(`${q} > .col`); return [c[0].offsetWidth, c[1].offsetTop > c[0].offsetTop]; }, id);
      try {
        for (const id of ['career', 'radar', 'gap']) {
          await checkPage(page, `${base}${id}.html`);
          const [w, under] = await width('#' + id);
          expect(w === 720 && under, `${id}.html is ${w} wide${under ? '' : ', with notes beside it'}`);
        }
        await page.fill('#posting', 'Finance intern. Requirements: strong Excel skills, accounting coursework and clear written communication. Teamwork is a plus.');
        await page.click('#compare');
        expect(!(await width('#gap'))[1] && await page.isVisible('#results'), 'results should use two columns');
        await page.click('#clear');
        expect((await width('#gap'))[1], 'clearing should go back to one column');
      } finally { await page.context().close(); }
    });
    await test('the résumé prints on one page, with nothing else', async () => {
      const page = await newPage(browser, base, 'laptop', { ...sample, resume: { entries: [{ id: 'p1', section: 'experience', title: 'Math tutor', org: 'Reading Center', location: '', start: '2026-09', end: '', bullets: ['Helped 12 students a week'] }], checkIns: {} } });
      try {
        await checkPage(page, base + 'resume.html');
        const pdf = (await page.pdf({ format: 'Letter' })).toString('latin1');
        expect((pdf.match(/\/Type\s*\/Page\b/g) || []).length === 1, 'it prints more than one page');
        await page.emulateMedia({ media: 'print' });
        expect(await page.getByText('Math tutor').last().isVisible(), 'the résumé is missing from the print');
        expect(!(await page.isVisible('h1')) && !(await page.isVisible('.dock')), 'other parts of the page print too');
      } finally { await page.context().close(); }
    });
    await test('Goals Profile: a career goal is one tap, and the saved school stays', async () => {
      const page = await newPage(browser, base, 'phone', { ...sample, careerGoal: '', currentSchool: 'BYU–Hawaii' });
      try {
        await checkPage(page, base + 'profile.html');
        const idea = page.locator('#goal-picks button').first();
        await idea.click();
        const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')));
        expect((await stored()).careerGoal === await idea.textContent() && (await stored()).currentSchool === 'BYU–Hawaii', 'the goal was not saved, or the school was lost');
        await page.fill('#careerGoal', 'Beekeeper');
        expect((await stored()).careerGoal === 'Beekeeper', 'a typed goal was not saved');
      } finally { await page.context().close(); }
    });

    await test('choosing a major for the first time shows what to do next, once', async () => {
      const page = await newPage(browser, base, 'phone', null);
      try {
        await checkPage(page, base + 'profile.html');
        expect(!(await page.isVisible('#goals-saved')) && !(await page.isVisible('#next-page')), 'next step shows before there is a major');
        await page.selectOption('#major', 'Business Management');
        expect(!(await page.isVisible('#goals-saved')), 'message shows before a concentration is chosen');
        await page.selectOption('#concentration', 'Finance');
        expect(await page.isVisible('#goals-saved'), 'the saved message did not show');
        expect(await page.getAttribute('#next-page', 'href') === MY_PATH, 'the link at the end should lead to My Path');
        await page.reload();
        expect(!(await page.isVisible('#goals-saved')), 'the saved message came back after reloading');
      } finally { await page.context().close(); }
    });

    await test('Transfer Check: choices a student doesn\'t need carry no warning, and staying students can skip it', async () => {
      // The example class comes from BYU's real records, so it stays right when they change.
      const eq = JSON.parse(fs.readFileSync(path.join(ROOT, DataFiles.byuTransfer), 'utf8')).classes;
      const program = JSON.parse(fs.readFileSync(path.join(ROOT, DataFiles.byuMarriott), 'utf8')).programs.Finance;
      const match = eq.find((r) => r.accepted && program.chooseCredits.from.includes(r.byuEquivalent) && r.credits >= 3 && r.validFrom <= '20265' && r.validThrough >= '20265');
      expect(match, 'no BYU–Hawaii class covers a choice any more, so this test needs a new example');
      const who = (classesTaken) => ({ ...sample, major: 'Business Management', concentration: 'Finance', path: 'transfer', classesTaken,
        plannerSettings: { creditsPerSemester: 15, terms: { F: false, W: false, S: false } } });
      const open = async (profile) => { const page = await newPage(browser, base, 'phone', profile); await checkPage(page, base + 'transfer.html'); return page; };
      const done = await open(who([{ id: 'x', code: match.code, name: match.title, credits: 3, grade: 'A', semester: 'Fall 2026' }]));
      try {
        const others = program.chooseCredits.from.length - 1;
        expect(await done.locator('#marriott summary', { hasText: `See ${others} other choices` }).count() === 1, 'the other choices are not folded away');
        expect(await done.locator('#marriott .badge', { hasText: /^Covered$/ }).count() === 1, `${match.code} should cover one choice`);
        expect(await done.locator('#marriott .badge').count() === program.required.length + 1, 'choices that are not needed still carry a label');
        expect(!/credits? (is|are) (met|covered)|don't need/i.test(await done.textContent('#marriott')), 'it claims the credits are met, which the data can\'t confirm');
      } finally { await done.context().close(); }
      // A class that isn't passed yet never says "Covered". The date is fixed, so the plan doesn't change.
      const planned = { ...who([]), transferTerm: 'F-2028', plannerSettings: { creditsPerSemester: 18, terms: { F: true, W: true, S: false } } };
      for (const [label, profile] of [['in progress', who([{ id: 'x', code: match.code, name: match.title, credits: 3, grade: 'In progress', semester: 'Fall 2026' }])], ['planned', planned]]) {
        const page = await newPage(browser, base, 'phone', profile);
        try {
          await page.clock.setFixedTime(new Date('2026-12-14T10:00:00'));
          await checkPage(page, base + 'transfer.html');
          const box = await page.textContent('#marriott');
          expect(/will cover this once you pass (it|them)/.test(box), `${label}: it does not say the class must be passed: ${box.slice(0, 500)}`);
          expect(!(await page.locator('#marriott .badge', { hasText: /^Covered$/ }).count()), `${label}: it says "Covered" before the class is passed`);
        } finally { await page.context().close(); }
      }
      const none = await open(who([{ id: 'x', code: 'REL 121', name: 'Religion', credits: 2, grade: 'A', semester: 'Fall 2026' }]));
      try {
        expect((await none.textContent('#byuProgram')).includes('your major'), 'the student\'s own program is not marked');
        expect(await none.locator('#marriott summary', { hasText: `See all ${program.chooseCredits.from.length} choices` }).count() === 1, 'the choices are missing');
        expect(await none.locator('#marriott .badge').count() === program.required.length, 'a choice carries a warning label');
      } finally { await none.context().close(); }
      const fresh = await open(null);
      try { expect(!(await fresh.textContent('#byuProgram')).includes('your major'), 'a new student is told they have a major'); } finally { await fresh.context().close(); }
      const stay = await open({ ...sample, path: 'stay', transferSchool: '', transferTerm: '' });
      try {
        expect(await stay.isVisible('#staying') && !(await stay.isVisible('#transfer')) && !(await stay.isVisible('#summary')), 'a staying student should see only the short card');
      } finally { await stay.context().close(); }
    });

    await test('plans stay within BYU–Hawaii\'s credit limits, and the pages say why', async () => {
      // A plan saved before the limits were added.
      const page = await newPage(browser, base, 'phone', { ...sample, path: 'stay', transferSchool: '', transferTerm: '',
        plannerSettings: { creditsPerSemester: 24, terms: { F: true, W: true, S: true } } });
      try {
        for (const [file, box, hint] of [['planner.html', '#creditsPerSemester', '#credits-limit'], ['whatif.html', '#wi-credits', '#wi-credits-limit']]) {
          await checkPage(page, base + file);
          expect(await page.inputValue(box) === '18', `${file} shows ${await page.inputValue(box)} credits`);
          expect(/18 credits in Fall or Winter and 12 in Spring.*dean/.test(await page.textContent(hint)), `${file} does not explain the limit`);
          expect(await page.locator(`${hint} a[href*="byuh.edu"]`).count() === 2, `${file} is missing the official links`);
        }
        await checkPage(page, base + 'planner.html');
        expect((await page.textContent('#settings-summary')).includes('18 credits (12 in Spring)'), `the settings say: ${await page.textContent('#settings-summary')}`);
        await page.evaluate(() => { document.querySelector('#settings-fold').open = true; });
        await page.fill('#creditsPerSemester', '21');
        await page.press('#creditsPerSemester', 'Tab');
        expect(await page.inputValue('#creditsPerSemester') === '18', 'more than 18 credits was accepted');
      } finally { await page.context().close(); }
    });

    console.log('\nOld links and saved plans (My Path became the home page in December 2026)');
    await test('old links to the Goals Profile and My Path still lead there', async () => {
      const page = await newPage(browser, base, 'phone', sample);
      try {
        for (const part of ['goals-heading', 'classes-heading', 'backup']) {
          await page.goto('about:blank');
          await page.goto(base + 'index.html#' + part);
          await page.waitForURL('**/profile.html#' + part);
          expect(await page.locator('#' + part).count() === 1, `#${part} is not on the Goals Profile`);
        }
        await page.goto(base + 'my-path.html');
        await page.waitForURL('**/index.html');
        await page.locator('#deck .step').first().waitFor();
        // Everything after ? and # is kept, each address forwards once, and Back doesn't get stuck.
        for (const [from, to] of [['my-path.html?a=1&b=2#main', 'index.html?a=1&b=2#main'], ['index.html?a=1#backup', 'profile.html?a=1#backup'], ['my-path.html?a=1#classes-heading', 'profile.html?a=1#classes-heading']]) {
          await page.goto(base + 'planner.html');
          let loads = 0;
          const count = (f) => { if (f === page.mainFrame()) loads++; };
          page.on('framenavigated', count);
          await page.evaluate((u) => { location.href = u; }, base + from);
          await page.waitForURL(base + to);
          await page.waitForTimeout(400);
          page.off('framenavigated', count);
          expect(page.url() === base + to && loads <= 3, `${from} went to ${page.url()} in ${loads} loads`);
          await page.goBack();
          await page.waitForURL(base + 'planner.html');
        }
        // The installed app and the plain address both open My Path.
        const start = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')).start_url;
        for (const address of [start, './']) {
          await page.goto(new URL(address, base).href);
          await page.locator('#deck .step').first().waitFor();
        }
      } finally { await page.context().close(); }
    });
    await test('Pick a time: right day and hour in Hawaii and Pacific time, over a month end and a year end', async () => {
      for (const [timezoneId, offset] of [['Pacific/Honolulu', '-10:00'], ['America/Los_Angeles', '-08:00']]) {
        // [now, the five days offered, the last one's date in the file]
        for (const [now, days, last] of [['2027-01-28T22:30:00', 'Fri29,Mon1,Tue2,Wed3,Thu4', '20270204'], ['2026-12-30T08:00:00', 'Thu31,Fri1,Mon4,Tue5,Wed6', '20270106']]) {
          const page = await newPage(browser, base, 'phone', ALEX_STAYS, { timezoneId });
          await page.clock.setFixedTime(new Date(now + offset));
          await checkPage(page, base + 'advisor.html');
          await page.click('#time-fold summary');
          expect((await page.locator('.pt-days button').allTextContents()).join() === days, `${timezoneId} ${now}: offered ${await page.locator('.pt-days button').allTextContents()}`);
          // By keyboard only
          await page.locator('.pt-days button').last().focus();
          await page.keyboard.press('Enter');
          await page.locator('.pt-hours').getByRole('button', { name: '1 PM', exact: true }).focus();
          await page.keyboard.press('Space');
          await page.locator('.pt-go').focus();
          const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
          const text = fs.readFileSync(await file.path(), 'utf8');
          for (const line of [`DTSTART:${last}T130000`, `DTEND:${last}T133000`, 'TRIGGER:-PT30M', 'SUMMARY:Meet with my advisor']) {
            expect(text.split('\r\n').includes(line), `${timezoneId} ${now}: no "${line}" in\n${text}`);
          }
          const said = await page.locator('.pt-said').textContent();
          expect(/at 1 PM\. Open the file to add it to your calendar\.$/.test(said), `it said: ${said}`);
          expect(/doesn't book anything/.test(await page.locator('.pt-note').textContent()), 'it should say nothing is booked');
          await page.context().close();
        }
      }
    });
    await test('Pick a time: "Another day" starts today, skips weekends, and never offers a time that has passed', async () => {
      const page = await newPage(browser, base, 'phone', ALEX_STAYS, { timezoneId: 'Pacific/Honolulu' });
      await page.clock.setFixedTime(new Date('2026-12-15T13:05:00-10:00'));
      await checkPage(page, base + 'advisor.html');
      await page.click('#time-fold summary');
      const said = () => page.locator('.pt-said').textContent();
      const off = async () => (await page.locator('.pt-hours button:disabled').allTextContents()).join();
      await page.click('.pt-go');
      expect(await said() === 'Choose a day first.', `nothing chosen: ${await said()}`);
      await page.locator('.pt-days button').first().click();
      await page.getByRole('button', { name: '9 AM', exact: true }).click();
      await page.getByRole('button', { name: 'Another day' }).click();
      const other = page.locator('.pt-other input[type="date"]');
      expect(await other.getAttribute('min') === '2026-12-15', 'the earliest day should be today');
      await other.fill('2026-12-15');
      expect(await off() === '9 AM,11 AM,1 PM', `turned off today at 1:05 PM: ${await off()}`);
      await page.click('.pt-go');
      expect(await said() === 'Choose a time first.', 'a chosen time that has passed should be cleared');
      await other.fill('2026-12-19');
      expect(/Saturday/.test(await said()), `a weekend: ${await said()}`);
      await page.click('.pt-go');
      expect(/Saturday/.test(await said()), 'a weekend day can\'t be used');
      await other.fill('2026-12-14');
      expect(/has passed/.test(await said()), 'a past day can\'t be used');
      // Left open until the afternoon is over
      await other.fill('2026-12-15');
      await page.getByRole('button', { name: '3 PM', exact: true }).click();
      await page.clock.setFixedTime(new Date('2026-12-15T15:30:00-10:00'));
      await page.click('.pt-go');
      expect(/These times have passed today/.test(await said()), `too late: ${await said()}`);
      await page.context().close();
    });
    await test('Pick a time: "Another time" takes any minute, in Hawaii and Pacific time', async () => {
      for (const [timezoneId, offset] of [['Pacific/Honolulu', '-10:00'], ['America/Los_Angeles', '-08:00']]) {
        const page = await newPage(browser, base, 'phone', ALEX_STAYS, { timezoneId });
        await page.clock.setFixedTime(new Date('2026-12-15T13:05:00' + offset));
        await checkPage(page, base + 'advisor.html');
        await page.click('#time-fold summary');
        const said = () => page.locator('.pt-said').textContent();
        const pressed = async () => (await page.locator('.pt-hours [aria-pressed="true"]').allTextContents()).join();
        const save = async () => { const [file] = await Promise.all([page.waitForEvent('download'), page.click('.pt-go')]); return fs.readFileSync(await file.path(), 'utf8').split('\r\n'); };
        const exact = page.getByLabel('Another time');
        await page.locator('.pt-days button').first().click();
        await page.getByRole('button', { name: '9 AM', exact: true }).click();
        await page.getByRole('button', { name: 'Another time' }).click();
        await exact.fill('10:20');
        expect(await pressed() === '', `still pressed: ${await pressed()}`);
        const file = await save();
        for (const line of ['DTSTART:20261216T102000', 'DTEND:20261216T105000', 'TRIGGER:-PT30M']) expect(file.includes(line), `${timezoneId}: no "${line}" in\n${file.join('\n')}`);
        expect(/^Wednesday, December 16 at 10:20 AM\. Open the file/.test(await said()), `it said: ${await said()}`);
        // Back to a button: the exact time is cleared, and the other way around
        await page.getByRole('button', { name: '1 PM', exact: true }).click();
        expect(await page.locator('input[type="time"]').inputValue() === '' && await pressed() === '1 PM', 'the exact time should be cleared');
        expect((await save()).includes('DTSTART:20261216T130000'), 'the button\'s time should be used');
        await exact.fill('00:05');
        await save();
        expect(/at 12:05 AM\./.test(await said()), `it said: ${await said()}`);
        // Today at 1:05 PM: earlier is refused, later is fine, until it passes too
        let saved = 0;
        page.on('download', () => { saved++; });
        await page.getByRole('button', { name: 'Another day' }).click();
        await page.locator('input[type="date"]').fill('2026-12-15');
        expect(/That time has passed/.test(await said()), `12:05 AM today: ${await said()}`);
        await exact.fill('13:05');
        await page.click('.pt-go');
        expect(/That time has passed/.test(await said()) && !saved, `right now: ${await said()}`);
        await exact.fill('13:06');
        expect((await save()).includes('DTSTART:20261215T130600'), 'a later time today should work');
        await page.clock.setFixedTime(new Date('2026-12-15T13:30:00' + offset));
        await page.click('.pt-go');
        expect(/That time has passed/.test(await said()) && saved === 1, `left open too long: ${await said()}`);
        await exact.fill('');
        await page.click('.pt-go');
        expect(await said() === 'Choose a time first.' && saved === 1, `no time: ${await said()}`);
        await page.context().close();
      }
    });
    await test('Ready for my advisor: after copying, the booking button shows above the menu, and nothing moves without a reason', async () => {
      const small = { width: 390, height: 660 };
      const there = { ...ALEX_MOVES, transferTerm: 'W-2027' };
      for (const [size, motion, who] of [[small, false, ALEX_MOVES], [small, true, ALEX_MOVES], [small, false, ALEX_STAYS], [small, false, { ...ALEX, path: 'unsure' }], [small, false, there], [{ width: 1280, height: 860 }, false, ALEX_MOVES]]) {
        const page = await newPage(browser, base, size, who, { motion });
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.clock.setFixedTime(new Date('2027-04-06T10:00:00'));
        await checkPage(page, base + 'advisor.html');
        await page.locator('#copy').scrollIntoViewIfNeeded();
        const before = await page.evaluate(() => scrollY);
        await page.click('#copy');
        await page.waitForFunction(() => /^Copied/.test(document.getElementById('copy-status').textContent));
        await page.waitForTimeout(motion ? 900 : 100);
        const at = await page.evaluate(() => { const box = (sel) => document.querySelector(sel).getBoundingClientRect();
          return { moved: scrollY, said: box('#copy-status').top, book: box('#book-link').bottom, menu: box('.dock').top, focus: document.activeElement.id }; });
        expect(at.focus === 'copy', `focus moved to ${at.focus}`);
        if (who === there || size !== small) expect(at.moved === before, `the page moved by ${at.moved - before}`);
        else expect(at.said >= 0 && at.book <= at.menu, `"Copied" is at ${at.said}, the booking button ends at ${at.book}, the menu starts at ${at.menu}`);
        // The reminder: the time zone note is only for students who use that booking page
        await page.click('#time-fold summary');
        expect(await page.isVisible('#zone-note') === (who !== there), 'the time zone note is wrong for this student');
        await page.waitForTimeout(motion ? 900 : 100);
        const go = await page.locator('.pt-go').boundingBox();
        expect(go.y > 0 && go.y + go.height <= (size === small ? at.menu : size.height), `"Get the calendar file" ends at ${go.y + go.height}`);
        await page.context().close();
      }
    });
    await test('advisor questions: the right ones for each student, with no name or grades', async () => {
      const copied = async (who, own = '') => {
        const page = await newPage(browser, base, 'phone', who);
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.clock.setFixedTime(new Date('2027-04-06T10:00:00'));
        await checkPage(page, base + 'advisor.html');
        if (own) {
          await page.click('#add-own');
          await page.keyboard.type(own);
          await page.reload();
          await page.waitForTimeout(300);
          expect(await page.inputValue('#own') === own, 'their question should stay until the tab is closed');
          expect(!(await page.evaluate(() => localStorage.getItem('advisorProfile'))).includes(own), 'their question should not be saved in the plan');
        }
        await page.click('#copy');
        await page.waitForFunction(() => /^Copied/.test(document.getElementById('copy-status').textContent));
        const text = await page.evaluate(() => navigator.clipboard.readText());
        expect(!/Alex|Kahananui/.test(text), 'the name was copied');
        expect(!/grade|\b[A-D][+-]|\(A\)/i.test(text), `grades were copied:\n${text}`);
        expect((text.match(/^\d\. /gm) || []).length <= 4 + (own ? 1 : 0), 'too many questions');
        await page.context().close();
        return text;
      };
      const stay = await copied(ALEX_STAYS, 'Can I study abroad?');
      expect(!/transfer|BYU Provo|BYU's/i.test(stay), `a staying student saw a transfer question:\n${stay}`);
      expect(/1\. Are these the right classes for Spring 2027\?/.test(stay) && /minors or certificates/.test(stay) && /\d\. Can I study abroad\?$/.test(stay), stay);

      for (const path of ['unsure', '']) {
        const text = await copied({ ...ALEX, path });
        expect(/whether I stay or transfer/.test(text) && !/BYU's records|BYU has no record|minors|before I transfer/.test(text), `undecided:\n${text}`);
      }

      // A planned class that BYU counts only as an elective is asked about second, in BYU's words.
      const move = await copied({ ...ALEX_MOVES, transferTerm: 'F-2028' });
      const second = move.split('\n').find((l) => l.startsWith('2. '));
      expect(/^2\. Should I still take (these \d+ classes|[A-Z]+ \d+) here if I'm transferring\?$/.test(second), move);
      const records = JSON.parse(fs.readFileSync(path.join(ROOT, DataFiles.byuTransfer), 'utf8')).classes;
      const [, electives] = /records say (.+?) counts? as elective/.exec(move) || [];
      expect(electives, move);
      electives.match(/[A-Z]+ \d+/g).forEach((code) => expect(records.some((r) => r.code.replace(/\W/g, '') === code.replace(/\W/g, '') && r.accepted && !r.byuEquivalent), `${code} isn't elective-only in BYU's records`));
      expect(!/drop|skip|avoid|don't take/i.test(move), 'it should never suggest dropping a class');

      // Questions that depend on what's missing from the plan
      const open = await copied({ ...ALEX_STAYS, concentration: '' });
      expect(/Which concentration fits my goals\?\n   Finance, Marketing and Supply Chain Management are the choices/.test(open), open);
      const late = await copied({ ...ALEX_STAYS, graduation: { month: '12', year: '2027' } });
      expect(/How could I still graduate in Fall 2027\?/.test(late) && !/Can I finish/.test(late), late);
      const full = await copied({ ...ALEX_STAYS, plannerSettings: { creditsPerSemester: 14, terms: { F: false, W: false, S: true } } });
      expect(/How can I fit in [A-Z]+ \d+/.test(full) && !/Can I finish|still graduate/.test(full), full);

      const one = await newPage(browser, base, 'phone', ALEX_STAYS);
      await checkPage(one, base + 'advisor.html');
      const fits = await one.evaluate(async () => {
        const [requirements, equivalencies] = await Promise.all([getJSON(DataFiles.byuhRequirements), getJSON(DataFiles.byuTransfer)]);
        const planner = createPlanner(profile, requirements);
        const plan = planner.buildPlan();
        const unplaced = ['FIN 432', 'ECON 353', 'FIN 360'].map((code) => ({ code }));
        return [1, 2, 3].map((n) => createAdvisorQuestions(profile, { requirements, equivalencies, planner: { ...planner, buildPlan: () => ({ ...plan, unplaced: unplaced.slice(0, n) }) } })
          .questions().find((q) => q.id === 'no-room').title).join('|');
      });
      expect(fits === 'How can I fit in FIN 432?|How can I fit in FIN 432 and ECON 353?|How can I fit in FIN 432, ECON 353 and FIN 360?', fits);
      await one.context().close();

      // Already at BYU: nothing about next semester at BYU–Hawaii
      const there = await copied({ ...ALEX_MOVES, transferTerm: 'W-2027' });
      expect(!/right classes|before I transfer|still take/.test(there), `already at BYU:\n${there}`);

      const page = await newPage(browser, base, 'phone', null);
      await checkPage(page, base + 'advisor.html');
      expect(await page.isVisible('#setup-needed') && !await page.isVisible('#advisor'), 'without a major it should send them to choose one');
      await page.context().close();
    });
    await test('Book with my advisor: opens the official page with nothing about the student, and not for students already at BYU', async () => {
      const BOOKING = 'https://app.acuityscheduling.com/schedule.php?owner=21315874';
      for (const who of [ALEX_MOVES, ALEX_STAYS, { ...ALEX, path: 'unsure' }]) {
        const page = await newPage(browser, base, 'phone', who);
        await page.clock.setFixedTime(new Date('2027-04-06T10:00:00'));
        // Never opens the real booking page: a blank one stands in for it.
        const asked = [];
        await page.context().route(/acuityscheduling\.com|advising\.byuh\.edu/, (route) => {
          asked.push({ url: route.request().url(), from: route.request().headers().referer || '' });
          route.fulfill({ contentType: 'text/html', body: 'stand-in' });
        });
        await checkPage(page, base + 'advisor.html');
        expect(!asked.length, 'the booking page was contacted before the student asked');
        const order = await page.evaluate(() => [...document.querySelectorAll('#advisor .btn-primary')].filter((b) => b.offsetParent).map((b) => b.id).join());
        expect(order === 'copy,book-link', `main buttons in order: ${order}`);
        for (const [id, url] of [['book-link', BOOKING], ['advisors-link', 'https://advising.byuh.edu/academic-advisors']]) {
          const [opened] = await Promise.all([page.waitForEvent('popup'), page.click(`#${id}`)]);
          await opened.waitForLoadState();
          const last = asked[asked.length - 1];
          expect(last.url === url && !last.from, `opened ${JSON.stringify(last)}`);
          await opened.close();
        }
        expect(!/booked|appointment is|confirmed/i.test(await page.textContent('main')), 'the page must not say anything is booked');
        expect(!await page.isVisible('.pt'), '"Pick a time" should start folded');
        await page.context().close();
      }
      const there = await newPage(browser, base, 'phone', { ...ALEX_MOVES, transferTerm: 'W-2027' });
      await there.clock.setFixedTime(new Date('2027-04-06T10:00:00'));
      await checkPage(there, base + 'advisor.html');
      expect(await there.isVisible('#advisor') && !await there.isVisible('#book') && !await there.isVisible('#advisors-link'), 'a student at BYU was sent to BYU–Hawaii\'s advisors');
      await there.context().close();
    });
    await test('the Recruiting Radar\'s calendar file keeps whole days and a week\'s notice', async () => {
      const page = await newPage(browser, base, 'phone', ALEX_MOVES);
      await page.clock.setFixedTime(new Date('2027-04-06T10:00:00'));
      await checkPage(page, base + 'radar.html');
      const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download-ics')]);
      const text = fs.readFileSync(await file.path(), 'utf8');
      const count = (re) => (text.match(re) || []).length;
      expect(count(/BEGIN:VEVENT/g) > 0 && count(/DTSTART;VALUE=DATE:\d{8}\r/g) === count(/BEGIN:VEVENT/g) && count(/TRIGGER:-P7D/g) === count(/BEGIN:VEVENT/g), text.slice(0, 600));
      await page.context().close();
    });
    await test('a share link made before the change still opens', async () => {
      // Copied from the live site on December 15, 2026 (a made-up student). Don't update this link.
      const page = await newPage(browser, base, 'phone', sample);
      try {
        await checkPage(page, base + 'friends.html#plan=eyJ2IjoxLCJuIjoiQWxleCIsIm0iOiJCdXNpbmVzcyBNYW5hZ2VtZW50IiwiYyI6IkZpbmFuY2UiLCJkIjoiMjAyNi0xMi0xNSIsInMiOltbIlctMjAyNyIsWyJSRUwgMjUwIiwiQlVTTSAzMDEiLCJCVVNNIDMyMCIsIkJVU00gMzEwIiwiQlVTTSAzNjEiXV0sWyJTLTIwMjciLFsiUkVMIDI3NSIsIkJVU00gMzA0IiwiRUNPTiAyMDEiLCJCVVNNIDM0MiJdXSxbIkYtMjAyNyIsWyJGSU4gMzYwIiwiQlVTTSA0OTkiLCJFQ09OIDM1MyJdXSxbIlctMjAyOCIsWyJFTkdMIDMxNSIsIkZJTiAzNzAiLCJGSU4gNDMyIl1dXX0');
        expect(/Alex.*shared a plan with \d+ BYU–Hawaii classes/.test(await page.textContent('#incoming-text')), `the link says: ${await page.textContent('#incoming-text')}`);
        await page.click('#incoming-add');
        expect((await page.textContent('#friends')).includes('Alex'), 'the friend was not added');
      } finally { await page.context().close(); }
    });
    await test('a plan saved before the change opens unchanged on every page', async () => {
      // Exactly what the app saved in December 2026. Don't update this when the app changes.
      const old = { version: 2, name: 'Old Plan', currentSchool: 'BYU–Hawaii', major: 'Accounting', concentration: '', path: 'transfer', transferSchool: 'BYU Provo', transferTerm: 'F-2028',
        careerGoal: 'Auditor', graduation: { month: '4', year: '2030' }, classesTaken: [{ id: 'a', code: 'ACCT 200', name: 'Principles of Accounting I', credits: 3, grade: 'A', semester: 'Fall 2026' }],
        plannerSettings: { creditsPerSemester: 14, terms: { F: true, W: true, S: false }, mathPlacement: true, choices: {} } };
      const page = await newPage(browser, base, 'phone', old);
      try {
        for (const file of [MY_PATH, ...PAGES]) await checkPage(page, base + file);
        const now = await page.evaluate(() => JSON.parse(JSON.stringify(AdvisorProfile.load())));
        for (const key of Object.keys(old)) expect(JSON.stringify(now[key]) === JSON.stringify(old[key]), `${key} changed: ${JSON.stringify(now[key])}`);
      } finally { await page.context().close(); }
    });

    console.log('\nThe first visit (start.html)');
    await testFirstVisit(browser, base);

    console.log('\nMy Path, the one-screen home (index.html)');
    await testMyPath(browser, base);

    console.log('\nBack up my plan');
    await test('a full plan moves to another device unchanged', async () => {
      const full = { ...sample, name: 'Backup Student', path: 'unsure', transferSchool: '', transferTerm: '',
        stepsAway: { 'todo-handshake': '2026-12-14' }, byuAsked: { ACCT200: '2026-12-14' }, jobPosting: 'Excel and SQL',
        plannerSettings: { creditsPerSemester: 12, terms: { F: true, W: true, S: false }, mathPlacement: true, choices: { 'Pick one': 'ACCT 200' } },
        costSettings: { tuitionRate: 'nonMember', living: 'family', salary: 61000 }, transferSettings: { byuProgram: 'Finance' },
        resume: { phone: '1', email: 'a@example.com', linkedin: 'in/a', gpa: '3.5', checkIns: { 'F-2026': 'none' },
          entries: [{ id: 'e1', section: 'experience', org: 'Org', location: 'Laie', title: 'Tutor', start: '2026-01', end: '', bullets: ['Helped 5 <b>students</b>'] }] },
        radarDone: { old: true, new: '2026-12-14' }, shareName: 'B',
        friends: [{ id: 'f1', name: 'Friend', major: 'Accounting', concentration: '', sharedOn: '2026-12-01', semesters: [{ term: 'W-2027', courses: ['ACCT 210'] }] }] };
      const from = await newPage(browser, base, 'laptop', full);
      const to = await newPage(browser, base, 'phone', null);
      try {
        await checkPage(from, base + 'profile.html');
        const [download] = await Promise.all([from.waitForEvent('download'), from.click('#backup-save')]);
        const file = { name: 'plan.json', mimeType: 'application/json', buffer: fs.readFileSync(await download.path()) };
        await checkPage(to, base + 'profile.html');
        await Promise.all([to.waitForEvent('load'), to.setInputFiles('#backup-file', file)]);
        expect((await to.textContent('#backup-status')).includes('restored'), 'it did not say the plan was restored');
        expect(await to.inputValue('#name') === 'Backup Student', 'the name is not on the page');
        const read = (p) => p.evaluate(() => {
          const { updatedAt, ...rest } = AdvisorProfile.load();
          const sort = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : Array.isArray(v) ? v.map(sort) : v);
          return JSON.stringify(sort(rest));
        });
        const [a, b] = [await read(from), await read(to)];
        expect(a === b, `the plan changed on the way:\n${a}\n${b}`);
        for (const p of PAGES) await checkPage(to, base + p);
      } finally { await from.context().close(); await to.context().close(); }
    });
    await test('wrong or damaged files never harm the plan that is there', async () => {
      const page = await newPage(browser, base, 'phone', sample);
      try {
        await checkPage(page, base + 'profile.html');
        const saved = () => page.evaluate(() => localStorage.getItem('advisorProfile'));
        const before = await saved();
        const give = (text) => page.setInputFiles('#backup-file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });
        for (const bad of ['not json', '[]', '{"kind":"something else","profile":{}}', '{"kind":"ai-advisor-plan","profile":[]}']) {
          await page.evaluate(() => { document.getElementById('backup-status').textContent = ''; });
          await give(bad);
          await page.waitForFunction(() => document.getElementById('backup-status').textContent.includes('isn\'t a saved plan'));
          expect(await saved() === before, `"${bad}" changed the saved plan`);
        }
        // Saying Cancel keeps the current plan.
        const other = (profile) => JSON.stringify({ kind: 'ai-advisor-plan', profile });
        page.removeAllListeners('dialog');
        const asked = new Promise((resolve) => page.once('dialog', (d) => { d.dismiss(); resolve(d.message()); }));
        await give(other({ name: 'Someone Else' }));
        expect((await asked).includes('Someone Else'), 'it did not say whose plan is in the file');
        expect(await saved() === before, 'Cancel still replaced the plan');
        // Parts of the wrong kind are dropped, and every page still opens.
        page.on('dialog', (d) => d.accept());
        await Promise.all([page.waitForEvent('load'), give(other({ name: 'Odd', major: 'Accounting', classesTaken: 'x', resume: [], friends: [null, 3], radarDone: 5,
          graduation: null, plannerSettings: { terms: 'x', creditsPerSemester: 'y' }, surprise: 1 }))]);
        const now = JSON.parse(await saved());
        expect(now.name === 'Odd' && Array.isArray(now.classesTaken) && !('surprise' in now) && now.plannerSettings.creditsPerSemester === 15, 'the odd parts were not cleaned up');
        for (const p of PAGES) await checkPage(page, base + p);
      } finally { await page.context().close(); }
    });

    console.log('\nClasses on the Goals Profile');
    await test('add, edit and remove a class', async () => {
      const page = await newPage(browser, base, 'phone', null);
      try {
        await checkPage(page, base + 'profile.html');
        const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile') || '{"classesTaken":[]}').classesTaken);

        // Add
        await page.fill('#classCode', 'ACCT 200');
        await page.fill('#className', 'Principles of Accounting I');
        await page.fill('#classCredits', '3');
        await page.selectOption('#classGrade', 'A');
        await page.fill('#classSemester', 'Fall 2025');
        await page.click('#class-submit');
        let list = await stored();
        expect(list.length === 1 && list[0].code === 'ACCT 200', 'class was not saved');
        expect(await page.locator('#class-list li').count() === 1, 'class is not listed');
        expect((await page.textContent('#summary-credits')).trim() === '3', 'credits completed should be 3');

        // A missing name is refused
        await page.fill('#classCode', 'MATH 110');
        await page.click('#class-submit');
        expect((await page.textContent('#class-error')).includes('course name'), 'missing name was not reported');
        await page.fill('#classCode', '');

        // Edit
        await page.click('button[aria-label="Edit ACCT 200"]');
        expect(await page.inputValue('#classCode') === 'ACCT 200', 'edit form was not filled in');
        await page.fill('#className', 'Financial Accounting');
        await page.selectOption('#classGrade', 'B+');
        await page.click('#class-submit');
        list = await stored();
        expect(list.length === 1 && list[0].name === 'Financial Accounting' && list[0].grade === 'B+', 'edit was not saved');
        expect((await page.textContent('#class-list')).includes('Financial Accounting'), 'edited name is not shown');

        // Still there after a reload
        await page.reload();
        expect(await page.locator('#class-list li').count() === 1, 'class is gone after reloading');

        // Remove (the confirm box is accepted)
        await page.click('button[aria-label="Remove ACCT 200"]');
        expect((await stored()).length === 0, 'class was not removed');
        expect(await page.locator('#class-list li').count() === 0, 'removed class is still listed');
        expect(await page.isVisible('#classes-empty'), 'empty message is not shown');
        expect(page.errors.length === 0, `console errors:\n${page.errors.join('\n')}`);
      } finally { await page.context().close(); }
    });

    console.log('\nImport my classes, with each sample');
    const files = fs.readdirSync(SAMPLES).filter((f) => f.endsWith('.txt') || f.endsWith('.pdf'));
    for (const file of files) {
      await test(`import ${file}`, async () => {
        const page = await newPage(browser, base, 'phone', null);
        try {
          await checkPage(page, base + 'import.html');
          await page.waitForFunction(() => window.fetch && document.readyState === 'complete');
          await page.waitForTimeout(200);   // the catalog finishes loading
          if (file.endsWith('.pdf')) {
            await page.setInputFiles('#pdf', path.join(SAMPLES, file));
            await page.waitForFunction(() => document.getElementById('paste').value.trim().length > 0
              || document.getElementById('paste-error').textContent, null, { timeout: 15000 });
            expect(!(await page.textContent('#paste-error')), `PDF was not read: ${await page.textContent('#paste-error')}`);
          } else {
            await page.fill('#paste', fs.readFileSync(path.join(SAMPLES, file), 'utf8'));
          }
          await page.click('#paste-form button[type="submit"]');
          const found = await page.locator('#import-list > li').count();
          expect(found > 0, 'no classes were found');
          expect(await page.locator('#import-list .status-counts').count() > 0, 'no class matched the catalog');

          // Fix anything the reader left incomplete, then save.
          for (const row of await page.locator('#import-list > li').all()) {
            const box = row.locator('input[type="checkbox"]');
            if (!(await box.isChecked())) continue;
            const id = (await box.getAttribute('id')).replace('-add', '');
            if (!(await page.inputValue(`#${id}-name`))) await page.fill(`#${id}-name`, 'Test class');
            if (!(await page.inputValue(`#${id}-credits`))) await page.fill(`#${id}-credits`, '3');
          }
          const checked = await page.locator('#import-list input[type="checkbox"]:checked').count();
          await page.click('#save-import');
          expect(await page.isVisible('#done'), `not saved: ${await page.textContent('#review-error')}`);
          const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')).classesTaken);
          expect(saved.length > 0 && saved.length <= checked, `saved ${saved.length} classes, ${checked} were checked`);

          // The classes show up on the Goals Profile.
          await page.goto(base + 'profile.html');
          expect(await page.locator('#class-list li').count() === saved.length, 'imported classes are not on the Goals Profile');
          expect(page.errors.length === 0, `console errors:\n${page.errors.join('\n')}`);
        } finally { await page.context().close(); }
      });
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log('Failed:\n' + failures.map((f) => `  - ${f}`).join('\n'));
    process.exit(1);
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
