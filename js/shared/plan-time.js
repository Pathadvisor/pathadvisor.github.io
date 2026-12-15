/* =========================================================
   "Pick a time": a day and a time become a calendar file
   Only for steps that happen with people, like meeting an
   advisor. It never books anything and never says the event was
   added, because the app can't know. Nothing is sent or saved.
   Load after calendar.js.

   Use: element.append(planTime({ key, title, text, office }));
     key     makes the event's id, so the same time isn't added twice
     title   the event's name; text: its notes
     office  true: a campus office, so weekdays only, with a reminder to check it's open
   ========================================================= */

function planTime({ key, title, text = '', office = false }) {
  const HOURS = [9, 11, 13, 15];
  const make = (tag, props = {}, ...children) => {
    const e = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => (k === 'onclick' ? e.addEventListener('click', v) : e.setAttribute(k, v)));
    e.append(...children);
    return e;
  };
  const pad = (n) => String(n).padStart(2, '0');
  const dayAfter = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const at = (d, minutes) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes);
  const isWeekend = (d) => d.getDay() === 0 || d.getDay() === 6;
  const timeName = (minutes) => {   // 780 is "1 PM", 620 is "10:20 AM"
    const [hour, min] = [Math.floor(minutes / 60), minutes % 60];
    return `${hour % 12 || 12}${min ? `:${pad(min)}` : ''} ${hour < 12 ? 'AM' : 'PM'}`;
  };
  const dayName = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const today = () => dayAfter(new Date(), 0);

  let day = null;
  let time = null;   // minutes after midnight
  const status = make('p', { class: 'pt-said', role: 'status' });
  const press = (buttons, chosen) => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === chosen)));

  // The next five weekdays, starting tomorrow
  const days = [];
  for (let n = 1; days.length < 5; n++) if (!isWeekend(dayAfter(new Date(), n))) days.push(dayAfter(new Date(), n));
  const dayButtons = days.map((d) => make('button', { type: 'button', 'aria-pressed': 'false', 'aria-label': dayName(d), onclick: (e) => {
    press(dayButtons, e.currentTarget);
    other.value = '';
    chooseDay(d);
  } }, make('small', {}, d.toLocaleDateString('en-US', { weekday: 'short' })), String(d.getDate())));

  // Any other day from today on. Campus offices: weekdays only.
  const now = today();
  const other = make('input', { type: 'date', 'aria-label': 'Another day', min: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` });
  other.addEventListener('change', () => {
    press(dayButtons, null);
    const [y, m, d] = other.value.split('-').map(Number);
    const chosen = other.value ? new Date(y, m - 1, d) : null;
    const problem = !chosen ? '' : chosen < today() ? 'That day has passed. Choose a later one.'
      : office && isWeekend(chosen) ? `That's a ${chosen.toLocaleDateString('en-US', { weekday: 'long' })}. Choose a weekday.` : '';
    chooseDay(problem ? null : chosen, problem);
  });

  const hourButtons = HOURS.map((h) => make('button', { type: 'button', 'aria-pressed': 'false', onclick: (e) => {
    press(hourButtons, e.currentTarget);
    exact.value = '';
    time = h * 60;
    status.textContent = '';
  } }, timeName(h * 60)));

  // Any other time, to the minute: a booked appointment can start at 10:20.
  const exact = make('input', { type: 'time', 'aria-label': 'Another time' });
  exact.addEventListener('change', () => {
    press(hourButtons, null);
    const [h, m] = exact.value.split(':').map(Number);
    time = exact.value ? h * 60 + m : null;
    chooseDay(day);
  });

  // "Another day" and "Another time": a link that shows the box
  function more(input) {
    const name = input.getAttribute('aria-label');
    const button = make('button', { type: 'button', class: 'pt-link', 'aria-expanded': 'false', onclick: () => {
      input.hidden = !input.hidden;
      button.setAttribute('aria-expanded', String(!input.hidden));
      if (!input.hidden) input.focus();
    } }, name);
    input.hidden = true;
    return make('div', { class: 'pt-other' }, button, input);
  }

  // Times that have already passed today can't be picked.
  const passed = () => Boolean(day) && time !== null && at(day, time) <= new Date();
  function chooseDay(d, message = '') {
    day = d;
    HOURS.forEach((h, i) => { hourButtons[i].disabled = Boolean(day) && at(day, h * 60) <= new Date(); });
    if (passed() && !exact.value) { time = null; press(hourButtons, null); }
    status.textContent = message || (passed() ? 'That time has passed. Choose a later one.'
      : time === null && hourButtons.every((b) => b.disabled) ? 'These times have passed today. Choose another day or another time.' : '');
  }

  function save() {
    if (day) chooseDay(day);   // the page may have been open for a while
    if (!day || time === null || passed()) {
      if (!status.textContent) status.textContent = !day ? 'Choose a day first.' : 'Choose a time first.';
      return;
    }
    const date = at(day, time);
    CalendarFile.download('reminder.ics', CalendarFile.build('Pick a time', [{ date, title, text, minutes: 30, remind: 'PT30M',
      uid: `${key}-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${date.getHours()}${date.getMinutes() ? pad(date.getMinutes()) : ''}@ai-advisor-pick-a-time` }]));
    status.textContent = `${dayName(date)} at ${timeName(time)}. Open the file to add it to your calendar.`;
    status.scrollIntoView({ block: 'nearest' });
  }

  return make('div', { class: 'pt' },
    make('p', { class: 'pt-q' }, 'When will you do it?'),
    make('div', { class: 'pt-days', role: 'group', 'aria-label': 'Day' }, ...dayButtons),
    more(other),
    make('div', { class: 'pt-hours', role: 'group', 'aria-label': 'Time' }, ...hourButtons),
    more(exact),
    make('button', { type: 'button', class: 'pt-go', onclick: save }, 'Get the calendar file'),
    status,
    make('p', { class: 'pt-note' }, `${office ? 'Check that they\'re open first. ' : ''}This is a reminder for you. It doesn't book anything.`));
}
