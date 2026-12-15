/* =========================================================
   Ready for my advisor page
   advisor-engine.js works out the questions. This file shows
   them, copies them, and adds "Pick a time".
   The student's own question is kept only until the tab closes.
   ========================================================= */

const $ = (id) => document.getElementById(id);
const profile = AdvisorProfile.load();
const OWN = 'advisorQuestion';

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

function questionItem({ title, why, source }) {
  const li = document.createElement('li');
  const strong = document.createElement('strong');
  strong.textContent = title;
  const p = document.createElement('p');
  p.textContent = why.replace(/([A-Z]) (?=\d{3})/g, '$1\u00a0');   // "BUSM 342" stays on one line
  li.append(strong, p);
  if (source) {
    const a = document.createElement('a');
    a.href = source.href;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = source.text;
    a.className = 'from-link';
    p.append(' ', a);
  }
  return li;
}

function start(requirements, equivalencies, marriott) {
  if (!requirements.majors[profile.major]) { $('setup-needed').hidden = false; return; }
  const planner = createPlanner(profile, requirements, { transferValue: transferValue(profile, { equivalencies, marriott }) });
  const transfer = createTransferCheck(profile, { equivalencies, marriott, planner });
  const advisor = createAdvisorQuestions(profile, { requirements, equivalencies, planner, transfer });

  const list = advisor.questions();
  $('questions').replaceChildren(...list.map(questionItem));
  $('no-questions').hidden = list.length > 0;

  try { $('own').value = sessionStorage.getItem(OWN) || ''; } catch { /* storage blocked: it just isn't kept */ }
  $('own').addEventListener('input', () => {
    try { sessionStorage.setItem(OWN, $('own').value); } catch { /* same */ }
    $('copy-status').textContent = '';
  });
  const showOwn = () => { $('own-field').hidden = false; $('add-own').hidden = true; };
  if ($('own').value) showOwn();
  $('add-own').addEventListener('click', () => { showOwn(); $('own').focus(); });
  $('copy').addEventListener('click', async () => {
    const copied = await copyForAI(advisor.text($('own').value), $('copy-text'));
    $('copy-status').textContent = copied ? 'Copied. Paste it into an email or your notes.'
      : 'Couldn\'t copy automatically. The text below is selected: copy it with your keyboard or long-press.';
    if (copied && !advisor.atByu) showNext($('copy'), $('copy-status'), $('book-link'));
  });

  // Booking happens on BYU–Hawaii's own page. This is only a link: nothing about the student goes with it.
  $('book').hidden = $('zone-note').hidden = advisor.atByu;
  $('book-link').href = DataFiles.advising.booking;
  $('advisors-link').href = DataFiles.advising.advisors;

  $('time').append(planTime({ key: 'advisor', title: 'Meet with my advisor', office: true,
    text: `Bring your questions: ${new URL('advisor.html', location.href).href}` }));
  $('time-fold').addEventListener('toggle', () => {
    if ($('time-fold').open) document.querySelector('.pt-go').scrollIntoView({ block: 'nearest' });   // clear of the menu
  });
  $('advisor').hidden = false;
}

Promise.all([getJSON(DataFiles.byuhRequirements), getJSON(DataFiles.byuTransfer), getJSON(DataFiles.byuMarriott)])
  .then((files) => start(...files))
  .catch(() => { $('load-error').hidden = false; });
