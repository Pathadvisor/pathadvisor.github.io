/* =========================================================
   Saved profile (shared by every page)
   - Everything is stored in the browser (localStorage) under
     one key, "advisorProfile".
   - Any page can read it with AdvisorProfile.load().
   ========================================================= */

const AdvisorProfile = (() => {
  // The name of the "drawer" in the browser where the profile lives.
  const STORAGE_KEY = 'advisorProfile';

  // The answers to "Where will you graduate?"
  const PATHS = ['transfer', 'stay', 'unsure'];

  // What a brand-new profile looks like. Every saved profile has this shape.
  function blank() {
    return {
      version: 2,                     // bump this if the shape ever changes
      name: '',
      currentSchool: 'BYU–Hawaii',
      major: '',                      // 'Accounting' | 'Business Management'
      concentration: '',              // Business Management only: 'Finance' | 'Marketing' | 'Supply Chain Management'
      path: '',                       // where they'll graduate: 'transfer' | 'stay' | 'unsure' | '' = not asked yet
      transferSchool: '',             // the school they're transferring to, e.g. 'BYU Provo'
      transferTerm: '',               // first semester at BYU, e.g. 'F-2027' (W, SP, SU, F) or '' if not sure
      careerGoal: '',
      graduation: { month: '', year: '' },  // month is '1'–'12'
      classesTaken: [],               // list of { id, code, name, credits, grade, semester }
      noClassesAsOf: '',              // "no finished classes yet", and when they said so, e.g. 'Fall 2026'
      plannerSettings: {              // used by the semester planner
        creditsPerSemester: 15,
        terms: { F: true, W: true, S: true },   // which semesters the student plans to attend
        mathPlacement: false,         // ACT math 24+ or SAT math 590+
        choices: {}                   // "choose one" group label -> chosen course code
      },
      transferSettings: {             // used by the transfer check
        byuProgram: ''                // BYU Marriott program they plan to apply to ('' = based on their major)
      },
      costSettings: {                 // used for semester cost estimates
        tuitionRate: 'member',        // 'member' (Church member rate) | 'nonMember'
        living: 'onCampus',           // 'onCampus' | 'offCampus' | 'family'
        salary: null                  // expected starting salary; null = BYU Marriott average
      },
      resume: {                       // used by the Résumé page
        phone: '', email: '', linkedin: '', gpa: '',
        entries: [],                  // { id, section, org, location, title, start, end, bullets }
        checkIns: {}                  // semester key ('F-2026') -> 'added' | 'none'
      },
      jobPosting: '',                 // last job posting pasted into the gap finder
      radarDone: {},                  // reminders and My Path items checked off: key -> 'YYYY-MM-DD' (older ones: true)
      stepsAway: {},                  // My Path steps put away ("Not for me"): key -> 'YYYY-MM-DD'
      byuAsked: {},                   // classes the student asked BYU to evaluate: code -> 'YYYY-MM-DD'
      shareName: '',                  // name shown to friends on Plan with Friends
      friends: [],                    // friends' shared plans: { id, name, major, concentration, sharedOn, semesters:[{term, courses}] }
      updatedAt: null
    };
  }

  // Older saved profiles are upgraded to the current shape here.
  function upgrade(saved) {
    const profile = { ...blank(), ...saved };
    profile.plannerSettings = { ...blank().plannerSettings, ...(saved.plannerSettings || {}) };
    profile.transferSettings = { ...blank().transferSettings, ...(saved.transferSettings || {}) };
    profile.costSettings = { ...blank().costSettings, ...(saved.costSettings || {}) };
    profile.resume = { ...blank().resume, ...(saved.resume || {}) };
    // Plans saved before the app asked "transfer, stay or not sure?": a first
    // semester at BYU means transferring, and an emptied transfer school means
    // staying. "BYU Provo" alone was filled in for everyone, so ask once.
    if (!PATHS.includes(saved.path)) {
      profile.path = saved.transferTerm ? 'transfer' : saved.transferSchool === '' && saved.path === undefined ? 'stay' : '';
    }
    // Version 1 listed "Finance" as a major. At BYU–Hawaii, Finance is a
    // concentration inside Business Management.
    if (profile.major === 'Finance') {
      profile.major = 'Business Management';
      profile.concentration = 'Finance';
    }
    profile.version = 2;
    return profile;
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return saved ? upgrade(saved) : blank();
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

  // The BYU Marriott program that matches the student's major and concentration.
  function defaultProgram(profile) {
    if (profile.major === 'Accounting') return 'Accounting';
    return { Finance: 'Finance', Marketing: 'Marketing', 'Supply Chain Management': 'Global Supply Chain Management' }[profile.concentration]
      || 'Business Management';
  }

  // The program the student picked on the Transfer Check, or the matching one.
  const byuProgram = (profile) => profile.transferSettings.byuProgram || defaultProgram(profile);

  // Where the student will graduate. Students who aren't sure yet are neither.
  const isStaying = (profile) => profile.path === 'stay';
  const isTransferring = (profile) => profile.path === 'transfer';

  // Save the answer. Only students who transfer keep a transfer school and a
  // first semester there, because the planner stops at that semester.
  function setPath(profile, path, { school = '', term = '' } = {}) {
    profile.path = PATHS.includes(path) ? path : '';
    profile.transferSchool = path === 'transfer' ? school : '';
    profile.transferTerm = path === 'transfer' ? term : '';
  }

  // Has the student filled anything in yet?
  const isStarted = (p) => Boolean(p.name || p.major || p.careerGoal || (p.classesTaken && p.classesTaken.length)
    || (p.resume && p.resume.entries && p.resume.entries.length) || (p.friends && p.friends.length));

  // Check an item off (or undo it), remembering the day. Shared by the
  // Recruiting Radar and My Path, so checking it in one place counts in both.
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function setDone(profile, key, done) {
    if (done) profile.radarDone[key] = dayKey(new Date()); else delete profile.radarDone[key];
  }

  // The BYU–Hawaii semester under way: Winter (Jan–Apr), Spring (May–Jun),
  // Fall (Sep–Dec). July and August count as the Spring just finished.
  function currentSemester(today = new Date()) {
    const m = today.getMonth() + 1;
    const y = today.getFullYear();
    if (m <= 4) return { key: `W-${y}`, label: `Winter ${y}`, next: `Spring ${y}` };
    if (m <= 8) return { key: `S-${y}`, label: `Spring ${y}`, next: `Fall ${y}` };
    return { key: `F-${y}`, label: `Fall ${y}`, next: `Winter ${y + 1}` };
  }

  // Choices for "First semester at BYU": BYU semesters and terms for the
  // next five years that haven't started yet, plus a saved choice that has.
  function byuTermOptions(saved, today = new Date()) {
    const year = today.getFullYear();
    const month = today.getMonth() + 1;
    const terms = [['W', 'Winter', 1], ['SP', 'Spring', 5], ['SU', 'Summer', 7], ['F', 'Fall', 9]];
    const options = [];
    for (let y = year; y <= year + 5; y++) {
      terms.forEach(([code, name, start]) => {
        const value = `${code}-${y}`;
        if (y > year || start > month || value === saved) options.push({ value, label: `${name} ${y}` });
      });
    }
    return options;
  }

  // Finished classes are asked for again each semester, until there are some.
  const needsClasses = (profile) => !profile.classesTaken.length && profile.noClassesAsOf !== currentSemester().label;

  // Saved, but unreadable? Then nothing should write over it.
  function damaged() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return saved !== null && (typeof saved !== 'object' || Array.isArray(saved));
    } catch (e) { return e instanceof SyntaxError; }
  }

  return { STORAGE_KEY, needsClasses, damaged, blank, upgrade, load, save, creditsCompleted, defaultProgram, byuProgram, byuTermOptions, isStaying, isTransferring, setPath, isStarted, dayKey, setDone, currentSemester };
})();

window.AdvisorProfile = AdvisorProfile;
