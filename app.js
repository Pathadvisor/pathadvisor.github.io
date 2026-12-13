/* =========================================================
   Goals Profile
   - Saves everything in the browser (localStorage) under one key.
   - Later features (semester planner, transfer check) can read
     the same saved profile with AdvisorProfile.load().
   ========================================================= */

/* ---------------------------------------------------------
   1. The saved profile: one object, one place to read/write it
   --------------------------------------------------------- */

const AdvisorProfile = (() => {
  // The name of the "drawer" in the browser where the profile lives.
  const STORAGE_KEY = 'advisorProfile';

  // What a brand-new profile looks like. Every saved profile has this shape.
  function blank() {
    return {
      version: 1,                     // bump this if the shape ever changes
      name: '',
      currentSchool: 'BYU–Hawaii',
      major: '',                      // 'Accounting' | 'Finance' | 'Business Management'
      transferSchool: 'BYU Provo',
      careerGoal: '',
      graduation: { month: '', year: '' },  // month is '1'–'12'
      classesTaken: [],               // list of { id, code, name, credits, grade, semester }
      updatedAt: null
    };
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      // Merge with a blank profile so missing fields always exist.
      return saved ? { ...blank(), ...saved } : blank();
    } catch {
      return blank();               // saved data was unreadable: start fresh
    }
  }

  function save(profile) {
    profile.updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  }

  // Grades that don't count toward "credits completed".
  const NOT_COMPLETED = ['In progress', 'E'];

  function creditsCompleted(profile) {
    return profile.classesTaken
      .filter((c) => !NOT_COMPLETED.includes(c.grade))
      .reduce((sum, c) => sum + (Number(c.credits) || 0), 0);
  }

  return { STORAGE_KEY, load, save, creditsCompleted };
})();

// Make it easy for other pages/scripts to reach later on.
window.AdvisorProfile = AdvisorProfile;


/* ---------------------------------------------------------
   2. Page setup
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

// Put saved answers back into the form.
function fillProfileForm() {
  $('name').value = profile.name;
  $('currentSchool').value = profile.currentSchool;
  $('major').value = profile.major;
  $('transferSchool').value = profile.transferSchool;
  $('careerGoal').value = profile.careerGoal;
  $('gradMonth').value = profile.graduation.month;
  $('gradYear').value = profile.graduation.year;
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
  profile.currentSchool = $('currentSchool').value.trim();
  profile.major = $('major').value;
  profile.transferSchool = $('transferSchool').value.trim();
  profile.careerGoal = $('careerGoal').value.trim();
  profile.graduation = { month: $('gradMonth').value, year: $('gradYear').value };
  persist();
});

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
  $('summary-classes').textContent = String(profile.classesTaken.length);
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
   6. Start
   --------------------------------------------------------- */

$('classes-heading').tabIndex = -1;   // lets us move focus here after removing a class
fillProfileForm();
renderClasses();
