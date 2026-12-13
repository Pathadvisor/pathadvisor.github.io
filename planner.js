/* =========================================================
   Semester Planner page
   Shows the plan from planner-engine.js and saves the settings.
   Uses: profile-store.js, planner-engine.js and
   data/byuh-requirements.json (official BYU–Hawaii catalog data).
   ========================================================= */

const DATA_URL = 'data/byuh-requirements.json';

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let data = null;
let planner = null;   // created once the data has loaded

/* ---------------------------------------------------------
   1. Show it on the page
   --------------------------------------------------------- */

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}

function render() {
  const settings = profile.plannerSettings;
  const { semesters, notes, unplaced, leftAtTransfer, total } = planner.buildPlan();
  const transfer = planner.transferTerm();
  // Students who transfer graduate from BYU, so the BYU–Hawaii plan isn't
  // compared with their graduation date.
  const grad = transfer ? null : planner.graduationTerm();

  // --- Alerts ---
  const alerts = $('alerts');
  alerts.innerHTML = '';
  if (!Object.values(settings.terms).some(Boolean)) {
    alerts.append(notice('warning', 'Choose at least one semester you plan to attend.'));
  }
  const last = semesters[semesters.length - 1];
  if (grad && last && planner.termIndex(last) > planner.termIndex(grad)) {
    alerts.append(notice('warning',
      `This plan finishes in ${planner.termName(last.term)} ${last.year}, after your expected graduation (${planner.termName(grad.term)} ${grad.year}). Try more credits per semester or attending more semesters, and talk to your advisor.`));
  }
  if (leftAtTransfer.length) {
    alerts.append(notice('',
      `Your plan stops before ${transfer.label}, when you start at BYU, and puts classes that count at BYU first (based on BYU's transfer records). These ${leftAtTransfer.length} BYU–Hawaii requirements don't fit before then. At BYU you'll meet requirements under BYU's rules instead, so check with BYU advisement:`,
      leftAtTransfer.map((n) => `${n.code} · ${n.title}`)));
  }
  if (unplaced.length) {
    alerts.append(notice('warning', 'These classes couldn\'t be placed in the next ' + MAX_SEMESTERS + ' semesters. Check their prerequisites and when they\'re offered:',
      unplaced.map((n) => `${n.code} · ${n.title}`)));
  }
  if (notes.length) alerts.append(notice('', 'Things to check:', notes));
  $('alerts-section').hidden = !alerts.children.length;

  // --- Semesters ---
  const plan = $('plan');
  plan.innerHTML = '';
  if (!semesters.length && !unplaced.length && !leftAtTransfer.length) {
    const done = el('div', 'card');
    done.append(el('h3', '', 'Nothing left to plan'), el('p', '', 'Every requirement this planner covers is already complete. Nice work! Confirm with your advisor.'));
    plan.append(done);
  }
  semesters.forEach((s) => {
    const card = el('article', 'card semester');
    const late = grad && planner.termIndex(s) > planner.termIndex(grad);
    if (late) card.classList.add('is-late');
    const head = el('div', 'semester-head');
    head.append(el('h3', '', `${planner.termName(s.term)} ${s.year}`), el('span', 'semester-credits', `${s.credits} credits`));
    card.append(head);
    if (late) card.append(el('p', 'hint', 'After your expected graduation'));

    if (!s.courses.length) {
      card.append(el('p', 'hint', 'No required classes fit this semester (waiting on prerequisites or offerings). Room for minor or elective classes.'));
    } else {
      const list = el('ul', 'course-list');
      s.courses.forEach((c) => {
        const li = el('li', 'course');
        const left = el('div');
        const title = el('span', 'course-code', c.code);
        left.append(title, document.createTextNode(' ' + c.title));
        if (c.retake) left.append(el('span', 'tag', 'Retake'));
        if (!c.offered) left.append(el('span', 'tag', 'Check schedule'));
        left.append(el('span', 'course-note', c.minGrade ? `${c.group} · needs ${c.minGrade} or better` : c.group));
        li.append(left, el('span', 'course-credits', `${c.credits} cr`));
        list.append(li);
      });
      card.append(list);
    }
    plan.append(card);
  });

  // --- Summary ---
  $('summary-remaining').textContent = String(total);
  $('summary-finish').textContent = last ? `${planner.termName(last.term)} ${last.year}` : (total ? '–' : 'Done');
  $('summary-finish-label').textContent = transfer ? 'Last BYU–Hawaii semester' : 'Planned finish';
}

function notice(kind, text, items) {
  const box = el('div', 'notice' + (kind ? ' ' + kind : ''));
  box.append(el('p', '', text));
  if (items && items.length) {
    const ul = el('ul');
    items.forEach((i) => ul.append(el('li', '', i)));
    box.append(ul);
  }
  return box;
}


/* ---------------------------------------------------------
   2. Settings: read, save and react to changes
   --------------------------------------------------------- */

function fillSettings() {
  const s = profile.plannerSettings;
  $('creditsPerSemester').value = s.creditsPerSemester;
  ['F', 'W', 'S'].forEach((t) => { $('term-' + t).checked = Boolean(s.terms[t]); });
  $('mathPlacement').checked = s.mathPlacement;

  // A dropdown for each "choose one" group in this major/concentration.
  const box = $('choices');
  box.innerHTML = '';
  planner.chooseOneGroups().forEach((g, i) => {
    const field = el('div', 'field');
    const id = 'choice-' + i;
    const label = el('label', '', g.label);
    label.htmlFor = id;
    const select = el('select');
    select.id = id;
    g.chooseOne.forEach((c) => {
      const info = planner.courseInfo(c.course);
      select.add(new Option(`${c.course} · ${info ? info.title : ''}`, c.course));
    });
    select.value = s.choices[g.label] || g.chooseOne[0].course;
    select.addEventListener('change', () => {
      s.choices[g.label] = select.value;
      saveAndRender();
    });
    field.append(label, select);
    box.append(field);
  });
}

let statusTimer;
function saveAndRender() {
  try {
    AdvisorProfile.save(profile);
    $('save-status').textContent = 'Plan updated';
  } catch {
    $('save-status').textContent = 'Could not save. Your browser may be blocking storage.';
  }
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('save-status').textContent = ''; }, 2500);
  render();
}

$('settings-form').addEventListener('submit', (e) => e.preventDefault());

$('creditsPerSemester').addEventListener('change', () => {
  const n = Math.round(Number($('creditsPerSemester').value));
  // Keep it between 3 and 24 so every class can fit.
  profile.plannerSettings.creditsPerSemester = Math.min(24, Math.max(3, n || 15));
  $('creditsPerSemester').value = profile.plannerSettings.creditsPerSemester;
  saveAndRender();
});

['F', 'W', 'S'].forEach((t) => {
  $('term-' + t).addEventListener('change', () => {
    profile.plannerSettings.terms[t] = $('term-' + t).checked;
    saveAndRender();
  });
});

$('mathPlacement').addEventListener('change', () => {
  profile.plannerSettings.mathPlacement = $('mathPlacement').checked;
  saveAndRender();
});


/* ---------------------------------------------------------
   3. Start: load the official data, then draw the plan
   --------------------------------------------------------- */

function showSetup(message) {
  $('setup-message').textContent = message;
  $('setup-needed').hidden = false;
  $('planner').hidden = true;
}

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

// BYU's transfer records are loaded too, so students who transfer get the
// classes that count at BYU first (the same plan the other pages show).
Promise.all([
  getJSON(DATA_URL),
  getJSON('data/byu-transfer-equivalencies.json'),
  getJSON('data/byu-marriott-prerequisites.json')
])
  .then(([json, equivalencies, marriott]) => {
    data = json;
    planner = createPlanner(profile, data, { transferValue: transferValue(profile, { equivalencies, marriott }) });
    if (!data.majors[profile.major]) {
      showSetup('Pick your major on the Goals Profile, then come back here to see your plan. Add the classes you\'ve already taken there too, so they\'re left out of the plan.');
      return;
    }
    $('plan-for').textContent = profile.major + (profile.concentration ? ` (${profile.concentration} concentration)` : '');
    $('retrieved').textContent = data._about.retrieved;
    const links = $('source-links');
    Object.entries(data._about.sources)
      .filter(([, url]) => url.startsWith('https://') && !url.includes('<'))
      .forEach(([name, url], i) => {
        if (i) links.append(', ');
        const a = el('a', '', name.replace(/([A-Z])/g, ' $1').toLowerCase());
        a.href = url;
        links.append(a);
      });
    $('planner').hidden = false;
    fillSettings();
    render();
  })
  .catch(() => {
    showSetup('The course data couldn\'t load. If you opened this page straight from a file on your computer, use the online version instead (browsers block data files opened that way).');
  });
