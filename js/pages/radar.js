/* =========================================================
   Recruiting Radar page
   Upcoming recruiting, internship and application reminders:
   - official dates from the Career Timeline (career-engine.js)
   - recruiting seasons and tips from data/shared/recruiting-radar.json
   Reminders can be marked done and downloaded as a calendar file.
   Uses: profile-store.js, planner-engine.js, transfer-engine.js,
   career-engine.js.
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let radarData, career, requirements, planner, timeline;
let reminders = [];

// Career Timeline steps that are deadlines or recruiting dates.
const TIMELINE_IDS = ['tip-internship-search', 'internship-eligible', 'fin-180', 'application-opens', 'early-admission', 'application-deadline'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps typed text safe
  return e;
}


/* ---------------------------------------------------------
   1. Build the list of reminders
   --------------------------------------------------------- */

// A date from a Career Timeline point ({year, month, label}). Uses the day in
// the label when there is one ("June 30, 2028"), otherwise the 1st.
function dateFromPoint(p) {
  const m = /([A-Z][a-z]+) (\d{1,2}), (\d{4})/.exec(p.label || '');
  if (m && MONTH_NAMES.includes(m[1])) return new Date(Number(m[3]), MONTH_NAMES.indexOf(m[1]), Number(m[2]));
  return new Date(p.year, Math.floor(p.month) - 1, 1);
}

function buildReminders() {
  const dates = timeline.keyDates();
  const program = AdvisorProfile.byuProgram(profile);
  const list = [];
  const add = (r) => list.push({ ...r, key: `${r.id}-${r.date.getFullYear()}-${r.date.getMonth() + 1}` });

  // Official dates from the Career Timeline.
  timeline.buildSteps(dates)
    .filter((s) => TIMELINE_IDS.includes(s.id))
    .forEach((s) => add({ id: s.id, type: s.type, title: s.title, text: s.text, url: s.url,
      date: dateFromPoint(s.at), dateLabel: s.at.label || `${MONTH_NAMES[Math.floor(s.at.month) - 1]} ${s.at.year}` }));

  // Recruiting seasons and tips.
  const today = new Date();
  const horizon = today.getFullYear() + 4;
  const grad = profile.graduation.year ? { year: Number(profile.graduation.year), month: Number(profile.graduation.month) || 4 } : null;
  const beforeGrad = (y, m) => !grad || y * 12 + m <= grad.year * 12 + grad.month;
  const fill = (s, vars) => s.replace(/{(\w+)}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));

  radarData.items.forEach((item) => {
    if (item.programs && !item.programs.includes(program)) return;
    const base = { id: item.id, type: item.type, title: item.title, text: item.text, url: radarData.sources[item.source] || null };
    const push = (y, m, vars = {}) => add({ ...base, date: new Date(y, m - 1, 1), dateLabel: fill(item.dateLabel, { year: y, ...vars }) });

    if (item.when === 'eachByuhFall') {
      for (let y = today.getFullYear(); y <= horizon; y++) {
        if (planner.beforeTransfer({ term: 'F', year: y }) && beforeGrad(y, 9)) push(y, item.month);
      }
    } else if (item.when === 'eachByuSemester') {
      if (!dates.transfer) return;
      // Each BYU Fall and Winter from the first semester at BYU on.
      for (let y = dates.transfer.year; y <= horizon + 1; y++) {
        [['Winter', 1], ['Fall', 9]].forEach(([term, m]) => {
          if (y * 12 + m >= dates.transfer.year * 12 + dates.transfer.month && beforeGrad(y, m)) push(y, m, { term });
        });
      }
    } else if (item.when === 'summerBeforeCore') {
      if (dates.coreStart) push(dates.coreStart.year, item.month);
    } else if (item.when === 'coreStart') {
      if (dates.coreStart) push(dates.coreStart.year, 9);
    } else if (item.when === 'fallBeforeGraduation') {
      if (grad) push(grad.year - 1, item.month);
    }
  });

  // Keep this month and later, in date order.
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  return list.filter((r) => r.date >= startOfMonth).sort((a, b) => a.date - b.date || a.title.localeCompare(b.title));
}


/* ---------------------------------------------------------
   2. Show them
   --------------------------------------------------------- */

const monthKey = (d) => `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;

function reminderItem(r) {
  const done = Boolean(profile.radarDone[r.key]);
  const li = el('li', 'check-item radar-item' + (done ? ' is-done' : ''));
  const top = el('div', 'check-top');
  const label = el('label', 'check radar-check');
  const box = el('input');
  box.type = 'checkbox';
  box.checked = done;
  box.addEventListener('change', () => {
    if (box.checked) profile.radarDone[r.key] = true; else delete profile.radarDone[r.key];
    try { AdvisorProfile.save(profile); $('save-status').textContent = box.checked ? 'Marked done' : 'Marked not done'; } catch {
      $('save-status').textContent = 'Could not save. Your browser may be blocking storage.';
    }
    render();
  });
  label.append(box, el('span', 'class-title', r.title));
  top.append(label, el('span', 'tag' + (r.type === 'tip' ? ' tag-tip' : ''), r.type === 'tip' ? 'Tip' : 'Official'));
  li.append(top);
  li.append(el('p', 'radar-date', r.dateLabel));
  const text = el('p', 'check-detail', r.text + ' ');
  if (r.url) {
    const a = el('a', '', 'Source');
    a.href = r.url;
    a.target = '_blank';
    a.rel = 'noopener';
    text.append(a);
  }
  li.append(text);
  return li;
}

function renderGroups(box, items) {
  box.innerHTML = '';
  let current = '';
  let ul = null;
  items.forEach((r) => {
    const k = monthKey(r.date);
    if (k !== current) {
      current = k;
      box.append(el('h3', 'radar-month', k));
      ul = el('ul', 'check-list');
      box.append(ul);
    }
    ul.append(reminderItem(r));
  });
}

function render() {
  reminders = buildReminders();
  const today = new Date();
  const cutoff = new Date(today.getFullYear() + 1, today.getMonth() + 1, 1);   // through the same month next year
  const soon = reminders.filter((r) => r.date < cutoff);
  const later = reminders.filter((r) => r.date >= cutoff);

  renderGroups($('upcoming'), soon);
  if (!soon.length) $('upcoming').append(el('p', 'empty', `Nothing in the next 12 months. Add your ${AdvisorProfile.isStaying(profile) ? '' : 'first semester at BYU and '}expected graduation on the Goals Profile for more reminders.`));
  renderGroups($('later'), later);
  $('later-section').hidden = !later.length;

  const next = soon.find((r) => !profile.radarDone[r.key]);
  $('summary-next').textContent = next ? monthKey(next.date) : '–';
  $('summary-next-label').textContent = next ? `Next: ${next.title}` : 'Next reminder';
  $('summary-count').textContent = String(soon.length);
  $('download-ics').disabled = !reminders.some((r) => !profile.radarDone[r.key]);
}


/* ---------------------------------------------------------
   3. Calendar file (.ics)
   --------------------------------------------------------- */

const icsDate = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
// Calendar text: escape special characters and fold long lines.
const icsText = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = (line) => line.match(/.{1,70}/g).join('\r\n ');

function calendarFile(items) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AI Advisor//Recruiting Radar//EN', 'CALSCALE:GREGORIAN'];
  items.forEach((r) => {
    const end = new Date(r.date);
    end.setDate(end.getDate() + 1);
    lines.push('BEGIN:VEVENT',
      `UID:${r.key}@ai-advisor-recruiting-radar`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(r.date)}`,
      `DTEND;VALUE=DATE:${icsDate(end)}`,
      fold(`SUMMARY:${icsText(r.title)}`),
      fold(`DESCRIPTION:${icsText(`${r.dateLabel}. ${r.text}${r.type === 'tip' ? ' (General tip)' : ''}${r.url ? ` Source: ${r.url}` : ''}`)}`),
      'BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${icsText(r.title)}`), 'TRIGGER:-P7D', 'END:VALARM',
      'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

function downloadCalendar() {
  const items = reminders.filter((r) => !profile.radarDone[r.key]);
  const blob = new Blob([calendarFile(items)], { type: 'text/calendar' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'recruiting-radar.ics';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('ics-status').textContent = `Downloaded ${items.length} reminder${items.length === 1 ? '' : 's'}. Open the file to add them to your calendar.`;
}


/* ---------------------------------------------------------
   4. Start
   --------------------------------------------------------- */

function showSetup(message) {
  $('setup-message').textContent = message;
  $('setup-needed').hidden = false;
}

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

Promise.all([
  getJSON(DataFiles.recruitingRadar),
  getJSON(DataFiles.careerTimeline),
  getJSON(DataFiles.byuhRequirements),
  getJSON(DataFiles.byuTransfer),
  getJSON(DataFiles.byuMarriott)
])
  .then(([rd, car, req, equivalencies, marriott]) => {
    radarData = rd;
    career = car;
    requirements = req;
    if (!requirements.majors[profile.major]) {
      showSetup(`Pick your major on the Goals Profile, and add your expected graduation${AdvisorProfile.isStaying(profile) ? '' : ' and first semester at BYU'}, then come back for your recruiting reminders.`);
      return;
    }
    planner = createPlanner(profile, requirements, { transferValue: transferValue(profile, { equivalencies, marriott }) });
    timeline = createCareerTimeline(profile, { career, marriott, planner });
    const program = AdvisorProfile.byuProgram(profile);
    $('radar-for').textContent = `For ${profile.major}${profile.concentration ? ` (${profile.concentration})` : ''}` +
      (profile.transferTerm ? `, applying to BYU ${program}` : '') + '.';
    $('weekly').append(...radarData.weekly.map((w) => {
      const li = el('li');
      li.append(el('span', 'tag tag-tip', 'Tip'), document.createTextNode(' ' + w.text));
      return li;
    }));
    $('download-ics').addEventListener('click', downloadCalendar);
    $('radar').hidden = false;
    render();
  })
  .catch(() => {
    showSetup('The recruiting data couldn\'t load. If you opened this page straight from a file on your computer, use the online version instead (browsers block data files opened that way).');
  });
