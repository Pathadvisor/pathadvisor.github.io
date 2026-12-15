/* =========================================================
   Ask the Advisor page
   Builds one block of text the student copies into a free AI chat:
   the rules the AI must follow, the student's question, and the
   student's own information from the other pages. It uses the same
   engines as those pages, so the facts always match what they show.
   Nothing is sent anywhere: the student copies and pastes it.
   The student's name is never included.
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let requirements, equivalencies, marriott, career, planner, transfer, timeline;

const EXAMPLES = [
  ...(!AdvisorProfile.isTransferring(profile) ? ['Am I on track to graduate on time?'] : [
    'Which of my classes will count at BYU, and which should I check on?',
    'Am I on track to apply to my BYU Marriott program on time?'
  ]),
  'What should I do this semester to get ready for internships?',
  'Which classes should I focus on next semester, and why?'
];

// What the student can choose to share. needsMajor: needs a semester plan.
const SHARE = [
  { id: 'profile', label: 'Goals profile' },
  { id: 'taken', label: 'Classes taken' },
  { id: 'plan', label: 'Semester plan', needsMajor: true },
  // Off to start with for students who are staying.
  { id: 'transfer', label: 'Transfer Check', off: AdvisorProfile.isStaying(profile) },
  { id: 'career', label: 'Career timeline' }
];

const STATUS_WORD = { counts: 'Counts', maybe: 'Maybe', no: 'Doesn\'t count' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];


/* ---------------------------------------------------------
   1. Each part of the copied text
   --------------------------------------------------------- */

const RULES = [
  'Official catalogs and BYU\'s transfer records decide what counts. Never guess whether a class transfers or fills a requirement. Use only the transfer results below.',
  'If the answer isn\'t in the information below, say so plainly and tell me to confirm with my BYU–Hawaii academic advisor (or BYU Marriott advisement for BYU questions). Don\'t fill gaps from memory.',
  'Say which part of the information below your answer is based on.',
  'The plan and dates below are estimates from a planning app, not official decisions.',
  'Use plain language and keep the answer short.'
];

function profilePart() {
  const lines = [];
  const major = profile.major
    ? profile.major + (profile.major === 'Business Management' && profile.concentration ? ` (${profile.concentration} concentration)` : '')
    : 'Not chosen yet';
  lines.push(`School now: ${profile.currentSchool || 'BYU–Hawaii'}`);
  lines.push(`Major: ${major}`);
  const transferTerm = timeline.keyDates().transfer;
  const moving = AdvisorProfile.isTransferring(profile);
  if (AdvisorProfile.isStaying(profile)) lines.push('I plan to stay at BYU–Hawaii and graduate there (not transferring)');
  else if (!moving) lines.push('I haven\'t decided yet whether to stay at BYU–Hawaii or transfer to BYU in Provo');
  else lines.push(`Transfer school: ${profile.transferSchool || 'Not set'}; first semester there: ${transferTerm ? transferTerm.label : 'not chosen yet'}`);
  if (profile.major && moving) lines.push(`BYU program I'm aiming for: ${AdvisorProfile.byuProgram(profile)} (BYU Marriott School of Business)`);
  lines.push(`Career goal: ${profile.careerGoal || 'Not set'}`);
  const g = profile.graduation;
  lines.push(`Expected graduation: ${g.month && g.year ? `${MONTHS[g.month - 1]} ${g.year}` : 'Not set'}`);
  lines.push(`Credits completed: ${AdvisorProfile.creditsCompleted(profile)}`);
  return section('ABOUT ME', lines);
}

function takenPart() {
  const lines = profile.classesTaken.map((c) =>
    `${c.code} ${c.name}: ${c.credits} credits, grade ${c.grade || 'not entered'}, ${c.semester || 'semester not entered'}`);
  return section('CLASSES I\'VE TAKEN', lines.length ? lines : ['None entered yet']);
}

function planPart() {
  const { semesters, notes, unplaced, leftAtTransfer } = planner.buildPlan();
  const lines = semesters.map((s) =>
    `${planner.termName(s.term)} ${s.year} (${s.credits} credits): ` +
    s.courses.map((c) => `${c.code} ${c.title}${c.retake ? ' (retake)' : ''}`).join('; '));
  if (!lines.length) lines.push(leftAtTransfer.length ? 'No BYU–Hawaii semesters left before I transfer.' : 'No classes left to plan.');
  const transferTerm = planner.transferTerm();
  if (transferTerm) lines.push(`The plan stops before ${transferTerm.label}, when I start at BYU, and puts classes that count at BYU first (based on BYU's transfer records).`);
  const flags = [...notes, ...unplaced.map((n) => `${n.code} couldn't be placed in the plan.`)];
  if (leftAtTransfer.length) {
    flags.push(`These BYU–Hawaii requirements don't fit before I transfer, so I'll meet them under BYU's rules instead: ${leftAtTransfer.map((n) => n.code).join(', ')}.`);
  }
  const text = section('MY BYU–HAWAII SEMESTER PLAN (estimate from the app\'s planner, using the BYU–Hawaii catalog)', lines);
  return flags.length ? text + '\n' + section('Things the planner says to check', flags) : text;
}

function transferPart() {
  const fmt = (i) => {
    const when = i.when ? transfer.termLabel(i.when) : 'semester not entered';
    const extra = i.source === 'taken' ? `${when}, grade ${i.grade || 'not entered'}` : `planned ${when}`;
    return `${i.code} (${extra}): ${STATUS_WORD[i.result.status]}. ${i.result.headline}. ${i.result.detail || ''}`.trim();
  };
  const taken = transfer.takenItems();
  const planned = transfer.plannedItems();
  const parts = [
    section(`TRANSFER CHECK (from BYU's Transfer Equivalency records, retrieved ${equivalencies._about.retrieved}). "Maybe" means BYU hasn't decided: don't guess.`, []),
    section('My classes taken', taken.length ? taken.map(fmt) : ['None entered yet'])
  ];
  if (planned.length) parts.push(section('My planned classes', planned.map(fmt)));

  if (profile.major) {
    const name = AdvisorProfile.byuProgram(profile);
    const program = marriott.programs[name];
    const all = [...taken, ...planned];
    const row = (p) => { const s = transfer.prereqStatus(p, all); return `${s.label}: ${s.badge}. ${s.headline}. ${s.detail}`; };
    const lines = program.required.map(row);
    if (program.chooseCredits) {
      lines.push(`Plus ${program.chooseCredits.credits} credits from:`);
      program.chooseCredits.from.forEach((p) => lines.push('  ' + row(p)));
    }
    parts.push(section(`BYU Marriott ${name} admission prerequisites (retrieved ${marriott._about.retrieved})`, lines));
    parts.push(section('BYU Marriott rules for transfer students', marriott.rules));
  }
  return parts.join('\n');
}

function careerPart() {
  const dates = timeline.keyDates();
  const steps = timeline.buildSteps(dates).filter((s) => s.type === 'official');
  const lines = steps.map((s) => `${s.at.label}: ${s.title}. ${s.text}`);
  if (!dates.transfer && AdvisorProfile.isTransferring(profile)) lines.push('(I haven\'t chosen my first semester at BYU yet, so BYU Marriott application dates aren\'t included.)');
  return section(`MY CAREER TIMELINE (official steps from BYU–Hawaii and BYU pages, retrieved ${career._about.retrieved}; dates are estimates)`, lines);
}

function sourcesPart(chosen) {
  const urls = new Set();
  if (chosen.plan || chosen.taken) {
    // Catalog pages for the student's own major plus the university-wide ones.
    const majorKey = { Accounting: 'accounting', 'Business Management': 'businessManagement' }[profile.major];
    [majorKey, 'university', 'religion'].forEach((k) => { if (requirements._about.sources[k]) urls.add(requirements._about.sources[k]); });
  }
  if (chosen.transfer) {
    urls.add(equivalencies._about.source);
    Object.values(marriott._about.sources).forEach((u) => urls.add(u));
  }
  if (chosen.career) {
    const dates = timeline.keyDates();
    timeline.buildSteps(dates).forEach((s) => { if (s.url) urls.add(s.url); });
  }
  return urls.size ? section('OFFICIAL SOURCES (check these for anything important)', [...urls]) : '';
}

function section(title, lines) {
  return [title, ...lines.map((l) => (l.startsWith('  ') ? l : '- ' + l))].join('\n');
}


/* ---------------------------------------------------------
   2. Put it together
   --------------------------------------------------------- */

function chosenParts() {
  const chosen = {};
  SHARE.forEach((s) => { const box = $('share-' + s.id); chosen[s.id] = box.checked && !box.disabled; });
  return chosen;
}

function buildText() {
  const chosen = chosenParts();
  const question = $('question').value.trim() || '(Type your question here.)';
  const parts = [
    'I\'m a college student at BYU–Hawaii using a planning app. Please answer my question using the information below.',
    section('RULES FOR YOUR ANSWER', RULES),
    'MY QUESTION\n' + question
  ];
  if (chosen.profile) parts.push(profilePart());
  if (chosen.taken) parts.push(takenPart());
  if (chosen.plan) parts.push(planPart());
  if (chosen.transfer) parts.push(transferPart());
  if (chosen.career) parts.push(careerPart());
  const sources = sourcesPart(chosen);
  if (sources) parts.push(sources);
  return parts.join('\n\n');
}

function update() {
  $('preview').value = buildText();
  $('copy-status').textContent = '';
}


/* ---------------------------------------------------------
   3. Set up the page
   --------------------------------------------------------- */

function setup() {
  // Example questions fill the question box.
  EXAMPLES.forEach((q) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-secondary btn-small';
    b.textContent = q;
    b.addEventListener('click', () => { $('question').value = q; update(); $('question').focus(); });
    $('examples').append(b);
  });

  // Share checkboxes (on unless marked off). The plan needs a major.
  SHARE.forEach((s) => {
    const label = document.createElement('label');
    label.className = 'check';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = 'share-' + s.id;
    box.checked = !s.off;
    if (s.needsMajor && !planner) box.disabled = true;
    box.addEventListener('change', update);
    label.append(box, ' ' + s.label);
    $('share').append(label);
  });
  if (!planner) {
    const p = document.createElement('p');
    p.className = 'hint';
    p.append('Pick your major on your ');
    const a = document.createElement('a');
    a.href = 'index.html';
    a.textContent = 'Goals Profile';
    p.append(a, ' to include a semester plan.');
    $('setup-note').append(p);
  }

  $('question').addEventListener('input', update);
  $('copy').addEventListener('click', copy);
  update();
}

async function copy() {
  if (!$('question').value.trim()) {
    $('copy-status').textContent = 'Type a question first.';
    $('question').focus();
    return;
  }
  const text = buildText();
  $('preview').value = text;
  const done = 'Copied. Now open an AI chat below and paste.';
  try {
    await navigator.clipboard.writeText(text);
    $('copy-status').textContent = done;
    return;
  } catch { /* try the older way below */ }

  // Older way: select the preview text and copy it. If even that is blocked,
  // the text stays selected so the student can copy it by hand.
  $('preview').focus();
  $('preview').select();
  let copied = false;
  try { copied = document.execCommand('copy'); } catch { copied = false; }
  $('copy-status').textContent = copied ? done
    : 'Couldn\'t copy automatically. The text below is selected: copy it with your keyboard or long-press.';
}


/* ---------------------------------------------------------
   4. Start: load the data, then set up
   --------------------------------------------------------- */

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

Promise.all([
  getJSON(DataFiles.byuhRequirements),
  getJSON(DataFiles.byuTransfer),
  getJSON(DataFiles.byuMarriott),
  getJSON(DataFiles.careerTimeline)
])
  .then(([req, eq, mar, car]) => {
    requirements = req;
    equivalencies = eq;
    marriott = mar;
    career = car;
    if (requirements.majors[profile.major]) {
      planner = createPlanner(profile, requirements, { transferValue: transferValue(profile, { equivalencies, marriott }) });
    }
    transfer = createTransferCheck(profile, { equivalencies, marriott, planner });
    timeline = createCareerTimeline(profile, { career, marriott, planner: planner || createPlanner(profile, requirements) });
    $('ask').hidden = false;
    setup();
  })
  .catch(() => { $('load-error').hidden = false; });
