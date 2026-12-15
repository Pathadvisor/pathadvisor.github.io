/* =========================================================
   Recruiting Radar engine (no page drawing here)
   Shared by the Recruiting Radar and My Path.
   Builds a dated list of recruiting, internship and application
   reminders from:
     - official dates on the Career Timeline (career-engine.js),
     - recruiting seasons and tips (data/shared/recruiting-radar.json).
   Each reminder has a key, saved in profile.radarDone when it's done.

   Use: const radar = createRadar(profile, { radarData, planner, timeline });
        const list = radar.reminders();
   ========================================================= */

function createRadar(profile, { radarData, planner, timeline }) {
  // Career Timeline steps that are deadlines or recruiting dates.
  const TIMELINE_IDS = ['tip-internship-search', 'internship-eligible', 'fin-180', 'application-opens', 'early-admission', 'application-deadline'];
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  // A date from a Career Timeline point ({year, month, label}). Uses the day in
  // the label when there is one ("June 30, 2028"), otherwise the 1st.
  function dateFromPoint(p) {
    const m = /([A-Z][a-z]+) (\d{1,2}), (\d{4})/.exec(p.label || '');
    if (m && MONTH_NAMES.includes(m[1])) return new Date(Number(m[3]), MONTH_NAMES.indexOf(m[1]), Number(m[2]));
    return new Date(p.year, Math.floor(p.month) - 1, 1);
  }

  function reminders() {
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

  return { reminders };
}
