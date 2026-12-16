/* =========================================================
   Goals Profile page
   - The saving/loading code lives in profile-store.js, which
     this page and the semester planner both use.
   ========================================================= */

/* ---------------------------------------------------------
   1. Page setup
   --------------------------------------------------------- */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

let profile = AdvisorProfile.load();
let editingId = null;   // id of the class being edited, or null when adding

const $ = (id) => document.getElementById(id);
const profileForm = $('profile-form');
const classForm = $('class-form');

// Fill the month and year dropdowns.
MONTHS.forEach((m, i) => $('gradMonth').add(new Option(m, String(i + 1))));
const thisYear = new Date().getFullYear();
for (let y = thisYear - 1; y <= thisYear + 8; y++) {
  $('gradYear').add(new Option(String(y), String(y)));
}

// Fill the "First semester at BYU" dropdown (upcoming BYU semesters).
AdvisorProfile.byuTermOptions(profile.transferTerm)
  .forEach((o) => $('transferTerm').add(new Option(o.label, o.value)));

// School names come from data-paths.js, so another school can be added there.
document.querySelectorAll('[data-school]').forEach((e) => { e.textContent = DataFiles.schools[e.dataset.school]; });

// First visit: start with the form, and leave out the zero.
const firstVisit = !AdvisorProfile.isStarted(profile);

// Were the goals still missing a major (and concentration) when the page opened?
const goalsReady = () => Boolean(profile.major && (profile.major !== 'Business Management' || profile.concentration));
const goalsWereReady = goalsReady();

// Put saved answers back into the form.
function fillProfileForm() {
  $('name').value = profile.name;
  $('major').value = profile.major;
  $('concentration').value = profile.concentration;
  showConcentration();
  if (profile.path) $(`path-${profile.path}`).checked = true;   // nothing is chosen until the student answers
  showTransferTerm();
  $('transferTerm').value = profile.transferTerm;
  $('careerGoal').value = profile.careerGoal;
  $('gradMonth').value = profile.graduation.month;
  $('gradYear').value = profile.graduation.year;
  renderGoalIdeas();
  showSeePath();
}


/* ---------------------------------------------------------
   3. Auto-save the "About you" answers as the student types
   --------------------------------------------------------- */

let statusTimer;
function showSaved(message = 'Saved') {
  const el = $('save-status');
  el.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { el.textContent = ''; }, 2500);
}

function persist(message) {
  try {
    AdvisorProfile.save(profile);
    showSaved(message);
  } catch {
    showSaved('Could not save. Your browser may be blocking storage.');
  }
}

profileForm.addEventListener('input', () => {
  profile.name = $('name').value.trim();
  profile.major = $('major').value;
  showConcentration();
  // Only Business Management has concentrations.
  profile.concentration = profile.major === 'Business Management' ? $('concentration').value : '';
  profile.transferTerm = $('transferTerm').value;
  profile.careerGoal = $('careerGoal').value.trim();
  profile.graduation = { month: $('gradMonth').value, year: $('gradYear').value };
  renderGoalIdeas();
  showSeePath();
  persist();
  if (!goalsWereReady && goalsReady()) $('goals-saved').hidden = false;
});

// "See my path", at the end of each part of the form. It also ends an unfinished first visit.
function showSeePath() {
  document.querySelectorAll('.see-path').forEach((box) => {
    box.querySelector('a').hidden = !profile.major;
    box.querySelector('p').hidden = Boolean(profile.major);
  });
}
document.querySelectorAll('.see-path a').forEach((a) => a.addEventListener('click', () => FirstVisit.end()));

// The Concentration dropdown only appears for Business Management.
function showConcentration() {
  $('concentration-field').hidden = $('major').value !== 'Business Management';
}

// Transfer, stay or not sure. Anything but transferring clears the first semester at BYU too, because the
// planner stops the BYU–Hawaii plan at that semester. It comes back if the
// student switches back before leaving the page.
let lastTransferTerm = '';
document.querySelectorAll('input[name="path"]').forEach((radio) => radio.addEventListener('change', () => {
  const moving = radio.value === 'transfer';
  if (profile.transferTerm) lastTransferTerm = profile.transferTerm;
  $('transferTerm').value = moving ? lastTransferTerm : '';
  AdvisorProfile.setPath(profile, radio.value, { school: DataFiles.schools.to, term: $('transferTerm').value });
  showTransferTerm();
  persist();
}));

// "First semester at BYU" only matters to students who transfer.
function showTransferTerm() {
  $('transferTerm-field').hidden = !$('path-transfer').checked;
}

// Career goal ideas: one tap, or type your own. They're the app's own ideas, not an official list.
const GOAL_IDEAS = {
  Accounting: ['Auditor', 'Tax accountant', 'Corporate accountant'],
  Finance: ['Financial analyst', 'Banker', 'Financial planner'],
  Marketing: ['Marketing manager', 'Sales', 'Market research'],
  'Supply Chain Management': ['Supply chain analyst', 'Buyer', 'Operations manager'],
  other: ['Manager', 'Start a business', 'Human resources']
};
function renderGoalIdeas() {
  const ideas = GOAL_IDEAS[profile.concentration || profile.major] || GOAL_IDEAS.other;
  $('goal-picks').replaceChildren(...ideas.map((idea) => {
    const button = makeButton(idea, idea, 'btn btn-secondary btn-small', () => {
      $('careerGoal').value = profile.careerGoal === idea ? '' : idea;   // a second tap clears it
      profile.careerGoal = $('careerGoal').value;
      persist();
      $('goal-picks').childNodes.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === profile.careerGoal)));
    });
    button.setAttribute('aria-pressed', String(profile.careerGoal === idea));
    return button;
  }));
}

// Pressing Enter in a text box shouldn't reload the page.
profileForm.addEventListener('submit', (e) => e.preventDefault());


/* ---------------------------------------------------------
   4. Summary and class list
   --------------------------------------------------------- */

function formatCredits(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function renderSummary() {
  $('summary-credits').textContent = formatCredits(AdvisorProfile.creditsCompleted(profile));
  $('summary').hidden = firstVisit && !profile.classesTaken.length;
}

function renderClasses() {
  const list = $('class-list');
  list.innerHTML = '';
  $('classes-empty').hidden = profile.classesTaken.length > 0;

  profile.classesTaken.forEach((c) => {
    const li = document.createElement('li');
    li.className = 'class-item' + (c.id === editingId ? ' is-editing' : '');

    // textContent (not innerHTML) so typed text can never break the page.
    const title = document.createElement('p');
    title.className = 'class-title';
    const code = document.createElement('span');
    code.className = 'code';
    code.textContent = c.code;
    title.append(code, ' · ' + c.name);

    const meta = document.createElement('p');
    meta.className = 'class-meta';
    const credits = Number(c.credits);
    meta.textContent = [
      `${formatCredits(credits)} ${credits === 1 ? 'credit' : 'credits'}`,
      c.grade ? `Grade: ${c.grade}` : 'No grade yet',
      c.semester
    ].filter(Boolean).join(' · ');

    const buttons = document.createElement('div');
    buttons.className = 'class-buttons';
    buttons.append(
      makeButton('Edit', `Edit ${c.code}`, 'btn btn-secondary btn-small', () => startEdit(c.id)),
      makeButton('Remove', `Remove ${c.code}`, 'btn btn-danger btn-small', () => removeClass(c.id))
    );

    li.append(title, meta, buttons);
    list.append(li);
  });

  renderSummary();
}

function makeButton(text, label, className, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = text;
  b.setAttribute('aria-label', label);   // screen readers hear "Edit ACC 200", not just "Edit"
  b.addEventListener('click', onClick);
  return b;
}


/* ---------------------------------------------------------
   5. Add, edit and remove classes
   --------------------------------------------------------- */

function readClassForm() {
  return {
    code: $('classCode').value.trim(),
    name: $('className').value.trim(),
    credits: $('classCredits').value.trim(),
    grade: $('classGrade').value,
    semester: $('classSemester').value.trim()
  };
}

// Returns an error message, or '' if everything looks fine.
function validate(c) {
  ['classCode', 'className', 'classCredits'].forEach((id) => $(id).removeAttribute('aria-invalid'));

  if (!c.code) return markInvalid('classCode', 'Please enter the course code.');
  if (!c.name) return markInvalid('className', 'Please enter the course name.');
  const n = Number(c.credits);
  if (c.credits === '' || Number.isNaN(n) || n < 0 || n > 12) {
    return markInvalid('classCredits', 'Credits must be a number from 0 to 12.');
  }
  return '';
}

function markInvalid(id, message) {
  $(id).setAttribute('aria-invalid', 'true');
  $(id).focus();
  return message;
}

classForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = readClassForm();
  const error = validate(data);
  $('class-error').textContent = error;
  if (error) return;

  data.credits = Number(data.credits);

  if (editingId) {
    const i = profile.classesTaken.findIndex((c) => c.id === editingId);
    if (i !== -1) profile.classesTaken[i] = { id: editingId, ...data };
    persist(`Updated ${data.code}`);
  } else {
    profile.classesTaken.push({ id: makeId(), ...data });
    persist(`Added ${data.code}`);
  }

  resetClassForm();
  renderClasses();
  $('classCode').focus();   // ready for the next class
});

function startEdit(id) {
  const c = profile.classesTaken.find((x) => x.id === id);
  if (!c) return;
  editingId = id;
  $('classCode').value = c.code;
  $('className').value = c.name;
  $('classCredits').value = c.credits;
  $('classGrade').value = c.grade;
  $('classSemester').value = c.semester;
  $('class-form-heading').textContent = `Edit ${c.code}`;
  $('class-submit').textContent = 'Save changes';
  $('class-cancel').hidden = false;
  $('class-error').textContent = '';
  renderClasses();
  classForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('classCode').focus({ preventScroll: true });
}

function removeClass(id) {
  const c = profile.classesTaken.find((x) => x.id === id);
  if (!c) return;
  if (!confirm(`Remove ${c.code} · ${c.name}?`)) return;
  profile.classesTaken = profile.classesTaken.filter((x) => x.id !== id);
  if (editingId === id) resetClassForm();
  persist(`Removed ${c.code}`);
  renderClasses();
  $('classes-heading').focus();   // keep keyboard users in a sensible place
}

function resetClassForm() {
  editingId = null;
  classForm.reset();
  ['classCode', 'className', 'classCredits'].forEach((id) => $(id).removeAttribute('aria-invalid'));
  $('class-error').textContent = '';
  $('class-form-heading').textContent = 'Add a class';
  $('class-submit').textContent = 'Add class';
  $('class-cancel').hidden = true;
}

$('class-cancel').addEventListener('click', () => {
  resetClassForm();
  renderClasses();
});

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}


/* ---------------------------------------------------------
   6. Back up my plan (the file format is in backup-engine.js)
   --------------------------------------------------------- */

const backupStatus = (message) => { $('backup-status').textContent = message; };
const RESTORED = 'advisorJustRestored';   // remembers, across the reload, to say it worked

async function saveBackup() {
  const plan = AdvisorProfile.load();     // the newest copy, even if another tab changed it
  if (!AdvisorProfile.isStarted(plan)) { backupStatus('There\'s nothing to save yet. Fill in your goals first.'); return; }
  const name = `my-plan-${AdvisorProfile.dayKey(new Date())}.json`;
  const file = new File([PlanBackup.write(plan)], name, { type: 'application/json' });

  // Opened from the home screen, phones handle files better through the Share menu.
  const asApp = matchMedia('(display-mode: standalone)').matches;
  if (asApp && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      backupStatus('Your plan was shared. Check that the file is where you sent it.');
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;   // the student closed the Share menu
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  backupStatus(`Check your downloads for ${name}. To use it on another device, send it there and choose "Restore from a file".`);
}

async function restoreBackup(file) {
  let found;
  try { found = PlanBackup.read(await file.text()); } catch { found = { error: 'That file couldn\'t be opened. Try again.' }; }
  if (found.error) { backupStatus(found.error); return; }

  if (AdvisorProfile.isStarted(AdvisorProfile.load())) {
    const n = found.profile.classesTaken.length;
    const details = [found.profile.name, found.savedOn && `saved ${found.savedOn}`, `${n} class${n === 1 ? '' : 'es'}`].filter(Boolean).join(', ');
    if (!confirm(`Replace the plan on this device?\n\nFrom the file: ${details}.\n\n`
      + 'The plan that\'s here now will be gone. To keep it, choose Cancel and save it to a file first.')) return;
  }
  try { AdvisorProfile.save(found.profile); } catch {
    backupStatus('Could not restore your plan. Your browser may be blocking storage.');
    return;
  }
  FirstVisit.end();   // the restored plan replaces the answers from an unfinished first visit
  try { sessionStorage.setItem(RESTORED, '1'); } catch { /* only the message is skipped */ }
  location.reload();
}

$('backup-save').addEventListener('click', saveBackup);
$('backup-open').addEventListener('click', () => $('backup-file').click());
$('backup-file').addEventListener('change', () => {
  const file = $('backup-file').files[0];
  $('backup-file').value = '';            // so the same file can be chosen again
  if (file) restoreBackup(file);
});
try {
  if (sessionStorage.getItem(RESTORED)) backupStatus('Your plan is restored on this device.');
  sessionStorage.removeItem(RESTORED);
} catch { /* storage blocked */ }


/* ---------------------------------------------------------
   7. Start
   --------------------------------------------------------- */

$('classes-heading').tabIndex = -1;   // lets us move focus here after removing a class
fillProfileForm();
renderClasses();
