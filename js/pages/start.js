/* =========================================================
   The first visit: a few questions, answered by tapping
   start-engine.js decides which majors and classes to offer and
   keeps every saved class safe. This file shows one question at
   a time and saves each answer as it's tapped.
   Each question has its own address (#q1, #q2, …), so the
   phone's Back button goes to the one before.
   ========================================================= */

const $ = (id) => document.getElementById(id);
const { from: HERE, to: BYU } = DataFiles.schools;

function make(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children.filter((c) => c !== null && c !== undefined));
  return e;
}

/* ---------------------------------------------------------
   1. Who these questions are for
   --------------------------------------------------------- */

// Anyone with a saved plan goes to My Path, and a plan that can't be read is left alone.
const belongsHere = () => !AdvisorProfile.damaged()
  && Boolean(!FirstVisit.hasPlan(AdvisorProfile.load()) || FirstVisit.unfinished() || FirstVisit.justDone());

/* ---------------------------------------------------------
   2. The answers
   --------------------------------------------------------- */

let start;                 // start-engine.js, once the data has loaded
let requirements;
let questions;             // the ones to ask today
let at = 0;
const now = AdvisorProfile.currentSemester();

const plan = () => AdvisorProfile.load();   // always the newest copy, even if another page changed it
function answered() {
  const p = plan();
  return (FirstVisit.justDone() || FirstVisit.unfinished() || []).filter((key) => (key !== 'major' || p.major) && (key !== 'path' || p.path));
}

// Save one change. The marker goes first, so a new plan is never mistaken for a finished one.
function save(change, list = answered()) {
  try {
    FirstVisit.save(list);
    const p = plan();
    change(p);
    AdvisorProfile.save(p);
    return true;
  } catch {
    const note = $('save-problem');
    note.hidden = false;
    note.scrollIntoView({ block: 'nearest' });
    return false;
  }
}

// Answer the question on screen, then go to the next one without an answer.
function answer(change, reask = []) {
  const list = [...new Set([...answered(), questions[at]])].filter((key) => !reask.includes(key));
  if (!save(change, list)) return;
  const next = questions.findIndex((key) => !list.includes(key));
  if (next >= 0) { location.hash = `q${next + 1}`; return; }
  if (at < questions.length - 1) { location.hash = `q${questions.length}`; return; }
  FirstVisit.end(list);
  location.href = 'index.html';
}

/* ---------------------------------------------------------
   3. The questions
   --------------------------------------------------------- */

function option(label, chosen, pick, small = false) {
  const b = make('button', { type: 'button', className: small ? 'opt small' : 'opt', onclick: pick }, label);
  b.setAttribute('aria-pressed', String(chosen));
  return b;
}
const options = (...children) => make('div', { className: 'opts' }, ...children);

const classes = (p, when) => p.classesTaken.filter((c) => (c.grade === 'In progress') === (when === 'now') && c.grade !== 'E');
const credits = (list) => list.reduce((sum, c) => sum + (Number(c.credits) || 0), 0);
const count = (n, word, several) => `${n} ${n === 1 ? word : several}`;
const MONTHS = { 4: 'April', 6: 'June', 12: 'December' };   // when each semester ends

const QUESTIONS = {
  major: {
    title: () => 'What are you studying?',
    said: (p) => p.concentration || p.major,
    body(p, done) {
      const names = Object.keys(requirements.majors).join(' and ');
      const note = make('p', { className: 'note', hidden: true, role: 'status' });
      return [options(
        ...start.majors().map((m) => option(m.label, done && p.major === m.major && p.concentration === m.concentration, () => {
          const same = p.major === m.major && p.concentration === m.concentration;
          answer((q) => { q.major = m.major; q.concentration = m.concentration; }, same ? [] : ['done', 'now']);   // the class lists change
        })),
        option('Something else', false, () => {
          note.hidden = false;
          note.replaceChildren(`We only have the official class rules for ${names} at ${HERE} so far, so we can't plan another major yet. `,
            make('a', { href: 'index.html' }, 'Go back'));
          note.scrollIntoView({ block: 'nearest' });
        })), note];
    }
  },
  path: {
    title: () => 'Where will you graduate?',
    said: (p) => ({ transfer: `Transferring to ${BYU}`, stay: `Staying at ${HERE}`, unsure: 'Not sure where yet' }[p.path]),
    body: (p, done) => [options(...[['stay', `Stay at ${HERE}`], ['transfer', `Transfer to ${BYU}`], ['unsure', 'Not sure yet']]
      .map(([path, label]) => option(label, done && p.path === path, () => {
        const sameQuestion = (p.path === 'transfer') === (path === 'transfer');
        answer((q) => AdvisorProfile.setPath(q, path, { school: BYU, term: q.transferTerm }), sameQuestion ? [] : ['when']);
      })))]
  },
  when: {
    title: (p) => (p.path === 'transfer' ? `When do you start at ${BYU}?` : 'When do you hope to graduate?'),
    said(p) {
      if (p.path === 'transfer') {
        const term = AdvisorProfile.byuTermOptions(p.transferTerm).find((o) => o.value === p.transferTerm);
        return term ? `Starting ${term.label}` : 'Not sure when yet';
      }
      const { month, year } = p.graduation;
      return month && year ? `Graduating ${MONTHS[month] || ''} ${year}`.replace('  ', ' ') : 'Not sure when yet';
    },
    body(p, done) {
      if (p.path === 'transfer') {
        const set = (value) => () => answer((q) => { q.transferTerm = value; });
        const terms = make('div', { className: 'opts two' }, ...AdvisorProfile.byuTermOptions('').slice(0, 8)
          .map((o) => option(o.label, done && p.transferTerm === o.value, set(o.value), true)));
        return [terms, option('Not sure yet', done && !p.transferTerm, set(''))];
      }
      const set = (month, year) => () => answer((q) => { q.graduation = { month, year }; });
      const today = new Date();
      const first = today.getFullYear();
      const ahead = (month, year) => year > first || month > today.getMonth();
      const rows = [0, 1, 2, 3, 4].map((i) => first + i).map((year) => {
        const row = make('div', {}, make('b', {}, String(year)), ...Object.keys(MONTHS).map((month) => {
          if (!ahead(Number(month), year)) return make('span');
          const b = option(MONTHS[month].replace('ember', '.'), done && p.graduation.month === month && p.graduation.year === String(year), set(month, String(year)), true);
          b.setAttribute('aria-label', `${MONTHS[month]} ${year}`);
          return b;
        }));
        return row;
      });
      return [make('div', { className: 'years' }, ...rows), option('Not sure yet', done && !p.graduation.month, set('', ''))];
    }
  },
  done: {
    many: true,
    title: () => 'Which classes have you finished?',
    hint: 'We\'ll treat them as passed until you add grades.',
    said: (p) => { const list = classes(p, 'done'); return list.length ? `${count(list.length, 'class', 'classes')} finished` : 'No finished classes yet'; },
    body: (p) => [classList(p, 'done'), make('p', { className: 'hint' }, 'From ',
      make('a', { href: requirements.majors[p.major].source, target: '_blank', rel: 'noopener' }, `the ${HERE} catalog`),
      '. Took something else? Add it later in your Goals Profile.')]
  },
  now: {
    many: true,
    title: () => `Taking any of these in ${now.label}?`,
    said: (p) => count(classes(p, 'now').length, 'class now', 'classes now'),
    body: (p) => [classList(p, 'now')]
  }
};

// The class list, in the catalog's groups. A class saved anywhere else shows, but can't be changed here.
function classList(p, when) {
  const others = start.others(p);
  const list = [...start.groups(p), ...(others.length ? [{ label: 'Also in your plan', open: true, codes: others }] : [])];
  return make('div', { className: 'pick' }, ...list.map((group) => {
    // "Now" leaves out finished classes. "Finished" leaves out classes added elsewhere that are still going.
    const codes = group.codes.filter((code) => {
      const s = start.status(p, code);
      return when === 'now' ? s.when !== 'done' : !(s.locked && s.when === 'now');
    });
    if (!codes.length) return null;
    const open = group.open || codes.some((code) => start.status(p, code).when === when);
    return make('details', { open }, make('summary', {}, group.label), ...codes.map((code) => {
      const s = start.status(p, code);
      const saved = p.classesTaken.find((c) => c.code === code);
      const title = (requirements.courses[code] || {}).title || (saved && saved.name) || '';
      const box = make('input', { type: 'checkbox', checked: s.when === when, disabled: s.locked });
      box.addEventListener('change', () => {
        const ok = save((q) => start.choose(q, code, box.checked ? when : '', now.label));
        if (!ok) box.checked = !box.checked;
        drawTray();
      });
      return make('label', { className: 'pick-row' }, box, make('span', {}, make('b', {}, code), ` ${title}`,
        s.locked ? make('small', {}, 'Already in your plan. Change it in your Goals Profile.') : null));
    }));
  }));
}

/* ---------------------------------------------------------
   4. Showing one question
   --------------------------------------------------------- */

function drawTray() {
  const key = questions[at];
  $('tray').hidden = !QUESTIONS[key].many;
  document.body.classList.toggle('has-tray', !$('tray').hidden);
  if ($('tray').hidden) return;
  const list = classes(plan(), key);
  $('tray-credits').textContent = list.length ? count(credits(list), 'credit', 'credits') : 'None yet';
  $('tray-classes').textContent = list.length ? count(list.length, 'class', 'classes') : 'That\'s fine too';
  $('tray-go').textContent = at === questions.length - 1 ? 'Show my path' : 'Next';
}
$('tray-go').addEventListener('click', () => answer((q) => {
  if (questions[at] === 'done') q.noClassesAsOf = classes(q, 'done').length ? '' : now.label;
}));

function draw({ first = false } = {}) {
  if (!belongsHere()) { location.replace('index.html'); return; }
  const p = plan();
  const list = answered();
  const open = questions.findIndex((key) => !list.includes(key));   // the furthest question they can be on
  const last = open < 0 ? questions.length - 1 : open;
  const asked = Number((/^#q(\d)$/.exec(location.hash) || [])[1]) - 1;
  at = asked >= 0 ? Math.min(asked, last) : last;
  if (at !== asked) history.replaceState(null, '', `#q${at + 1}`);

  const q = QUESTIONS[questions[at]];
  $('count').textContent = `Question ${at + 1} of ${questions.length}`;
  const answers = questions.slice(0, at).map((key, i) => make('section', { className: `step ${key}` },
    make('button', { type: 'button', className: 'hd', onclick: () => { location.hash = `q${i + 1}`; } },
      make('span', {}, QUESTIONS[key].said(p)), make('i', {}, 'Change'))));
  const title = make('h2', { id: 'question', tabIndex: -1 }, q.title(p));
  $('stack').replaceChildren(...answers, make('section', { className: `step open ${questions[at]}` },
    make('div', { className: 'ask-body' }, title, q.hint ? make('p', { className: 'hint' }, q.hint) : null, ...q.body(p, list.includes(questions[at])),
      make('p', { className: 'note', id: 'save-problem', role: 'alert', hidden: true }, 'Couldn\'t save that. Your browser may be blocking storage.'))));
  drawTray();
  if (!first) {
    title.focus({ preventScroll: true });
    scrollTo(0, 0);
  }
}

/* ---------------------------------------------------------
   5. Start
   --------------------------------------------------------- */

// After finishing, only Back (or a reload) opens the questions again. A new visit goes to My Path.
const newVisit = (performance.getEntriesByType('navigation')[0] || {}).type === 'navigate';
if (!belongsHere() || (newVisit && !FirstVisit.unfinished() && FirstVisit.hasPlan(AdvisorProfile.load()))) location.replace('index.html');
else {
  fetch(DataFiles.byuhRequirements).then((r) => { if (!r.ok) throw new Error(r.url); return r.json(); }).then((data) => {
    requirements = data;
    start = createStart(data);
    questions = FirstVisit.questions();
    draw({ first: true });
    addEventListener('hashchange', () => draw());
    addEventListener('pageshow', (e) => { if (e.persisted) draw(); });   // Back, after changing the plan on another page
  }).catch((error) => { console.error(error); $('problem').hidden = false; });
}
