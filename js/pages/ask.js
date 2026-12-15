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

function buildText() {
  const chosen = {};
  ask.parts.forEach((s) => { const box = $('share-' + s.id); chosen[s.id] = box.checked && !box.disabled; });
  return ask.build($('question').value, chosen);
}

function update() {
  $('preview').value = buildText();
  $('copy-status').textContent = '';
}


/* ---------------------------------------------------------
   2. Set up the page
   --------------------------------------------------------- */

function setup() {
  // Example questions fill the question box.
  ask.examples.forEach((q) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-secondary btn-small';
    b.textContent = q;
    b.addEventListener('click', () => { $('question').value = q; update(); $('question').focus(); });
    $('examples').append(b);
  });

  // Share checkboxes (on unless marked off). The plan needs a major.
  ask.parts.forEach((s) => {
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
    a.href = 'profile.html';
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
  $('copy-status').textContent = await copyForAI(buildText(), $('preview')) ? 'Copied. Now open an AI chat below and paste.'
    : 'Couldn\'t copy automatically. The text below is selected: copy it with your keyboard or long-press.';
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
