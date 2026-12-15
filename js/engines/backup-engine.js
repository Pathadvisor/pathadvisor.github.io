/* =========================================================
   Backup engine (no page drawing here)
   Turns the saved profile into a file's text and back, so a
   student can move their plan to another phone or computer.
   A file could be damaged or edited, so reading one keeps only
   the parts the app knows, each with the right kind of value.

   Use: const text = PlanBackup.write(profile);
        const { profile, savedOn, error } = PlanBackup.read(text);
   ========================================================= */

const PlanBackup = (() => {
  const KIND = 'ai-advisor-plan';
  const MAX_TEXT = 50000;      // longest single answer (a pasted job posting)
  const MAX_ITEMS = 500;       // longest list

  const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const text = (v) => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : '');
  const items = (v) => (Array.isArray(v) ? v.slice(0, MAX_ITEMS) : []);
  const texts = (v) => items(v).filter((x) => typeof x === 'string').map(text);
  const id = (v, i) => text(v) || `restored-${i}`;

  // Lists and free-form parts, which a blank profile can't describe.
  const classes = (v) => items(v).filter((c) => isObject(c) && text(c.code)).map((c, i) => ({
    id: id(c.id, i), code: text(c.code), name: text(c.name), credits: Number(c.credits) || 0, grade: text(c.grade), semester: text(c.semester) }));
  const entries = (v) => items(v).filter((e) => isObject(e) && text(e.section)).map((e, i) => ({
    id: id(e.id, i), section: text(e.section), org: text(e.org), location: text(e.location), title: text(e.title),
    start: text(e.start), end: text(e.end), bullets: texts(e.bullets) }));
  const friends = (v) => items(v).filter((f) => isObject(f) && text(f.name)).map((f, i) => ({
    id: id(f.id, i), name: text(f.name), major: text(f.major), concentration: text(f.concentration), sharedOn: text(f.sharedOn),
    semesters: items(f.semesters).filter((s) => isObject(s) && /^[WSF]-\d{4}$/.test(s.term)).map((s) => ({ term: s.term, courses: texts(s.courses) })) }));
  const marks = (v) => Object.fromEntries(Object.entries(isObject(v) ? v : {}).filter(([, x]) => x === true || typeof x === 'string'));
  const SPECIAL = { classesTaken: classes, entries, friends, choices: marks, checkIns: marks, radarDone: marks,
    stepsAway: marks, byuAsked: marks };

  // Keep the parts a blank profile has, when they're the same kind of value.
  function clean(saved, blank) {
    const out = {};
    Object.entries(blank).forEach(([key, usual]) => {
      const v = saved[key];
      if (v === undefined) return;                       // the app fills in its usual value
      if (SPECIAL[key]) out[key] = SPECIAL[key](v);
      else if (isObject(usual)) out[key] = { ...usual, ...clean(isObject(v) ? v : {}, usual) };
      else if (usual === null) out[key] = typeof v === 'number' || key === 'updatedAt' && typeof v === 'string' ? v : null;
      else if (typeof v === typeof usual) out[key] = typeof v === 'string' ? text(v) : v;
    });
    return out;
  }

  function write(profile) {
    return JSON.stringify({ kind: KIND, savedOn: AdvisorProfile.dayKey(new Date()), profile }, null, 2);
  }

  function read(fileText) {
    let file;
    try { file = JSON.parse(fileText); } catch { file = null; }
    if (!isObject(file) || file.kind !== KIND || !isObject(file.profile)) {
      return { error: 'That file isn\'t a saved plan. Choose the file you saved with "Save my plan to a file".' };
    }
    const blank = AdvisorProfile.blank();
    if (file.profile.version > blank.version) {
      return { error: 'That plan was saved by a newer version of the app. Reload this page and try again.' };
    }
    const savedOn = /^\d{4}-\d{2}-\d{2}$/.test(file.savedOn) ? file.savedOn : '';
    return { profile: AdvisorProfile.upgrade(clean(file.profile, blank)), savedOn };
  }

  return { write, read };
})();
