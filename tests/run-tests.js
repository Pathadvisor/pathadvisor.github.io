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

const ROOT = path.join(__dirname, '..');
const SAMPLES = path.join(__dirname, 'import-samples');
const PAGES = ['index.html', 'import.html', 'planner.html', 'transfer.html', 'career.html', 'ask.html',
  'whatif.html', 'resume.html', 'gap.html', 'radar.html', 'friends.html'];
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
async function newPage(browser, base, size, profile) {
  // Reduced motion, so summary numbers show their final value at once.
  const context = await browser.newContext({ viewport: SIZES[size], reducedMotion: 'reduce' });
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

  console.log('\nData files (js/shared/data-paths.js)');
  const DataFiles = require('../js/shared/data-paths.js');
  // The app's own lists have no official source; they must say so instead.
  const OWN_LISTS = ['job-skills.json'];
  const listed = new Set();
  for (const [key, rel] of Object.entries(DataFiles)) {
    if (key === 'year' || key === 'schools') continue;   // not files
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
        await checkPage(page, base + 'index.html');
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
        await checkPage(page, base + 'index.html');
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
        expect((await page.textContent('#summary-deadline')).trim() === 'Not needed', 'career page still shows a BYU deadline');
        await checkPage(page, base + 'ask.html');
        expect((await page.inputValue('#preview')).includes('stay at BYU–Hawaii'), 'the AI text does not say the student is staying');
        expect(!(await page.inputValue('#preview')).includes('BYU program I'), 'the AI text still names a BYU program');
      } finally { await page.context().close(); }
    });
    await test('new students have nothing chosen, and "not sure yet" sees no transfer dates', async () => {
      const page = await newPage(browser, base, 'phone', null);
      try {
        await checkPage(page, base + 'index.html');
        expect(await page.locator('input[name="path"]:checked').count() === 0, 'an answer is chosen for new students');
        expect(!(await page.isVisible('#transferTerm')), 'first semester at BYU shows before the student chooses to transfer');
        await page.selectOption('#major', 'Accounting');
        await page.check('#path-unsure');
        await page.reload();
        expect(await page.isChecked('#path-unsure'), '"Not sure yet" was not remembered');
        await checkPage(page, base + 'career.html');
        expect((await page.textContent('#summary-deadline')).trim() === 'Only if you transfer', 'career page shows a BYU deadline');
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
        await checkPage(page, base + 'index.html');
        expect(await page.locator('input[name="path"]:checked').count() === 0, 'an answer was guessed');
        await page.check('#path-transfer');
        const p = await page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')));
        expect(p.path === 'transfer' && p.classesTaken.length === sample.classesTaken.length, 'the answer or the classes were lost');
      } finally { await page.context().close(); }
    });
    await test('a saved profile with another transfer school is not changed', async () => {
      const page = await newPage(browser, base, 'phone', { ...sample, transferSchool: 'Another school' });
      try {
        await checkPage(page, base + 'index.html');
        await page.fill('#name', 'New Name');
        const p = await page.evaluate(() => JSON.parse(localStorage.getItem('advisorProfile')));
        expect(p.name === 'New Name' && p.transferSchool === 'Another school', 'the saved transfer school was changed');
      } finally { await page.context().close(); }
    });
    await test('the welcome card shows only until something is filled in', async () => {
      const page = await newPage(browser, base, 'phone', null);
      try {
        await checkPage(page, base + 'index.html');
        expect(await page.isVisible('#welcome'), 'first-time visitors do not see the welcome card');
        expect(!(await page.isVisible('#summary')), 'first-time visitors still see two zeros');
        await page.fill('#name', 'Test Student');
        await page.reload();
        expect(!(await page.isVisible('#welcome')), 'the welcome card is still there after filling something in');
        expect(await page.isVisible('#summary'), 'the summary numbers are missing');
      } finally { await page.context().close(); }
    });

    console.log('\nThe next step on every page');
    for (const [label, profile, skipTransfer] of [['transferring', sample, false],
      ['staying', { ...sample, transferSchool: '', transferTerm: '' }, true]]) {
      await test(`every page leads to a real next page (${label})`, async () => {
        const page = await newPage(browser, base, 'phone', profile);
        try {
          const next = {};
          for (const file of PAGES) {
            await checkPage(page, base + file);
            expect(await page.isVisible('#next-page'), `${file} has no next step`);
            next[file] = await page.getAttribute('#next-page', 'href');
            expect(PAGES.includes(next[file]) && next[file] !== file, `${file} leads to ${next[file]}`);
          }
          // Following the links from the Goals Profile visits each page once and comes back.
          const path = ['index.html'];
          while (next[path[path.length - 1]] !== 'index.html') {
            path.push(next[path[path.length - 1]]);
            expect(path.length <= PAGES.length, `the links go in circles: ${path.join(' > ')}`);
          }
          expect(path.includes('transfer.html') !== skipTransfer, `wrong path: ${path.join(' > ')}`);
          expect(path.length === (skipTransfer ? 7 : 8), `wrong path: ${path.join(' > ')}`);
        } finally { await page.context().close(); }
      });
    }
    await test('choosing a major for the first time shows what to do next, once', async () => {
      const page = await newPage(browser, base, 'phone', null);
      try {
        await checkPage(page, base + 'index.html');
        expect(!(await page.isVisible('#goals-saved')) && !(await page.isVisible('#next-page')), 'next step shows before there is a major');
        await page.selectOption('#major', 'Business Management');
        expect(!(await page.isVisible('#goals-saved')), 'message shows before a concentration is chosen');
        await page.selectOption('#concentration', 'Finance');
        expect(await page.isVisible('#goals-saved'), 'the saved message did not show');
        expect(await page.getAttribute('#next-page', 'href') === 'planner.html', 'the next page should be the planner');
        await page.reload();
        expect(!(await page.isVisible('#goals-saved')), 'the saved message came back after reloading');
      } finally { await page.context().close(); }
    });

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
        await checkPage(from, base + 'index.html');
        const [download] = await Promise.all([from.waitForEvent('download'), from.click('#backup-save')]);
        const file = { name: 'plan.json', mimeType: 'application/json', buffer: fs.readFileSync(await download.path()) };
        await checkPage(to, base + 'index.html');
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
        await checkPage(page, base + 'index.html');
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
        await checkPage(page, base + 'index.html');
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
          await page.goto(base + 'index.html');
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
