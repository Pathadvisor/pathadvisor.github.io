/* =========================================================
   Import my classes page
   1. Pick a source  2. Paste or upload a PDF  3. Check the
   classes found  4. Save the checked ones to the profile.
   The pasted text and the PDF are never saved or sent anywhere.
   The reading itself happens in import-engine.js.
   ========================================================= */

const $ = (id) => document.getElementById(id);
const PDFJS = 'vendor/pdfjs-6.5.438/';   // PDF.js, pinned; loaded only when a PDF is picked
let catalog = {};
let rows = [];          // the classes on the review list
let nextRow = 0;

/* ---------------------------------------------------------
   1. Load the catalog (official names and credits)
   --------------------------------------------------------- */
fetch('data/byuh-requirements.json')
  .then((r) => r.json())
  .then((data) => { catalog = data.courses || {}; })
  .catch(() => { catalog = {}; });   // still works, but nothing matches the catalog

/* ---------------------------------------------------------
   2. Pick a source: show its how-to steps
   --------------------------------------------------------- */
document.querySelectorAll('input[name="source"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    ['audit', 'transcript', 'canvas'].forEach((s) => { $(`how-${s}`).hidden = s !== radio.value; });
  });
});

/* ---------------------------------------------------------
   3. Read a PDF in the browser (PDF.js)
   --------------------------------------------------------- */
$('pdf').addEventListener('change', async () => {
  const file = $('pdf').files[0];
  $('paste-error').textContent = '';
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    $('pdf-status').textContent = '';
    $('paste-error').textContent = 'That PDF is over 20 MB. Try copying and pasting the text instead.';
    return;
  }
  $('pdf-status').textContent = 'Reading the PDF…';
  try {
    const text = await pdfText(file);
    if (!text.trim()) throw new Error('no text');
    $('paste').value = text;
    $('pdf-status').textContent = `Read ${file.name}. Its text is in the box above. Next, choose Find my classes.`;
  } catch (err) {
    $('pdf-status').textContent = '';
    $('paste-error').textContent = err && err.name === 'PasswordException'
      ? "That PDF has a password, so it can't be read here. Open it, copy the text and paste it instead."
      : "Couldn't read text from that PDF. If it's a scanned picture there's no text to read. Open it, copy the text and paste it instead.";
  } finally {
    $('pdf').value = '';   // don't keep the file
  }
});

// Rebuilds the lines of each page from where PDF.js places each piece of text.
async function pdfText(file) {
  // Paths are from the page, not from this script's folder
  const pdfjs = await import(new URL(`${PDFJS}pdf.min.mjs`, location.href).href);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(`${PDFJS}pdf.worker.min.mjs`, location.href).href;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false });
  const pdf = await task.promise;
  const out = [];
  try {
    for (let p = 1; p <= Math.min(pdf.numPages, 40); p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const lines = [];
      for (const item of content.items) {
        if (!item.str || !item.str.trim()) continue;
        const x = item.transform[4];
        const y = item.transform[5];
        let line = lines.find((l) => Math.abs(l.y - y) < 3);
        if (!line) { line = { y, parts: [] }; lines.push(line); }
        line.parts.push({ x, end: x + (item.width || 0), str: item.str });
      }
      lines.sort((a, b) => b.y - a.y);
      for (const line of lines) {
        line.parts.sort((a, b) => a.x - b.x);
        let text = '';
        let lastEnd = null;
        for (const part of line.parts) {
          if (lastEnd !== null) text += part.x - lastEnd > 12 ? '   ' : (part.x - lastEnd > 1 ? ' ' : '');
          text += part.str;
          lastEnd = part.end;
        }
        out.push(text);
      }
      out.push('');
    }
  } finally {
    task.destroy();   // frees the PDF from memory
  }
  return out.join('\n');
}

/* ---------------------------------------------------------
   4. Find the classes and show them for checking
   --------------------------------------------------------- */
$('paste-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('paste').value;
  $('paste-error').textContent = '';
  if (!text.trim()) {
    $('paste-error').textContent = 'Paste your classes in the box, or upload a PDF, first.';
    $('paste').focus();
    return;
  }
  rows = ClassImport.parse(text, catalog).map((c) => ({ ...c, row: nextRow++ }));
  renderReview();
  $('review').hidden = false;
  $('done').hidden = true;
  const found = rows.length;
  const matched = rows.filter((r) => r.matched).length;
  $('review-summary').textContent = found
    ? `Found ${found} ${found === 1 ? 'class' : 'classes'}. ${matched} matched the BYU–Hawaii catalog.`
    : '';
  $('review-heading').focus();
});

function renderReview() {
  const list = $('import-list');
  list.replaceChildren();
  $('import-empty').hidden = rows.length > 0;
  $('review-error').textContent = '';
  rows.forEach((r) => list.append(rowElement(r)));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function rowElement(r) {
  const id = (f) => `r${r.row}-${f}`;
  const li = el('li', 'import-item');
  li.dataset.row = r.row;

  // Checkbox and a one-line summary
  const top = el('div', 'import-top');
  const check = el('label', 'check');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = r.checked;
  box.id = id('add');
  box.addEventListener('change', () => { r.checked = box.checked; li.classList.toggle('is-off', !box.checked); });
  const title = el('span', 'import-title');
  check.append(box, title);
  top.append(check);
  const tag = el('span', r.matched ? 'badge status-counts' : 'badge status-maybe',
    r.matched ? 'Matched catalog' : 'Not in our catalog — check this one');
  top.append(tag);
  li.append(top);
  li.classList.toggle('is-off', !r.checked);

  const meta = el('p', 'class-meta');
  li.append(meta);

  const notes = el('ul', 'import-notes');
  r.notes.forEach((n) => notes.append(el('li', '', n)));
  if (r.notes.length) li.append(notes);

  // Every field can be edited
  const details = el('details', 'import-edit');
  details.open = !r.matched || !r.name || r.credits === '';
  details.append(el('summary', '', 'Edit details'));
  const fields = el('div', 'import-fields');
  const input = (field, label, attrs = {}) => {
    const wrap = el('div', 'field');
    const lab = el('label', '', label);
    lab.htmlFor = id(field);
    const inp = document.createElement('input');
    inp.id = id(field);
    inp.value = r[field];
    Object.assign(inp, attrs);
    inp.addEventListener('input', () => {
      r[field] = inp.value.trim();
      if (field === 'code') {
        r.matched = Boolean(Object.keys(catalog).find((k) => ClassImport.normCode(k) === ClassImport.normCode(r.code)));
        tag.className = r.matched ? 'badge status-counts' : 'badge status-maybe';
        tag.textContent = r.matched ? 'Matched catalog' : 'Not in our catalog — check this one';
      }
      inp.removeAttribute('aria-invalid');
      summarize();
    });
    wrap.append(lab, inp);
    return wrap;
  };
  const pair = (a, b) => { const row = el('div', 'row'); row.append(a, b); return row; };

  const gradeWrap = el('div', 'field');
  const gradeLabel = el('label', '', 'Grade');
  gradeLabel.htmlFor = id('grade');
  const grade = document.createElement('select');
  grade.id = id('grade');
  grade.add(new Option('Choose', ''));
  ClassImport.GRADES.forEach((g) => grade.add(new Option(g === 'P' ? 'P (Pass)' : g, g)));
  grade.value = r.grade;
  grade.addEventListener('change', () => { r.grade = grade.value; summarize(); });
  gradeWrap.append(gradeLabel, grade);

  fields.append(
    pair(input('code', 'Course code', { type: 'text', required: true }),
      input('credits', 'Credits', { type: 'number', inputMode: 'decimal', min: 0, max: 12, step: 0.5, required: true })),
    input('name', 'Course name', { type: 'text', required: true }),
    pair(gradeWrap, input('semester', 'Semester taken', { type: 'text', placeholder: 'For example: Fall 2025' }))
  );
  details.append(fields);
  li.append(details);

  function summarize() {
    title.textContent = `${r.code || 'New class'}${r.name ? ' · ' + r.name : ''}`;
    box.setAttribute('aria-label', `Add ${r.code || 'this class'}${r.name ? ', ' + r.name : ''}`);
    meta.textContent = [r.credits !== '' ? `${r.credits} credits` : 'Credits missing',
      r.grade || 'No grade', r.semester || 'No semester'].join(' · ');
  }
  summarize();
  return li;
}

$('add-row').addEventListener('click', () => {
  const r = { code: '', name: '', credits: '', grade: '', semester: '', matched: false, checked: true,
    notes: ['Added by hand.'], row: nextRow++ };
  rows.push(r);
  const item = rowElement(r);
  $('import-list').append(item);
  $('import-empty').hidden = true;
  item.querySelector('details').open = true;
  $(`r${r.row}-code`).focus();
});

/* ---------------------------------------------------------
   5. Save the checked classes
   --------------------------------------------------------- */
// Same rules as the Goals Profile's own Add a class form.
function problem(r) {
  if (!r.code) return ['code', 'a course code'];
  if (!r.name) return ['name', 'a course name'];
  const n = Number(r.credits);
  if (r.credits === '' || Number.isNaN(n) || n < 0 || n > 12) return ['credits', 'credits from 0 to 12'];
  return null;
}

$('save-import').addEventListener('click', () => {
  const chosen = rows.filter((r) => r.checked);
  $('review-error').textContent = '';
  document.querySelectorAll('#import-list [aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'));
  if (!chosen.length) {
    $('review-error').textContent = 'Check at least one class to add.';
    return;
  }
  const bad = chosen.map((r) => ({ r, p: problem(r) })).filter((x) => x.p);
  if (bad.length) {
    bad.forEach(({ r, p }) => {
      document.querySelector(`[data-row="${r.row}"] details`).open = true;
      $(`r${r.row}-${p[0]}`).setAttribute('aria-invalid', 'true');
    });
    const first = bad[0];
    $('review-error').textContent = `${bad.length === 1 ? 'One class needs' : `${bad.length} classes need`} more details. ${first.r.code || 'A class'} needs ${first.p[1]}.`;
    $(`r${first.r.row}-${first.p[0]}`).focus();
    return;
  }

  const profile = AdvisorProfile.load();   // fresh copy, in case another tab changed it
  let added = 0;
  let already = 0;
  for (const r of chosen) {
    if (ClassImport.isDuplicate(profile.classesTaken, r)) { already++; continue; }
    profile.classesTaken.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      code: r.code, name: r.name, credits: String(Number(r.credits)), grade: r.grade, semester: r.semester
    });
    added++;
  }
  try {
    AdvisorProfile.save(profile);
  } catch {
    $('review-error').textContent = 'Could not save. Your browser may be blocking storage.';
    return;
  }

  clearAll();
  const parts = [`Added ${added} ${added === 1 ? 'class' : 'classes'} to your Goals Profile.`];
  if (already) parts.push(`${already} ${already === 1 ? 'was' : 'were'} already there, so ${already === 1 ? 'it was' : 'they were'} skipped.`);
  $('done-message').textContent = parts.join(' ');
  $('done-heading').textContent = added ? 'Classes added' : 'Nothing new to add';
  $('done').hidden = false;
  $('save-status').textContent = added ? `Added ${added} ${added === 1 ? 'class' : 'classes'}` : 'No new classes';
  $('done-heading').focus();
});

// Forget the pasted text, the PDF text and the list.
function clearAll() {
  $('paste').value = '';
  $('pdf').value = '';
  $('pdf-status').textContent = '';
  $('paste-error').textContent = '';
  rows = [];
  $('import-list').replaceChildren();
  $('review').hidden = true;
}

$('start-over').addEventListener('click', () => { clearAll(); $('paste').focus(); });
$('import-more').addEventListener('click', () => { $('done').hidden = true; $('paste').focus(); });
