/* =========================================================
   Résumé page
   - Each semester it asks what the student did (a check-in).
   - Entries are saved in the profile (profile.resume).
   - The preview follows BYU Marriott's official résumé template
     (data/shared/resume-guide.json), and can be printed or copied.
   Uses: profile-store.js and data/shared/resume-guide.json.
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let guide = null;
let editingId = null;   // id of the entry being edited, or null when adding

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;   // unique even if added in the same millisecond
const sectionOf = (id) => guide.sections.find((s) => s.id === id);


/* ---------------------------------------------------------
   1. Saving
   --------------------------------------------------------- */

let statusTimer;
function save(message = 'Saved') {
  try {
    AdvisorProfile.save(profile);
    $('save-status').textContent = message;
  } catch {
    $('save-status').textContent = 'Could not save. Your browser may be blocking storage.';
  }
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('save-status').textContent = ''; }, 2500);
}


/* ---------------------------------------------------------
   2. Semester check-in
   BYU–Hawaii semesters: Winter (Jan–Apr), Spring (May–Jun), Fall (Sep–Dec).
   In July and August the check-in is for the Spring just finished.
   --------------------------------------------------------- */

const { currentSemester } = AdvisorProfile;

// Also checks off My Path's step, so it counts toward the week.
function finishCheckIn(semester, how) {
  profile.resume.checkIns[semester] = how;
  AdvisorProfile.setDone(profile, `checkin-${semester}`, true);
}

let kind = null;   // the button that's open: Job, Club, Service or Skill

function renderCheckIn() {
  const sem = currentSemester();
  const status = profile.resume.checkIns[sem.key];
  const body = $('checkin-body');
  body.innerHTML = '';
  $('checkin-heading').textContent = `${sem.label} check-in`;
  body.append(el('p', '', !status ? 'What did you do this semester? Tap one. One line is enough.'
    : `✓ Done. ${status === 'added' ? 'You added to your résumé' : 'Nothing new'} for ${sem.label}. Next check-in: ${sem.next}.`));

  const picks = el('div', 'kinds');
  picks.setAttribute('role', 'group');
  picks.setAttribute('aria-label', 'What to add');
  RESUME_KINDS.forEach((k) => {
    const b = el('button', 'btn btn-secondary', k.id);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(k === kind));
    b.addEventListener('click', () => {
      kind = k === kind ? null : k;
      renderCheckIn();
      (body.querySelector('input') || body.querySelectorAll('.kinds .btn')[RESUME_KINDS.indexOf(k)]).focus();
    });
    picks.append(b);
  });
  body.append(picks);
  if (kind) body.append(shortForm(sem));

  if (!status && !kind) {
    const none = el('button', 'btn btn-secondary', 'Nothing new this semester');
    none.type = 'button';
    none.addEventListener('click', () => {
      finishCheckIn(sem.key, 'none');
      save();
      renderCheckIn();
    });
    body.append(none);
  }
}

// One line is a complete entry, the same as on My Path. Dates and details can come later.
function shortForm(sem) {
  const form = el('form', 'short-form');
  form.noValidate = true;
  const box = (label) => {
    const input = el('input');
    input.type = 'text';
    input.placeholder = label;
    input.maxLength = 160;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', label);
    form.append(input);
    return input;
  };
  const what = box(kind.what);
  const where = kind.where ? box(kind.where) : null;
  const error = el('p', 'error');
  error.setAttribute('role', 'alert');
  const add = el('button', 'btn btn-primary', 'Add');
  add.type = 'submit';
  form.append(error, add);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const empty = !what.value.trim() ? what : where && !where.value.trim() ? where : null;
    if (empty) {
      error.textContent = empty === what ? 'Type what you did first.' : `Add ${kind.where.toLowerCase()} too, so it's complete.`;
      empty.focus();
      return;
    }
    profile.resume.entries.push({ id: newId(), section: kind.section, title: what.value.trim(), org: where ? where.value.trim() : '', location: '', start: '', end: '', bullets: [] });
    finishCheckIn(sem.key, 'added');
    save('Added to your résumé');
    kind = null;
    renderAll();
    $('checkin-body').querySelector('.kinds .btn').focus();
  });
  return form;
}


/* ---------------------------------------------------------
   3. Entries: list, add, edit, delete
   --------------------------------------------------------- */

const monthLabel = (v) => {
  if (!v) return '';
  const [y, m] = v.split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
};
const dates = (e) => (e.start ? `${monthLabel(e.start)} – ${e.end ? monthLabel(e.end) : 'Present'}` : '');

// Newest first; things still going come first.
function sortedEntries(section) {
  return profile.resume.entries
    .filter((e) => e.section === section)
    .sort((a, b) => (b.end || '9999').localeCompare(a.end || '9999') || (b.start || '').localeCompare(a.start || ''));
}

function renderEntries() {
  const list = $('entry-list');
  list.innerHTML = '';
  $('entries-empty').hidden = profile.resume.entries.length > 0;

  guide.sections.forEach((section) => {
    sortedEntries(section.id).forEach((e) => {
      const li = el('li', 'class-item');
      if (section.kind === 'position') {
        li.append(el('p', 'class-title', [e.title, e.org].filter(Boolean).join(', ')));
        li.append(el('p', 'class-meta', [section.title, e.location, dates(e)].filter(Boolean).join(' · ')));
        // Tip: bullets without any number.
        if (e.bullets.length && !e.bullets.some((b) => /\d/.test(b))) {
          li.append(el('p', 'hint', 'Tip: add a number or result to a bullet if you can.'));
        }
      } else {
        li.append(el('p', 'class-title', e.title));
        li.append(el('p', 'class-meta', section.title));
      }
      const buttons = el('div', 'class-buttons');
      const edit = el('button', 'btn btn-secondary btn-small', 'Edit');
      edit.type = 'button';
      edit.dataset.edit = e.id;
      edit.setAttribute('aria-label', `Edit ${e.title}`);
      edit.addEventListener('click', () => startEdit(e.id));
      const del = el('button', 'btn btn-danger btn-small', 'Delete');
      del.type = 'button';
      del.setAttribute('aria-label', `Delete ${e.title}`);
      del.addEventListener('click', () => {
        if (!confirm(`Delete "${e.title}" from your résumé?`)) return;
        profile.resume.entries = profile.resume.entries.filter((x) => x.id !== e.id);
        if (editingId === e.id) closeForm();
        save('Deleted');
        renderAll();
      });
      buttons.append(edit, del);
      li.append(buttons);
      list.append(li);
    });
  });
}

function showFieldsFor(sectionId) {
  const section = sectionOf(sectionId);
  const isPosition = section.kind === 'position';
  $('position-fields').hidden = !isPosition;
  $('line-fields').hidden = isPosition;
  $('eSection-hint').textContent = isPosition ? '' : `Examples: ${section.examples}.`;
  $('eLine-hint').textContent = section.label;
}

function resetForm() {
  editingId = null;
  ['eTitle', 'eOrg', 'eLocation', 'eStart', 'eEnd', 'eBullets', 'eLine'].forEach((id) => { $(id).value = ''; });
  markEmptyMonths();
  $('entry-error').textContent = '';
  $('entry-form-heading').textContent = 'Add with dates and details';
  $('entry-submit').textContent = 'Add to résumé';
  $('entry-cancel').hidden = true;
  showFieldsFor($('eSection').value);
}

// Done with the form: fold it, and put focus back on the item or on the fold.
function closeForm(id) {
  resetForm();
  $('entry-details').open = false;
  const item = id && $('entry-list').querySelector(`[data-edit="${id}"]`);
  (item || $('entry-details').querySelector('summary')).focus();
}

function startEdit(id) {
  const e = profile.resume.entries.find((x) => x.id === id);
  if (!e) return;
  editingId = id;
  $('eSection').value = e.section;
  showFieldsFor(e.section);
  if (sectionOf(e.section).kind === 'position') {
    $('eTitle').value = e.title;
    $('eOrg').value = e.org;
    $('eLocation').value = e.location;
    $('eStart').value = e.start;
    $('eEnd').value = e.end;
    markEmptyMonths();
    $('eBullets').value = e.bullets.join('\n');
  } else {
    $('eLine').value = e.title;
  }
  $('entry-form-heading').textContent = 'Edit item';
  $('entry-submit').textContent = 'Save changes';
  $('entry-cancel').hidden = false;
  $('entry-details').open = true;
  $('entry-details').scrollIntoView({ behavior: 'smooth' });
  $('eSection').focus();
}

function readForm() {
  const section = $('eSection').value;
  const isPosition = sectionOf(section).kind === 'position';
  const v = (id) => $(id).value.trim();
  if (!isPosition) {
    if (!v('eLine')) return { error: 'Type something to add.' };
    return { entry: { section, title: v('eLine'), org: '', location: '', start: '', end: '', bullets: [] } };
  }
  if (!v('eTitle') || !v('eOrg')) return { error: 'Add your title or role and the company or organization.' };
  if (v('eStart') && v('eEnd') && v('eEnd') < v('eStart')) return { error: '"Ended" is before "Started".' };
  return {
    entry: {
      section, title: v('eTitle'), org: v('eOrg'), location: v('eLocation'), start: v('eStart'), end: v('eEnd'),
      bullets: $('eBullets').value.split('\n').map((b) => b.replace(/^[\s•\-*]+/, '').trim()).filter(Boolean)
    }
  };
}


/* ---------------------------------------------------------
   4. The résumé (BYU Marriott template order)
   --------------------------------------------------------- */

// Everything the résumé shows, as plain data (used by the preview and the text copy).
function resumeData() {
  const r = profile.resume;
  const school = profile.currentSchool || 'BYU–Hawaii';
  const grad = profile.graduation.month && profile.graduation.year
    ? `Expected ${FULL_MONTHS[Number(profile.graduation.month) - 1]} ${profile.graduation.year}` : '';
  const major = profile.major
    ? `${profile.major} major${profile.concentration ? `, ${profile.concentration} concentration` : ''}` : 'Your major (add it on the Goals Profile)';
  return {
    name: profile.name || 'Your Name',
    contact: [r.phone, r.email].filter(Boolean).join(' | '),
    linkedin: r.linkedin,
    school: { name: school, place: /hawai/i.test(school) ? 'Laie, HI' : '', major, grad,
      lines: [r.gpa ? `GPA ${r.gpa}` : '', ...sortedEntries('education').map((e) => e.title)].filter(Boolean) },
    sections: guide.sections.filter((s) => s.kind === 'position' || s.id === 'skills').map((s) => ({
      title: s.title,
      kind: s.kind,
      items: sortedEntries(s.id)
    })).filter((s) => s.items.length)
  };
}

function renderPreview() {
  const d = resumeData();
  const sheet = $('resume-preview');
  sheet.innerHTML = '';

  const head = el('header', 'rs-head');
  head.append(el('p', 'rs-name', d.name));
  if (d.contact) head.append(el('p', 'rs-contact', d.contact));
  if (d.linkedin) head.append(el('p', 'rs-contact', d.linkedin));
  sheet.append(head);

  const section = (title) => {
    const s = el('section', 'rs-section');
    s.append(el('h3', 'rs-title', title));
    sheet.append(s);
    return s;
  };
  const twoSides = (cls, left, right) => {
    const row = el('div', 'rs-row ' + cls);
    row.append(el('span', '', left), el('span', 'rs-right', right || ''));
    return row;
  };

  const edu = section('Education');
  edu.append(twoSides('rs-org', d.school.name, d.school.place));
  edu.append(twoSides('rs-role', d.school.major, d.school.grad));
  if (d.school.lines.length) {
    const ul = el('ul', 'rs-bullets');
    d.school.lines.forEach((l) => ul.append(el('li', '', l)));
    edu.append(ul);
  }

  d.sections.forEach((s) => {
    const box = section(s.title);
    if (s.kind === 'position') {
      s.items.forEach((e) => {
        box.append(twoSides('rs-org', e.org, e.location));
        box.append(twoSides('rs-role', e.title, dates(e)));
        if (e.bullets.length) {
          const ul = el('ul', 'rs-bullets');
          e.bullets.forEach((b) => ul.append(el('li', '', b)));
          box.append(ul);
        }
      });
    } else {
      const ul = el('ul', 'rs-bullets');
      s.items.forEach((e) => ul.append(el('li', '', e.title)));
      box.append(ul);
    }
  });

  if (!d.sections.length) {
    sheet.append(el('p', 'hint no-print', 'Add experience, leadership and skills above, and they\'ll appear here.'));
  }
}

function resumeText() {
  const d = resumeData();
  const lines = [d.name.toUpperCase()];
  if (d.contact) lines.push(d.contact);
  if (d.linkedin) lines.push(d.linkedin);
  lines.push('', 'EDUCATION', [d.school.name, d.school.place].filter(Boolean).join(', '), [d.school.major, d.school.grad].filter(Boolean).join(' | '));
  d.school.lines.forEach((l) => lines.push(`• ${l}`));
  d.sections.forEach((s) => {
    lines.push('', s.title.toUpperCase());
    s.items.forEach((e) => {
      if (s.kind === 'position') {
        lines.push([e.org, e.location].filter(Boolean).join(', '), [e.title, dates(e)].filter(Boolean).join(' | '));
        e.bullets.forEach((b) => lines.push(`• ${b}`));
      } else {
        lines.push(`• ${e.title}`);
      }
    });
  });
  return lines.join('\n');
}


/* ---------------------------------------------------------
   5. Set up the page
   --------------------------------------------------------- */

function renderAll() {
  renderCheckIn();
  renderEntries();
  renderPreview();
}

function setup() {
  guide.sections.forEach((s) => $('eSection').add(new Option(`${s.title}: ${s.label}`, s.id)));
  $('eSection').value = 'experience';
  showFieldsFor('experience');

  // Details
  const details = { rPhone: 'phone', rEmail: 'email', rLinkedin: 'linkedin', rGpa: 'gpa' };
  Object.entries(details).forEach(([id, key]) => {
    $(id).value = profile.resume[key];
    $(id).addEventListener('change', () => {
      profile.resume[key] = $(id).value.trim();
      save();
      renderPreview();
    });
  });
  $('details-form').addEventListener('submit', (e) => e.preventDefault());

  // Entry form
  $('eSection').addEventListener('change', () => showFieldsFor($('eSection').value));
  $('entry-cancel').addEventListener('click', () => closeForm(editingId));
  $('entry-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const { entry, error } = readForm();
    if (error) { $('entry-error').textContent = error; return; }
    if (editingId) {
      Object.assign(profile.resume.entries.find((x) => x.id === editingId), entry);
      save('Changes saved');
    } else {
      entry.id = newId();
      profile.resume.entries.push(entry);
      finishCheckIn(currentSemester().key, 'added');
      save('Added to your résumé');
    }
    const id = editingId;
    renderAll();
    closeForm(id);
  });

  // Print and copy
  $('print-resume').addEventListener('click', () => window.print());
  $('copy-resume').addEventListener('click', async () => {
    const text = resumeText();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const area = el('textarea');
      area.value = text;
      document.body.append(area);
      area.select();
      ok = document.execCommand('copy');
      area.remove();
    }
    $('copy-status').textContent = ok ? 'Copied. Paste it into Word or Google Docs to format it.' : 'Couldn\'t copy. Try Print or save as PDF instead.';
  });

  // Guidance with sources
  guide.guidance.forEach((g) => {
    const li = el('li');
    li.append(el('span', 'tag', g.type === 'tip' ? 'Tip' : 'Official'), document.createTextNode(' ' + g.text + ' '));
    if (g.source) {
      const a = el('a', '', g.source === 'marriottTemplate' ? '(BYU Marriott résumé template)' : '(BYU–Hawaii Career Services)');
      a.href = guide._about.sources[g.source];
      li.append(a);
    }
    $('guide-list').append(li);
  });

  renderAll();
}

fetch(DataFiles.resumeGuide)
  .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
  .then((json) => {
    guide = json;
    $('resume-app').hidden = false;
    setup();
  })
  .catch(() => { $('load-error').hidden = false; });

// Empty month boxes hide the browser's "-------- ----" placeholder until tapped.
function markEmptyMonths() {
  ['eStart', 'eEnd'].forEach((id) => $(id).classList.toggle('is-empty', !$(id).value));
}
['eStart', 'eEnd'].forEach((id) => {
  $(id).addEventListener('input', markEmptyMonths);
  $(id).addEventListener('change', markEmptyMonths);
});
markEmptyMonths();
