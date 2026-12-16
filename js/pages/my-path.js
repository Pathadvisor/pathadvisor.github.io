/* =========================================================
   My Path page
   One screen: what to do this week, a warning if something is
   wrong, the next date and the graduation estimate.
   path-engine.js works out the facts. This file draws them and
   saves what the student does, so it shows up on the other pages.
   Every change is saved before anything moves on screen, so quick
   taps can't lose one.
   ========================================================= */

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 960px)');
const EASE = 'cubic-bezier(.2, .8, .2, 1)';
const GRADES = ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'E', 'P'];
const COLORS = ['sky', 'coral', 'pink'];

let data;              // the official data files
let profile;
let path;              // from path-engine.js
let makeAsk;           // () => the "Copy for AI" text (ask-engine.js)
let openKey = null;    // the step that's open
let holding = null;    // a résumé step that's saved, but the student may add more
let credits = null;    // the graduation slider
let busy = false;      // a step is moving
let today = '';

/* ---------------------------------------------------------
   1. Small helpers
   --------------------------------------------------------- */

// h('p.fine', { hidden: true }, 'text', child…). Text is never read as HTML.
function h(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const e = document.createElement(name);
  if (classes.length) e.className = classes.join(' ');
  Object.entries(props).forEach(([k, v]) => {
    if (v === undefined || v === null || v === false) return;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  });
  e.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  return e;
}
function icon(name, className = '') {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="icon ${className}" aria-hidden="true"><use href="assets/icons.svg#${name}"/></svg>`;
  return t.content.firstChild;
}
const button = (text, onclick, className = 'b') => h(`button.${className}`, { type: 'button', onclick }, text);
const link = (text, href, className = 'b') => h(`a.${className}`, /^https:/.test(href) ? { href, target: '_blank', rel: 'noopener' } : { href }, text);

const wait = (ms) => new Promise((done) => setTimeout(done, calm.matches ? 0 : ms));
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const word = (n) => WORDS[n] || String(n);
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

// Who is behind an official link
const SITES = [['careerlaunch.byu.edu', 'BYU recruiting calendar'], ['career.byuh.edu', 'BYU–Hawaii Career Services'],
  ['catalog.byuh.edu', 'BYU–Hawaii catalog'], ['byuh.edu', 'BYU–Hawaii'], ['marriott.byu.edu', 'BYU Marriott'], ['byu.edu', 'BYU']];
const siteName = (url) => (SITES.find(([host]) => new URL(url).hostname.endsWith(host)) || [0, 'Official page'])[1];

// Things to remember until the tab is closed: how to undo, and half-finished answers.
const session = (() => {
  const empty = { undo: {}, grades: {}, line: {}, colors: {}, oneMore: false };
  try { return { ...empty, ...JSON.parse(sessionStorage.getItem('myPath')) }; } catch { return empty; }
})();
function remember() {
  try { sessionStorage.setItem('myPath', JSON.stringify(session)); } catch { /* storage blocked: undo still works until a reload */ }
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 2500);
}


/* ---------------------------------------------------------
   2. Read the plan, and save changes to it
   --------------------------------------------------------- */

function build() {
  profile = AdvisorProfile.load();
  today = AdvisorProfile.dayKey(new Date());
  const { requirements, career, costData, radarData } = data;
  const plannerOf = (p) => createPlanner(p, requirements, { transferValue: transferValue(p, data) });
  const planner = requirements.majors[profile.major] ? plannerOf(profile) : null;
  const transfer = createTransferCheck(profile, { ...data, planner });
  const timeline = planner && createCareerTimeline(profile, { ...data, planner });
  const radar = planner && createRadar(profile, { radarData, planner, timeline });
  path = createMyPath(profile, {
    radarData, planner, timeline, radar, transfer,
    costs: createCostEstimator(profile, costData, planner),
    // BYU's total is only used when the data has it, with its source.
    totals: { byuh: requirements.university.totalCredits, byu: data.marriott.graduation },
    plannerFor: (n) => plannerOf({ ...profile, plannerSettings: { ...profile.plannerSettings, creditsPerSemester: n } })
  });
  makeAsk = () => createAskText(profile, { ...data, planner, transfer,
    timeline: timeline || createCareerTimeline(profile, { career, marriott: data.marriott, planner: createPlanner(profile, requirements) }) });
  if (credits === null) credits = Math.max(12, Math.min(18, profile.plannerSettings.creditsPerSemester || 15));
}

// Change the newest saved plan (another tab may have changed it), then save.
function change(how) {
  build();
  how();
  try { AdvisorProfile.save(profile); } catch { toast('Couldn\'t save. Your browser may be blocking storage.'); }
  remember();
  build();
}

// This week's steps in the order shown: to do, then done.
function steps() {
  const week = path.thisWeek();
  const oneMore = week.finished && session.oneMore ? week.more.slice(0, 1) : [];
  const items = [...week.items.filter((i) => !i.done), ...oneMore, ...week.items.filter((i) => i.done)];
  const held = items.findIndex((i) => i.key === holding);
  if (held >= 0) items.unshift({ ...items.splice(held, 1)[0], done: false });
  return { ...week, items, toDo: items.filter((i) => !i.done) };
}


/* ---------------------------------------------------------
   3. The steps
   --------------------------------------------------------- */

function colorOf(key, used) {
  if (!session.colors[key]) session.colors[key] = COLORS.find((c) => !used.has(c)) || COLORS[Object.keys(session.colors).length % 3];
  used.add(session.colors[key]);
  return session.colors[key];
}

function drawDeck() {
  const { items, toDo, doneCount, away, more, finished } = steps();
  $('headline').textContent = toDo.length ? `${word(toDo.length)} thing${toDo.length === 1 ? '' : 's'} ${doneCount ? 'left' : 'this week'}`
    : 'You\'re done this week';
  const used = new Set(toDo.map((i) => session.colors[i.key]).filter(Boolean));
  $('deck').replaceChildren(...items.map((item, i) => (item.done ? doneStep(item) : openStep(item, i, colorOf(item.key, used)))));

  // Steps put away this week can come back.
  $('away').replaceChildren(...away.map((item) => h('li', {},
    h('span', {}, item.action === 'grades' ? 'We\'ll ask for your grades again in a week.' : `Put away: ${item.title}`),
    h('button.undo', { type: 'button', 'aria-label': `Undo: ${item.title}`, onclick: () => bringBack(item) }, 'Undo'))));
  $('one-more').hidden = !(finished && !toDo.length && more.length);
}

function doneStep(item) {
  const canUndo = item.checkable || session.undo[item.key];
  return h('li.step.done', { 'data-key': item.key }, h('div.hd', {}, icon('check', 'tick'), h('h3', {}, item.title),
    canUndo ? h('button.undo', { type: 'button', 'aria-label': `Undo: ${item.title}`, onclick: () => undo(item) }, 'Undo')
      : h('a.undo', { href: item.href, 'aria-label': `Change: ${item.title}` }, 'Change')));
}

function openStep(item, i, color) {
  const open = item.key === openKey;
  return h(`li.step${open ? '.open' : ''}`, { 'data-key': item.key, style: `--c:var(--${color});--d:var(--${color}-d);z-index:${20 - i}` },
    h('h3', {}, h('button.hd', { type: 'button', 'aria-expanded': String(open), onclick: () => { if (!busy) setOpen(openKey === item.key ? null : item.key); } },
      h('span', {}, item.title), icon('chevron-down'))),
    h('div.fold', { inert: !open }, h('div', {}, h('div.in', {}, stepBody(item)))));
}

function setOpen(key) {
  openKey = key;
  $('deck').querySelectorAll('.step:not(.done)').forEach((li) => {
    const open = li.dataset.key === key;
    li.classList.toggle('open', open);
    li.querySelector('.hd').setAttribute('aria-expanded', String(open));
    li.querySelector('.fold').inert = !open;
  });
}
const stepEl = (key) => [...$('deck').children].find((li) => li.dataset.key === key);
function redrawBody(item) {
  const li = stepEl(item.key);
  if (li && li.querySelector('.in')) li.querySelector('.in').replaceChildren(...stepBody(item));
}

const stepBody = (item) => ({ classes: classesBody, grades: gradesBody, resume: resumeBody }[item.action] || linkBody)(item);

// The last line of every step: put it away, and where the step comes from.
function footLine(item, ...source) {
  return h('div.foot', {},
    item.canSkip && button('Not for me', () => finish(item, () => path.putAway(item)), 'lk'),
    h('span.from', {}, ...source));
}

// --- A link to open, or something to read and check off
function linkBody(item) {
  const official = item.type === 'official' && item.url;
  const own = { 'setup-major': 'Choose my major', 'setup-classes': 'Add my classes', 'setup-path': 'Choose now', 'setup-transfer': 'Choose my semester',
    'setup-graduation': 'Add my date', 'setup-goal': 'Add my goal', 'setup-concentration': 'Choose now' }[item.key];
  const doneWord = { 'application-deadline': 'I\'ve applied', 'application-opens': 'I\'ve started', 'peer-counselor': 'I\'ve met them', handshake: 'It\'s set up' }[item.id] || 'Done';
  const done = (look) => item.checkable && button(doneWord, () => finish(item, () => AdvisorProfile.setDone(profile, item.key, true)), look);
  // With an official page to open and a time to pick, "Done" moves to the last line so the step stays short.
  const doneLast = official && item.meet;
  // A campus office: what to do first, word for word, and the rest one tap away.
  const [, about, toDo] = (item.meet === 'office' && /^(.+\.) ([^.]+\.)$/.exec(item.text)) || [];
  const actions = [
    official && link('Open official page', item.url, 'b.p'),
    !official && item.href && link(own || 'Open my résumé', item.href, 'b.p'),
    item.meet && h(`button.b${official ? '' : '.p'}`, { type: 'button', 'aria-expanded': 'false', onclick: (e) => pickTime(e.currentTarget, item) }, 'Pick a time'),
    !doneLast && done(official || item.href || item.meet ? 'b' : 'b.p')
  ];
  return [
    item.dateLabel && h('p.date', {}, item.dateLabel),
    h('p', {}, toDo || item.text),
    about && h('details.about', {}, h('summary', {}, 'What they help with'), h('p', {}, about)),
    h('div.acts', {}, actions),
    footLine(item, doneLast ? done('lk') : official ? link(siteName(item.url), item.url, 'src') : item.type === 'tip' ? 'Tip' : 'From your plan')
  ].filter(Boolean);
}

// Opens "Pick a time" under the buttons; a second tap closes it.
function pickTime(opener, item) {
  const acts = opener.closest('.acts');
  const isOpen = acts.nextElementSibling.classList.contains('pt');
  opener.setAttribute('aria-expanded', String(!isOpen));
  if (isOpen) { acts.nextElementSibling.remove(); return; }
  acts.after(planTime({ key: item.key, title: item.title, office: item.meet === 'office', text: `${item.text}${item.url ? ` Source: ${item.url}` : ''}` }));
  const picker = acts.nextElementSibling;
  picker.querySelector('button').focus({ preventScroll: true });
  picker.querySelector('.pt-go').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });   // clear of the menu
}

// --- Next semester's classes
function classesBody(item) {
  const count = (status) => item.classes.filter((c) => c.byu === status).length;
  const [yes, maybe, no] = ['counts', 'maybe', 'no'].map(count);
  const atByu = yes + maybe + no > 0;
  // Short, so the page fits a phone. Only says "all" when BYU's records cover every class.
  const said = maybe && no ? `${word(maybe)} might not count at BYU and ${word(no).toLowerCase()} won't.`
    : maybe ? `${word(maybe)} might not count at BYU.`
    : no ? `${word(no)} won't count at BYU.`
    : yes ? `${yes === item.classes.length ? 'All' : word(yes)} count${yes === 1 && item.classes.length > 1 ? 's' : ''} at BYU.`
    : 'In the right order for your degree.';
  return [
    h('p', {}, `${item.credits} credits. ${said} `, link('Change classes', 'planner.html', 'change')),
    h('ul.codes', {}, item.classes.map((c) => h(`li${c.byu === 'maybe' || c.byu === 'no' ? '.not' : ''}`, { title: c.title },
      c.code + ({ maybe: ' might not', no: ' won\'t' }[c.byu] || '')))),
    h('div.acts.two', {}, link('Advisor questions', 'advisor.html', 'b.p'), button('I\'ve checked these', () => finish(item, () => AdvisorProfile.setDone(profile, item.key, true)))),
    footLine(item, 'From ', link(atByu ? 'the catalog' : 'the BYU–Hawaii catalog', data.requirements.majors[profile.major].source, 'src'),
      atByu && ' and ', atByu && link('BYU\'s transfer records', data.equivalencies._about.source, 'src'))
  ];
}

// --- Grades: one tap for each class, then save them all
function gradesBody(item) {
  const list = item.classes;
  const given = list.filter((c) => session.grades[c.id]);
  const next = list.find((c) => !session.grades[c.id]);
  const back = () => { delete session.grades[given[given.length - 1].id]; remember(); redrawBody(item); focusBody(item); };
  if (next) {
    return [
      h('div.gq', {}, h('b', {}, next.code), h('span', {}, `${given.length + 1} of ${list.length}`)),
      h('p', {}, next.title || 'Your final grade'),
      h('div.gs', { role: 'group', 'aria-label': `Grade for ${next.code}` }, GRADES.map((g) => h('button', { type: 'button', onclick: (e) => pickGrade(e.currentTarget, item, next, g),
        'aria-label': { E: 'E, fail', P: 'P, pass' }[g], 'data-grade': g }, g, { E: h('small', {}, 'fail'), P: h('small', {}, 'pass') }[g])),
      given.length ? button('Back', back, 'lk') : button('I don\'t have them yet', () => finish(item, () => path.putAway(item)), 'lk'))
    ];
  }
  const before = AdvisorProfile.creditsCompleted(profile);
  const earned = list.filter((c) => session.grades[c.id] !== 'E').reduce((n, c) => n + c.credits, 0);
  return [
    h('div.tally', {}, h('b', { 'data-from': before }, String(before + earned)), ' credits finished'),
    h('ul.codes', {}, list.map((c) => h('li', {}, `${c.code} ${session.grades[c.id]}`))),
    h('div.acts', {}, button('Save my grades', () => finish(item, () => saveGrades(item)), 'b.p'), button('Back', back)),
    footLine(item, 'Saved to your Goals Profile')
  ];
}

async function pickGrade(key, item, course, grade) {
  if (busy) return;
  busy = true;
  session.grades[course.id] = grade;
  remember();
  key.classList.add('hit');
  await wait(130);
  redrawBody(item);
  const body = stepEl(item.key).querySelector('.in');
  if (!calm.matches) [...body.children].slice(0, 2).forEach((e) => e.animate([{ opacity: 0, transform: 'translateX(18px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE }));
  const total = body.querySelector('.tally b');
  if (total) countUp(total, Number(total.dataset.from), Number(total.textContent));
  focusBody(item);
  busy = false;
}
function focusBody(item) {
  const first = stepEl(item.key).querySelector('.in button');
  if (first) first.focus({ preventScroll: true });
}
function countUp(el, from, to) {
  if (calm.matches || from === to) return;
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, Math.max(0, (now - start) / 600));
    el.textContent = t < 1 ? String(Math.round(from + (to - from) * (1 - (1 - t) ** 3))) : String(to);
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function saveGrades(item) {
  const changed = [];
  profile.classesTaken.forEach((c) => {
    const grade = session.grades[c.id];
    if (!grade || !item.classes.some((x) => x.id === c.id)) return;
    changed.push({ id: c.id, from: c.grade, to: grade });
    c.grade = grade;
    delete session.grades[c.id];
  });
  session.undo[item.key] = { grades: changed };
  AdvisorProfile.setDone(profile, item.key, true);
}

// --- The résumé: one line is a complete entry
function resumeBody(item) {
  const line = session.line;
  const kind = RESUME_KINDS.find((k) => k.id === line.kind) || RESUME_KINDS[0];
  const added = ((session.undo[item.key] || {}).added || []).map((a) => a.entry);
  const type = (key) => (e) => { line[key] = e.target.value; remember(); };
  const what = h('input', { 'aria-label': kind.what, placeholder: kind.what, autocomplete: 'off', maxlength: 160, oninput: type('what'), name: 'what' });
  what.value = line.what || '';
  const where = kind.where && h('input', { 'aria-label': kind.where, placeholder: kind.where, autocomplete: 'off', maxlength: 120, oninput: type('where'), name: 'where' });
  if (where) where.value = line.where || '';
  const error = h('p.error', { role: 'alert' });
  const submit = (e) => {
    e.preventDefault();
    const entry = { section: kind.section, title: what.value.trim(), org: where ? where.value.trim() : '', location: '', start: '', end: '', bullets: [] };
    const empty = !entry.title ? what : where && !entry.org ? where : null;
    if (empty) {
      error.textContent = empty === what ? 'Type what you did first.' : `Add ${kind.where.toLowerCase()} too, so it's complete.`;
      empty.focus();
      return;
    }
    addLine(item, entry);
  };
  return [
    h('p', {}, 'What did you do? One line is enough.'),
    added.length > 0 && h('ul.lines', {}, added.map((a) => h('li', {}, h('small', {}, RESUME_KINDS.find((k) => k.section === a.section).id), [a.title, a.org].filter(Boolean).join(', ')))),
    h('div.chips', { role: 'group', 'aria-label': 'Type' }, RESUME_KINDS.map((k) => h('button', { type: 'button', 'aria-pressed': String(k === kind),
      onclick: () => { line.kind = k.id; remember(); redrawBody(item); stepEl(item.key).querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } }, k.id))),
    h('form.add', { onsubmit: submit, novalidate: true }, what, where, h(`button.b${added.length ? '' : '.p'}`, { type: 'submit' }, 'Add')),
    error,
    h('div.acts', {}, added.length
      ? button('Done', () => finish(item, () => {}), 'b.p')
      : button('Nothing to add', () => finish(item, () => {
        session.undo[item.key] = { added: [], before: profile.resume.checkIns[item.semester] };
        checkIn(item, 'none');
      }))),
    footLine(item, added.length ? link('Add dates and details', 'resume.html', 'src') : 'Tip')
  ].filter(Boolean);
}
function checkIn(item, how) {
  profile.resume.checkIns[item.semester] = how;
  AdvisorProfile.setDone(profile, item.key, true);
}
function addLine(item, entry) {
  change(() => {
    entry.id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    profile.resume.entries.push(entry);
    const record = session.undo[item.key] || { added: [], before: profile.resume.checkIns[item.semester] };
    record.added.push({ entry: { ...entry } });
    session.undo[item.key] = record;
    session.line = { kind: session.line.kind };
    checkIn(item, 'added');
  });
  holding = item.key;      // stay open in case there's more to add
  redrawBody(item);
  const list = stepEl(item.key).querySelector('.lines').lastChild;
  if (!calm.matches) list.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE });
  stepEl(item.key).querySelector('input').focus({ preventScroll: true });
  toast('Added to your résumé');
}


/* ---------------------------------------------------------
   4. Finishing a step, and undoing it
   --------------------------------------------------------- */

// Redraw, with every step gliding from where it was.
function restack(redraw) {
  const before = new Map([...$('deck').children].map((li) => [li.dataset.key, li.getBoundingClientRect().top]));
  redraw();
  if (calm.matches) return;
  [...$('deck').children].forEach((li) => {
    const was = before.get(li.dataset.key);
    if (was === undefined) { li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); return; }
    const move = was - li.getBoundingClientRect().top;
    if (Math.abs(move) > 1) li.animate([{ transform: `translateY(${move}px)` }, { transform: 'none' }], { duration: 420, easing: EASE });
  });
}

// `how` makes the change. It's saved first; the rest is only movement.
async function finish(item, how) {
  if (busy) return;
  busy = true;
  holding = null;
  session.oneMore = false;
  change(how);
  try {
    const li = stepEl(item.key);
    if (li && !calm.matches) await Promise.race([li.animate([{ transform: 'none' }, { transform: 'scale(.97)', offset: 0.45 }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' }).finished, wait(260)]);
  } catch { /* the movement was interrupted */ }
  openKey = null;
  restack(draw);
  await wait(300);
  const [next] = steps().toDo;
  setOpen(next ? next.key : null);
  const target = next ? stepEl(next.key).querySelector('.hd') : $('headline');
  target.focus({ preventScroll: true });
  busy = false;
}

function undo(item) {
  if (busy) return;
  const record = session.undo[item.key] || {};
  change(() => {
    (record.grades || []).forEach((g) => {
      const c = profile.classesTaken.find((x) => x.id === g.id);
      if (!c || c.grade !== g.to) return;      // changed since on the Goals Profile: leave it
      c.grade = g.from;
      session.grades[g.id] = g.to;             // keep the answers, in case only one was wrong
    });
    if (item.action === 'resume') {
      // Lines with details added since on the Résumé page stay.
      const same = (e) => (record.added || []).some((a) => JSON.stringify(a.entry) === JSON.stringify(e));
      profile.resume.entries = profile.resume.entries.filter((e) => !same(e));
      if (record.before) profile.resume.checkIns[item.semester] = record.before; else delete profile.resume.checkIns[item.semester];
    }
    AdvisorProfile.setDone(profile, item.key, false);
    delete session.undo[item.key];
  });
  reopen(item);
}
function bringBack(item) {
  if (busy) return;
  change(() => path.putAway(item, false));
  reopen(item);
}
function reopen(item) {
  const { toDo } = steps();
  openKey = (toDo.find((i) => i.key === item.key) || toDo[0] || {}).key || null;
  restack(draw);
  const li = openKey && stepEl(openKey);
  if (li) li.querySelector('.hd').focus({ preventScroll: true });
}


/* ---------------------------------------------------------
   5. The warning
   --------------------------------------------------------- */

function drawWarning() {
  const w = path.warning();
  if (!w) { $('warn').replaceChildren(); return; }
  const n = w.codes && w.codes.length;
  const grade = w.needs && w.needs[0].minGrade;
  const title = { 'byu-check': `BYU hasn't checked ${n === 1 ? w.codes[0] : `${n} earlier classes`}`,
    'min-grade': w.needs && `Earn a ${grade} to take ${w.course}`, 'byu-waiting': 'Waiting to hear from BYU' }[w.kind];
  $('warn').replaceChildren(h(`button.warn${w.kind === 'byu-waiting' ? '.ok' : ''}`, { type: 'button', onclick: () => openSheet('warn', warningDetails(w, title)) },
    icon('triangle-alert'), h('span', {}, title), icon('chevron-right', 'go')));
}

function warningDetails(w, title) {
  const codes = (list) => h('ul.codes', {}, list.map((c) => h('li', {}, c)));
  const asked = (yes, list = w.codes) => () => { closeSheet(); change(() => path.setAsked(list, yes)); draw(); const b = $('warn').firstChild; if (b) b.focus({ preventScroll: true }); };
  if (w.kind === 'byu-check') {
    return h('section', {}, h('h2', {}, title),
      h('p', {}, 'Nobody can promise they\'ll count until BYU does. Asking is free, and BYU says it answers within three business days.'),
      codes(w.codes),
      h('div.acts', {}, link('Ask BYU to check', w.url, 'b.p'), button('I\'ve asked', asked(true))),
      h('p.fine', {}, 'From ', link('BYU transfer records', data.equivalencies._about.source, 'src'), '. See every class on ', link('Transfer Check', 'transfer.html', 'src'), '.'));
  }
  if (w.kind === 'byu-waiting') {
    return h('section', {}, h('h2', {}, title),
      h('p', {}, 'BYU says it answers within three business days. Until then, don\'t count on these classes.'),
      codes(w.codes),
      h('div.acts', {}, link('See Transfer Check', 'transfer.html', 'b.p'), button('I haven\'t asked yet', asked(false))));
  }
  return h('section', {}, h('h2', {}, `${w.course} depends on this semester`),
    h('p', {}, `You need ${w.needs.length === 1 ? 'this grade or better' : 'these grades or better'} before you can take ${w.title}. It's in your plan for ${w.semester}.`),
    codes(w.needs.map((x) => `${x.code}: ${x.minGrade}`)),
    h('div.acts', {}, link('Open my planner', 'planner.html', 'b.p')),
    h('p.fine', {}, 'From the ', link('BYU–Hawaii catalog', data.requirements.majors[profile.major].source, 'src'), '.'),
    w.waiting.length > 0 && h('div.foot', {}, h('span.from', {}, `Waiting to hear from BYU about ${w.waiting.length === 1 ? w.waiting[0] : `${w.waiting.length} classes`}.`),
      button('I haven\'t asked yet', asked(false, w.waiting), 'lk')));
}


/* ---------------------------------------------------------
   6. The next dates
   --------------------------------------------------------- */

const SHORT = { 'application-deadline': 'to apply to Marriott', 'application-opens': 'until applications open', 'byu-recruiting-season': 'to BYU recruiting',
  'byuh-career-fair': 'Career Fair', 'finance-recruiting': 'to finance recruiting', 'full-time-search': 'to your job search', 'internship-eligible': 'to internships' };

function drawDates() {
  const dates = path.comingUp();
  const [first] = dates;
  $('tile-up').hidden = !first;
  $('h-up').replaceChildren();
  if (!first) return;
  const plain = !first.unit;     // "Now" or "Fall 2027", so "to …" doesn't fit
  $('tile-up').className = first.soon ? 'soon' : '';
  $('tile-up').replaceChildren(h('b', {}, [first.count, first.unit].filter(Boolean).join(' ')), h('span', {}, plain ? (first.id === 'byuh-career-fair' ? 'Career Fair' : first.title) : SHORT[first.id] || `to: ${first.title}`));
  $('h-up').append(h('section', { id: 'up' }, h('h2', {}, 'Coming up'), h('ul.up', {}, dates.map((d) => {
    const fold = h('div.fold', { inert: true }, h('div', {}, h('p', {}, d.text), d.type === 'official' && d.url ? link(siteName(d.url), d.url, 'src') : h('span.src', {}, 'Tip')));
    const b = h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => {
      const open = li.classList.toggle('open');
      b.setAttribute('aria-expanded', String(open));
      fold.inert = !open;
    } }, h(`span.t${d.soon ? '.soon' : ''}${d.unit ? '' : '.word'}`, {}, h('b', {}, d.count), d.unit), h('span', {}, h('strong', {}, d.title), h('small', {}, d.dateLabel)), icon('chevron-down'));
    const li = h('li', {}, b, fold);
    return li;
  }))));
}


/* ---------------------------------------------------------
   7. The graduation estimate
   --------------------------------------------------------- */

const MISSING = { major: ['your major', 'start.html'], classes: ['your classes', 'import.html'],
  transfer: ['your first semester at BYU', 'profile.html'], semesters: ['the semesters you\'ll attend', 'planner.html'] };
const LIVING = { onCampus: 'on-campus', offCampus: 'off-campus', family: 'living-with-family' };
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function drawGraduation() {
  const e = path.graduationEstimate(credits);
  const ready = !e.missing.length && !e.unknown;
  const tile = $('tile-grad');
  if (!ready) {
    const what = e.unknown ? null : MISSING[e.missing[0]];
    const { month, year } = profile.graduation;
    const goal = e.unknown && month && year ? `${MONTH[month - 1]} ${year}` : '';
    tile.replaceChildren(h('b', {}, goal ? goal.replace(/^(\w{3})\w{2,}/, (m, a) => (m.length > 5 ? `${a}.` : m)) : 'Graduation'), h('span', {}, goal ? 'your goal' : what ? `Add ${what[0]} to see it` : 'No estimate yet'));
    $('h-grad').replaceChildren(h('section.grad', { id: 'grad' }, h('h2', {}, goal ? 'Your graduation goal' : 'When you\'d graduate'),
      goal && h('p.when', {}, goal),
      h('p.sub', {}, e.unknown ? `${AdvisorProfile.creditsCompleted(profile)} credits finished so far. This app doesn't have BYU's official credit total yet, so it won't guess if you're on track. Ask BYU Marriott advisement to check.`
        : `Add ${and(e.missing.map((m) => MISSING[m][0]))} to see an estimate.`),
      h('div.acts', {}, e.unknown ? link('See my plan', 'planner.html') : link(`Add ${what[0]}`, what[1], 'b'))));
    return;
  }
  if (!$('rule')) {
    $('h-grad').replaceChildren(h('section.grad', { id: 'grad' }, h('h2', {}, 'You\'d graduate'),
      h('p.when', { id: 'when' }), h('p.sub', { id: 'sub' }),
      h('div.rule', { id: 'rule', role: 'img' }), h('ul.legend', { id: 'legend' }),
      h('div.load', {},
        h('label', { for: 'load' }, h('span', { id: 'load-label' }), h('output', { id: 'load-now', for: 'load' })),
        h('button', { type: 'button', 'aria-label': 'One credit fewer', onclick: () => setCredits(credits - 1) }, '−'),
        h('input', { type: 'range', id: 'load', min: 12, max: 18, oninput: (ev) => setCredits(Number(ev.target.value)) }),
        h('button', { type: 'button', 'aria-label': 'One credit more', onclick: () => setCredits(credits + 1) }, '+')),
      h('p.fine', { id: 'grad-fine' })));
    tile.replaceChildren(h('b', {}), h('span', {}, 'est. graduation'), h('span.mini', {}, h('i.d'), h('i.n'), h('i')));
  }
  drawEstimate(e);
}

function setCredits(n) {
  credits = Math.max(12, Math.min(18, n));
  drawEstimate(path.graduationEstimate(credits));
}

function drawEstimate(e) {
  const label = e.finish.label;
  const when = $('when');
  if (when.textContent !== label) {
    const changed = when.textContent;
    when.replaceChildren(h('span', {}, label));
    if (changed && !calm.matches) when.firstChild.animate([{ transform: 'translateY(12px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: EASE });
  }

  // Against the student's goal, if there is one
  const notAdded = e.notAdded ? [` ${e.notAdded} isn't counted yet. `, link('Add those classes', 'profile.html', 'src')] : [];
  const n = Math.abs(e.difference);
  const many = n === 1 ? 'One semester' : `${word(n)} semesters`;
  const hundred = (x) => `$${(Math.round(x / 100) * 100).toLocaleString('en-US')}`;
  const [low, high] = (e.cost || [0, 0]).map(hundred);
  const cost = low === high ? low : `${low} to ${high}`;
  const if_ = e.transferring && !path.whereAmI().atByu ? ', if every credit transfers' : profile.path === 'unsure' || !profile.path ? ', if you stay at BYU–Hawaii' : '';
  const noGoal = e.difference === null;
  $('sub').className = noGoal ? 'sub' : e.difference > 0 ? 'sub late' : 'sub ok';
  if (noGoal) {
    $('sub').replaceChildren(if_ ? `${if_.replace(', if', 'This assumes')}. ` : '', link('Add your graduation goal', 'profile.html', 'src'), ' to compare.',
      ...notAdded);
  } else $('sub').replaceChildren(h('b', {}, n ? `${many} ${e.difference > 0 ? 'later' : 'sooner'} than your goal` : 'Right on your goal'),
    `${if_}.${n && e.cost ? ` ${e.difference > 0 ? 'Adds' : 'Saves'} about ${cost}.` : ''}`,
    ...notAdded);

  // One line for each credit, grouped by semester
  const groups = e.segments.map((s) => ({ kind: s.kind, n: Math.round(s.credits) })).filter((s) => s.n > 0);
  drawRuler(groups);
  const sum = (kind) => e.segments.filter((s) => s.kind === kind).reduce((t, s) => t + s.credits, 0);
  const legend = [['done', sum('done'), 'finished'], ['waiting', sum('waiting'), 'waiting for grades'], ['now', sum('now'), 'this semester'],
    ['next', sum('next'), e.next ? `in ${e.next.label.split(' ')[0]}` : ''], ['later', e.toGo, 'to go']].filter(([, q]) => q > 0);
  $('legend').replaceChildren(...legend.map(([kind, q, text]) => h('li', {}, h(`b.${kind}`, {}, String(q)), ` ${text}`)));
  $('rule').setAttribute('aria-label', `${e.total} credits: ${legend.map(([, q, text]) => `${q} ${text}`).join(', ')}`);

  // The slider
  const started = path.whereAmI().atByu;
  $('load-label').textContent = started ? 'Credits each semester' : e.transferring ? 'Credits each semester after you transfer'
    : e.next ? `Credits each semester after ${e.next.label.split(' ')[0]}` : 'Credits each semester';
  $('load-now').textContent = credits;
  const slider = $('load');
  slider.value = credits;
  slider.style.setProperty('--v', `${(credits - 12) / 6 * 100}%`);
  slider.setAttribute('aria-valuetext', `${credits} credits, graduate ${label}`);

  const costs = profile.costSettings;
  const source = e.transferring ? (data.marriott.graduation || {}).source : data.requirements.university.source;
  $('grad-fine').replaceChildren(...['An estimate from ', source ? link(`${e.total} total credits`, source, 'src') : `${e.total} total credits`,
    noGoal ? '. ' : ` and ${DataFiles.year.replace('-', '–')} costs (${costs.tuitionRate === 'nonMember' ? 'non-member' : 'member'} tuition, ${LIVING[costs.living] || 'on-campus'}). `,
    ...(e.limited ? [`Spring counts ${data.requirements.creditLimits.perTerm.S} credits at most, `, link('BYU–Hawaii\'s limit', data.requirements.creditLimits.source, 'src'), ' without your program dean\'s approval. '] : []),
    e.heldByPlan ? 'Your class order sets this date, so more credits may not move it. ' : 'Your major\'s class order can change it. ',
    'Moving this doesn\'t change your plan.']);

  // The small box on phones
  const [b, assumes, mini] = $('tile-grad').children;
  b.textContent = label.replace('December', 'Dec.');
  assumes.textContent = noGoal && !e.transferring && if_ ? 'est. if you stay' : 'est. graduation';
  const have = sum('waiting') + sum('now') + sum('next');
  [sum('done'), have, e.toGo].forEach((q, i) => { mini.children[i].style.flex = `${q} 0 0`; });
}

function drawRuler(groups = drawRuler.last) {
  const rule = $('rule');
  if (!rule || !groups) return;
  drawRuler.last = groups;
  const total = groups.reduce((n, g) => n + g.n, 0);
  while (rule.children.length < total) rule.append(h('i'));
  while (rule.children.length > total) rule.lastChild.remove();
  const width = rule.clientWidth;
  if (!width) return;       // hidden on phones until it's opened
  const gap = 6;
  const step = (width - gap * (groups.length - 1)) / total;
  let i = 0;
  let x = 0;
  groups.forEach((g) => {
    for (let j = 0; j < g.n; j++, i++, x += step) {
      rule.children[i].className = g.kind;
      rule.children[i].style.transform = `translateX(${x.toFixed(2)}px)`;
    }
    x += gap;
  });
}


/* ---------------------------------------------------------
   8. Pop-ups: details, Ask and More
   --------------------------------------------------------- */

let sheetFrom = null;   // 'up', 'grad' or 'warn'

function openSheet(name, content = $(name)) {
  if (!content || $('sheet').open) return;
  sheetFrom = name;
  $('slot').replaceChildren(content);
  content.querySelector('h2').id = 'sheet-title';
  $('sheet').showModal();
  drawRuler();
}
// The dates and the estimate are one copy each: they go back to the page, where laptops show them.
function putBack() {
  const content = $('slot').firstElementChild;
  if (!content) return;
  content.querySelector('h2').removeAttribute('id');
  if (sheetFrom === 'warn') content.remove(); else $(`h-${sheetFrom}`).replaceChildren(content);
  const from = sheetFrom === 'warn' ? $('warn').firstChild : $(`tile-${sheetFrom}`);
  if (from) from.focus({ preventScroll: true });
  drawRuler();
}
function closeSheet() { if ($('sheet').open) $('sheet').close(); putBack(); }

function openAsk() {
  const ask = makeAsk();
  $('questions').replaceChildren(...ask.examples.slice(0, 3).map((q) => h('li', {}, h('button', { type: 'button', onclick: () => { $('question').value = q; $('question').focus(); } }, q))));
  $('ask-status').textContent = '';
  $('ask-text').hidden = true;
  $('chats').hidden = true;
  $('ask').showModal();
}
async function copyQuestion(event) {
  event.preventDefault();
  const question = $('question').value.trim();
  if (!question) { $('ask-status').textContent = 'Type a question first, or tap one above.'; $('question').focus(); return; }
  const copied = await copyForAI(makeAsk().build(question), $('ask-text'));
  $('ask-status').textContent = copied ? 'Copied. Open a free AI chat and paste.' : 'Couldn\'t copy automatically. Press and hold the text below to copy it.';
  $('chats').hidden = false;
}


/* ---------------------------------------------------------
   9. Draw the page
   --------------------------------------------------------- */

function frame() {
  $('app').append(
    h('header.top', {}, h('p', { id: 'hello' }), h('h1', { id: 'headline', tabindex: -1, 'aria-live': 'polite' })),
    h('div.col', {},
      h('section', { 'aria-label': 'This week' }, h('ul.deck', { id: 'deck' }), h('ul.away', { id: 'away' }),
        h('button.lk.more', { type: 'button', id: 'one-more', hidden: true, onclick: () => { session.oneMore = true; remember(); const { toDo } = steps(); openKey = toDo[0] ? toDo[0].key : null; restack(draw); } }, 'Show me one more')),
      h('div', { id: 'warn' }),
      h('div.tiles', {}, h('button', { type: 'button', id: 'tile-up', onclick: () => openSheet('up') }), h('button', { type: 'button', id: 'tile-grad', onclick: () => openSheet('grad') })),
      h('div.panel', { id: 'h-up' })),
    h('div.col', {}, h('div.panel', { id: 'h-grad' })));
}

function draw() {
  const name = (profile.name || '').trim().split(/\s+/)[0];
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  $('hello').textContent = `${name ? `Hi, ${name}.` : 'Hi.'} It's ${date}.`;
  drawMenu(profile);
  drawDeck();
  drawWarning();
  drawDates();
  drawGraduation();
  remember();
}

// The saved plan is there but can't be read. Nothing is saved over it.
function showOnly(id) { ['welcome', 'halfway', 'problem', 'app'].forEach((x) => { $(x).hidden = x !== id; }); }
function problem(title, text, label, href) {
  $('problem-title').textContent = title;
  $('problem-text').textContent = text;
  $('problem-link').textContent = label;
  $('problem-link').href = href;
  $('ask-open').hidden = true;
  showOnly('problem');
}
const cantRead = () => problem('We couldn\'t read your saved plan', 'It\'s still on this device, and nothing here will change it. If you saved a backup file, you can bring your plan back from it.', 'Restore my plan', 'profile.html#backup');

// Just loaded the sample student: start at the heading.
function openAtTop() {
  try {
    if (!sessionStorage.getItem('openAtTop')) return;
    sessionStorage.removeItem('openAtTop');
  } catch { return; }
  scrollTo(0, 0);
  $('headline').focus({ preventScroll: true });
  // The browser can still jump back to the old spot until the page has fully loaded.
  const done = () => setTimeout(() => { history.scrollRestoration = 'auto'; }, 500);
  if (document.readyState === 'complete') done(); else addEventListener('load', done, { once: true });
}

function start() {
  if (AdvisorProfile.damaged()) { cantRead(); return; }
  $('ask-open').hidden = false;
  try {
    closeSheet();
    build();
    if (!AdvisorProfile.isStarted(profile)) { showOnly('welcome'); return; }
    const answered = FirstVisit.unfinished();
    if (answered) {
      const questions = FirstVisit.questions();
      $('halfway-next').textContent = `Question ${questions.findIndex((q) => !answered.includes(q)) + 1 || questions.length} of ${questions.length} is next. `;
      showOnly('halfway');
      return;
    }
    if (!$('deck')) frame();
    const { toDo } = steps();
    if (!toDo.some((i) => i.key === openKey)) openKey = toDo[0] ? toDo[0].key : null;
    showOnly('app');
    draw();
    openAtTop();
  } catch (error) {
    console.error(error);
    cantRead();
  }
}

$('halfway-skip').addEventListener('click', () => { FirstVisit.end(); start(); $('headline').focus({ preventScroll: true }); });
$('ask-open').addEventListener('click', openAsk);   // nav.js opens and closes the other pop-ups
$('sheet').addEventListener('close', putBack);
$('ask-form').addEventListener('submit', copyQuestion);
document.querySelectorAll('[data-school]').forEach((e) => { e.textContent = DataFiles.schools[e.dataset.school]; });

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });
Promise.all([DataFiles.byuhRequirements, DataFiles.byuTransfer, DataFiles.byuMarriott, DataFiles.careerTimeline, DataFiles.recruitingRadar, DataFiles.semesterCosts].map(getJSON))
  .then(([requirements, equivalencies, marriott, career, radarData, costData]) => {
    data = { requirements, equivalencies, marriott, career, radarData, costData };
    start();
    // Changed on another page or tab, or left open since yesterday
    addEventListener('pageshow', (e) => { if (e.persisted) start(); });
    addEventListener('storage', (e) => { if (e.key === AdvisorProfile.STORAGE_KEY || e.key === null) start(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && today !== AdvisorProfile.dayKey(new Date())) start(); });
    let timer;
    addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => { if (wide.matches && sheetFrom !== 'warn') closeSheet(); drawRuler(); }, 80); });
  })
  .catch(() => problem('My Path couldn\'t load', 'Check your connection and try again. Your plan is safe on this device.', 'Try again', 'index.html'));
