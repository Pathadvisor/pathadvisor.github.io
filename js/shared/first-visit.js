/* =========================================================
   An unfinished first visit (start.html)
   Which questions a new student has answered, kept apart from
   the plan and the backup file. It's cleared when they finish or
   skip, so only someone partway through has one. A plan that was
   here before has none, and never goes through the questions.
   Load after profile-store.js.
   ========================================================= */

const FirstVisit = (() => {
  const KEY = 'advisorFirstVisit';            // this browser: partway through
  const JUST_DONE = 'advisorFirstVisitDone';  // this tab: Back from My Path can still change an answer
  const SAMPLE = 'advisorSampleActive';       // set by testing.js

  const read = (store, key) => {
    try {
      const list = JSON.parse(store.getItem(key));
      return Array.isArray(list) ? list : null;
    } catch { return null; }
  };

  // July and August are between semesters, so there are no classes to ask about.
  const questions = (today = new Date()) => ['major', 'path', 'when', 'done', ...([6, 7].includes(today.getMonth()) ? [] : ['now'])];

  // A saved plan has a major or a class. A name or a friend's plan alone isn't one.
  const hasPlan = (profile) => Boolean(profile.major || profile.classesTaken.length);

  // The answered questions, or null when no first visit is under way.
  function unfinished() {
    try { if (localStorage.getItem(SAMPLE) === '1') return null; } catch { return null; }
    const list = read(localStorage, KEY);
    return list && list.length ? list : null;
  }
  const justDone = () => { try { return read(sessionStorage, JUST_DONE); } catch { return null; } };

  function save(answered) {
    if (justDone()) sessionStorage.setItem(JUST_DONE, JSON.stringify(answered));
    else localStorage.setItem(KEY, JSON.stringify(answered));
  }
  // Finished, skipped, or replaced by another plan.
  function end(answered = null) {
    try {
      localStorage.removeItem(KEY);
      if (answered) sessionStorage.setItem(JUST_DONE, JSON.stringify(answered)); else sessionStorage.removeItem(JUST_DONE);
    } catch { /* storage blocked: there was nothing to clear */ }
  }

  return { questions, hasPlan, unfinished, justDone, save, end };
})();
