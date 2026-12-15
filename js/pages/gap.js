/* =========================================================
   Job Gap Finder page
   Finds common business skills in a pasted job posting
   (data/shared/job-skills.json) and checks each against the student's
   résumé, classes taken and planned classes.
   Uses: profile-store.js, planner-engine.js, transfer-engine.js.
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let skills, requirements, planner;

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

// Whole-word, case-insensitive match ("tax" matches "Tax returns", not "syntax").
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWord = (text, word) => new RegExp(`(^|[^a-z0-9])${escape(word)}($|[^a-z0-9])`, 'i').test(text);
const matches = (text, skill) => skill.keywords.some((k) => hasWord(text, k));


/* ---------------------------------------------------------
   1. What the student has done and plans to do
   --------------------------------------------------------- */

function background() {
  const NOT_DONE = ['In progress', 'E'];   // same rule as the Goals Profile's credits completed
  const taken = profile.classesTaken.filter((c) => !NOT_DONE.includes(c.grade));
  const inProgress = profile.classesTaken.filter((c) => c.grade === 'In progress');
  const planned = [];
  if (requirements.majors[profile.major]) {
    // Real catalog classes only (not placeholders like "Religion elective 1").
    planner.buildPlan().semesters.forEach((s) => s.courses.filter((c) => requirements.courses[c.code]).forEach((c) =>
      planned.push({ code: c.code, when: `${planner.termName(s.term)} ${s.year}` })));
  }
  const resumeItems = profile.resume.entries.map((e) => ({
    label: [e.title, e.org].filter(Boolean).join(', '),
    text: [e.title, e.org, ...e.bullets].join(' ')
  }));
  return { taken, inProgress, planned, resumeItems };
}

// Status of one skill: 'have' | 'planned' | 'gap', with the reason.
function checkSkill(skill, bg) {
  const evidence = [];
  bg.resumeItems.filter((r) => matches(r.text, skill)).forEach((r) => evidence.push(`Résumé: ${r.label}`));
  bg.taken.filter((c) => skill.courses.includes(c.code) || matches(c.name, skill))
    .forEach((c) => evidence.push(`Class: ${c.code} ${c.name}`));
  if (evidence.length) return { status: 'have', detail: evidence };

  const soon = [];
  bg.inProgress.filter((c) => skill.courses.includes(c.code) || matches(c.name, skill))
    .forEach((c) => soon.push(`${c.code} (in progress)`));
  bg.planned.filter((p) => skill.courses.includes(p.code)).forEach((p) => soon.push(`${p.code} in ${p.when}`));
  if (soon.length) return { status: 'planned', detail: soon };

  const detail = [];
  const done = new Set([...bg.taken, ...bg.inProgress].map((c) => c.code));
  const other = skill.courses.filter((code) => !done.has(code) && requirements.courses[code]);
  if (other.length) {
    detail.push(`Related BYU–Hawaii class${other.length > 1 ? 'es' : ''}: ` +
      other.map((code) => `${code} ${requirements.courses[code].title}`).join('; ') +
      '. Not in your plan, so ask your advisor whether it fits as an elective.');
  }
  detail.push(skill.idea);
  return { status: 'gap', detail };
}


/* ---------------------------------------------------------
   2. Requirements like GPA, experience and degree
   --------------------------------------------------------- */

function requirementNotes(text) {
  const notes = [];
  const gpa = text.match(/(\d\.\d{1,2})\s*(?:\/\s*4\.0{1,2}\s*)?(?:cumulative\s+|overall\s+|minimum\s+)?gpa/i) ||
              text.match(/gpa[^.\n]{0,40}?(\d\.\d{1,2})/i);
  if (gpa) {
    const need = Number(gpa[1]);
    const mine = Number(profile.resume.gpa);
    if (!profile.resume.gpa || Number.isNaN(mine)) {
      notes.push({ text: `Asks for a ${need.toFixed(1)} GPA. Add your GPA on the Résumé page to compare.` });
    } else {
      notes.push({ text: `Asks for a ${need.toFixed(1)} GPA. Yours is ${profile.resume.gpa}.`, ok: mine >= need, warn: mine < need });
    }
  }
  const years = text.match(/(\d+)\s*\+?\s*(?:-\s*\d+\s*)?(?:years?|yrs?)\s+(?:of\s+)?(?:[a-z-]+\s+){0,3}experience/i);
  if (years && Number(years[1]) > 0) {
    notes.push({ text: `Asks for ${years[1]}+ years of experience. If you're a student, look for an internship or entry-level version of this job, or ask Career Services whether to apply.`, warn: true });
  }
  const degree = text.match(/(bachelor'?s?|degree)[^.\n]{0,120}/i);
  if (degree) {
    const fields = ['accounting', 'finance', 'business', 'economics', 'marketing', 'supply chain', 'information systems', 'management']
      .filter((f) => hasWord(degree[0], f));
    if (fields.length) {
      const mine = `${profile.major} ${profile.concentration}`.toLowerCase();
      const fit = fields.some((f) => mine.includes(f));
      notes.push({ text: `Degree mentioned: ${fields.join(', ')}. Your major: ${profile.major || 'not set'}${profile.concentration ? ` (${profile.concentration})` : ''}.`, ok: fit });
    }
  }
  return notes;
}


/* ---------------------------------------------------------
   3. Show the results
   --------------------------------------------------------- */

const GROUPS = [
  { status: 'have', title: 'You have these', className: 'is-have' },
  { status: 'planned', title: 'In your plan', className: 'is-planned' },
  { status: 'gap', title: 'Gaps to work on', className: 'is-gap' }
];

let lastResults = null;

function compare() {
  const text = $('posting').value.trim();
  profile.jobPosting = text;
  try { AdvisorProfile.save(profile); } catch { /* still show results */ }

  $('results').hidden = false;
  const groups = $('groups');
  groups.innerHTML = '';
  $('requirements').innerHTML = '';

  if (text.length < 40) {
    $('match-summary').textContent = 'Paste the whole job posting first (at least a few sentences).';
    $('ai-section').hidden = true;
    $('gap').classList.add('one');
    return;
  }
  $('gap').classList.remove('one');   // real results: two columns on laptops

  const bg = background();
  const found = skills.skills.filter((s) => matches(text, s)).map((s) => ({ skill: s, ...checkSkill(s, bg) }));
  lastResults = { text, found, bg };

  if (!found.length) {
    $('match-summary').textContent = 'No skills from this app\'s list were found in the posting. Try Copy for AI below for a closer look.';
  } else {
    const have = found.filter((f) => f.status === 'have').length;
    const planned = found.filter((f) => f.status === 'planned').length;
    $('match-summary').textContent = `Found ${found.length} skill${found.length === 1 ? '' : 's'} in this posting: you have ${have}, ${planned} ${planned === 1 ? 'is' : 'are'} in your plan, and ${found.length - have - planned} ${found.length - have - planned === 1 ? 'is a gap' : 'are gaps'}.`;
  }

  const notes = requirementNotes(text);
  if (notes.length) {
    const box = el('div', 'notice');
    box.append(el('p', '', 'Requirements in the posting:'));
    const ul = el('ul');
    notes.forEach((n) => ul.append(el('li', n.warn ? 'is-warn' : '', (n.ok ? '✓ ' : n.warn ? '⚠ ' : '') + n.text)));
    box.append(ul);
    $('requirements').append(box);
  }

  GROUPS.forEach((g) => {
    const items = found.filter((f) => f.status === g.status);
    if (!items.length) return;
    groups.append(el('h3', 'gap-group-title', `${g.title} (${items.length})`));
    const ul = el('ul', 'check-list');
    items.forEach((f) => {
      const li = el('li', 'check-item gap-item ' + g.className);
      li.append(el('p', 'class-title', f.skill.label));
      f.detail.forEach((d) => li.append(el('p', 'check-detail', d)));
      ul.append(li);
    });
    groups.append(ul);
  });

  $('ai-section').hidden = false;
  $('copy-status').textContent = '';
}


/* ---------------------------------------------------------
   4. Copy for AI
   --------------------------------------------------------- */

function aiText() {
  const { text, found, bg } = lastResults;
  const lines = [
    'You are helping a college business student compare themselves with a job posting.',
    'Rules: Only use the facts below about the student. Don\'t invent experience. If something is unclear, say so.',
    'Don\'t guess whether classes transfer between schools.',
    '',
    'Please give: (1) their strongest matches, (2) the biggest gaps, (3) specific steps for the next few semesters, and (4) résumé bullets they could strengthen.',
    '',
    '--- STUDENT ---',
    `School: ${profile.currentSchool || 'BYU–Hawaii'}`,
    `Major: ${profile.major || 'not set'}${profile.concentration ? `, ${profile.concentration} concentration` : ''}`
  ];
  if (profile.graduation.month && profile.graduation.year) lines.push(`Expected graduation: ${profile.graduation.month}/${profile.graduation.year}`);
  if (profile.transferTerm) lines.push(`Plans to transfer to BYU (Provo), starting ${profile.transferTerm}`);
  if (profile.resume.gpa) lines.push(`GPA: ${profile.resume.gpa}`);
  if (bg.taken.length || bg.inProgress.length) {
    lines.push('Classes taken: ' + [...bg.taken, ...bg.inProgress].map((c) => `${c.code} ${c.name}${c.grade === 'In progress' ? ' (in progress)' : ''}`).join('; '));
  }
  if (bg.planned.length) lines.push('Planned classes: ' + bg.planned.map((p) => `${p.code} (${p.when})`).join('; '));
  if (profile.resume.entries.length) {
    lines.push('Résumé items:');
    profile.resume.entries.forEach((e) => {
      lines.push(`- ${[e.title, e.org].filter(Boolean).join(', ')}`);
      e.bullets.forEach((b) => lines.push(`  • ${b}`));
    });
  }
  if (found.length) {
    lines.push('', 'A keyword check found: ' + found.map((f) => `${f.skill.label} (${f.status === 'have' ? 'has' : f.status === 'planned' ? 'planned' : 'gap'})`).join('; '));
  }
  lines.push('', '--- JOB POSTING ---', text);
  return lines.join('\n');
}


/* ---------------------------------------------------------
   5. Start
   --------------------------------------------------------- */

function setup() {
  $('posting').value = profile.jobPosting || '';
  $('compare').addEventListener('click', compare);
  $('clear').addEventListener('click', () => {
    $('posting').value = '';
    profile.jobPosting = '';
    try { AdvisorProfile.save(profile); } catch { /* nothing to do */ }
    $('results').hidden = true;
    $('ai-section').hidden = true;
    $('gap').classList.add('one');
    $('posting').focus();
  });
  $('copy-ai').addEventListener('click', async () => {
    const text = aiText();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const area = el('textarea');
      area.value = text;
      document.body.append(area);
      area.select();
      ok = document.execCommand('copy');
      area.remove();
    }
    $('copy-status').textContent = ok ? 'Copied. Open an AI chat below, paste and send.' : 'Couldn\'t copy. Your browser blocked it.';
  });
  if (profile.jobPosting) compare();
}

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

Promise.all([
  getJSON(DataFiles.jobSkills),
  getJSON(DataFiles.byuhRequirements),
  getJSON(DataFiles.byuTransfer),
  getJSON(DataFiles.byuMarriott)
])
  .then(([sk, req, equivalencies, marriott]) => {
    skills = sk;
    requirements = req;
    planner = createPlanner(profile, requirements, { transferValue: transferValue(profile, { equivalencies, marriott }) });
    $('gap').hidden = false;
    setup();
  })
  .catch(() => { $('load-error').hidden = false; });
