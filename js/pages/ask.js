/* =========================================================
   Ask the Advisor page
   The student chooses a question and what to share, then copies one
   block of text into a free AI chat. ask-engine.js builds the text.
   Nothing is sent anywhere: the student copies and pastes it.
   The student's name is never included.
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let planner;
let ask;   // from ask-engine.js

/* ---------------------------------------------------------
   1. The text to copy
   --------------------------------------------------------- */

function chosen() {
  return Object.fromEntries(ask.parts.map((s) => { const box = $('share-' + s.id); return [s.id, box.checked && !box.disabled]; }));
}
const buildText = () => ask.build($('question').value, chosen());

function update() {
  $('preview').value = buildText();
  $('copy-status').textContent = '';
}
function updateShares() {
  const { classes, grades } = ask.shares(chosen());
  $('includes').textContent = grades ? 'Includes your classes and grades.' : classes ? 'Includes your classes, but no grades.' : 'Doesn\'t include any classes or grades.';
  update();
}


/* ---------------------------------------------------------
   2. Set up the page
   --------------------------------------------------------- */

function setup() {
  // Example questions fill the question box. Two show; the rest are one tap away.
  ask.examples.forEach((q, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-secondary btn-small';
    b.textContent = q;
    b.addEventListener('click', () => { $('question').value = q; update(); $('question').focus(); });
    $(i < 2 ? 'examples' : 'examples-more').append(b);
  });
  $('more-examples').hidden = ask.examples.length <= 2;

  // Share checkboxes (on unless marked off). The plan needs a major.
  ask.parts.forEach((s) => {
    const label = document.createElement('label');
    label.className = 'check';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = 'share-' + s.id;
    box.checked = !s.off;
    if (s.needsMajor && !planner) box.disabled = true;
    box.addEventListener('change', updateShares);
    label.append(box, ' ' + s.label);
    $('share').append(label);
  });
  $('setup-note').hidden = Boolean(planner);

  $('question').addEventListener('input', update);
  $('copy').addEventListener('click', copy);
  $('change-share').addEventListener('click', () => {
    $('share-fold').open = true;
    $('share-fold').scrollIntoView({ block: 'center' });
    $('share').querySelector('input').focus({ preventScroll: true });
  });
  updateShares();
}

async function copy() {
  if (!$('question').value.trim()) {
    $('copy-status').textContent = 'Type a question or tap an example first.';
    $('question').focus();
    return;
  }
  const copied = await copyForAI(buildText(), $('preview'));
  $('copy-status').textContent = copied ? 'Copied. Now paste it into an AI chat.'
    : 'Couldn\'t copy automatically. The text to copy is selected: copy it with your keyboard or long-press.';
  if (copied) showChats();
}

// The next step is the AI chats: scroll just enough to show them above the menu.
function showChats() {
  $('copy').focus({ preventScroll: true });
  const menu = document.querySelector('.dock').getBoundingClientRect();
  const bottom = menu.top > innerHeight / 2 ? menu.top : innerHeight;   // on laptops the menu is on the side
  const hidden = document.querySelector('.ai-links').getBoundingClientRect().bottom + 12 - bottom;
  const room = $('copy-status').getBoundingClientRect().top - 12;       // "Copied" stays on screen too
  if (hidden > 0) scrollBy({ top: Math.min(hidden, room), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}


/* ---------------------------------------------------------
   3. Start: load the data, then set up
   --------------------------------------------------------- */

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

Promise.all([
  getJSON(DataFiles.byuhRequirements),
  getJSON(DataFiles.byuTransfer),
  getJSON(DataFiles.byuMarriott),
  getJSON(DataFiles.careerTimeline)
])
  .then(([req, eq, mar, car]) => {
    const data = { requirements: req, equivalencies: eq, marriott: mar, career: car };
    if (req.majors[profile.major]) planner = createPlanner(profile, req, { transferValue: transferValue(profile, data) });
    ask = createAskText(profile, { ...data, planner, transfer: createTransferCheck(profile, { ...data, planner }),
      timeline: createCareerTimeline(profile, { ...data, planner: planner || createPlanner(profile, req) }) });
    $('ask').hidden = false;
    setup();
  })
  .catch(() => { $('load-error').hidden = false; });
