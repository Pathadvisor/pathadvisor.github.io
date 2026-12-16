/* =========================================================
   First visit engine (no page drawing here)
   Which majors and classes start.html offers, all from the
   official requirements file, and the safe way to add or take
   back a class.

   A class belongs to these questions only while it's exactly as
   they saved it. Once it has a grade, or if it came from anywhere
   else, it's "locked": only the Goals Profile can change it.

   Use: const start = createStart(requirements);
        start.majors()                      [{ label, major, concentration }]
        start.groups(profile)               [{ label, open, codes }]
        start.status(profile, code)         { when: 'done' | 'now' | '', locked }
        start.choose(profile, code, 'done') 'done', 'now' or '' to take it back
   ========================================================= */

function createStart(requirements) {
  const { courses, majors: programs, university, religion } = requirements;
  const IN_PROGRESS = 'In progress';
  const normCode = (code) => String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const known = (code) => Boolean(courses[code]);
  const codesOf = (group) => [...(group.courses || []), ...(group.chooseOne || [])].map((c) => c.course);

  function majors() {
    return Object.entries(programs).flatMap(([major, program]) => {
      const concentrations = Object.keys(program.concentrations || {});
      if (!concentrations.length) return [{ label: major, major, concentration: '' }];
      return [...concentrations.map((c) => ({ label: c, major, concentration: c })),
        { label: `${major}, still choosing`, major, concentration: '' }];
    });
  }

  // Everything a class needs first, and what those need first.
  function neededFirst(codes) {
    const found = new Set();
    const look = (code) => ((courses[code] || {}).prereqs || []).flat().forEach((option) => {
      if (!option.course || found.has(option.course)) return;
      found.add(option.course);
      look(option.course);
    });
    codes.forEach(look);
    return [...found];
  }

  // The classes for this student's major, in the catalog's own groups. Each class shows once.
  function groups(profile) {
    const program = programs[profile.major];
    if (!program) return [];
    const concentration = (program.concentrations || {})[profile.concentration];
    const own = [...program.groups, ...(concentration ? concentration.groups : [])].flatMap(codesOf);
    const general = university.groups.flatMap(codesOf);
    const later = general.filter((code) => known(code) && courses[code].minCredits);      // advanced writing
    const math = university.groups.flatMap((g) => g.satisfiedBy || []);                   // any one of these meets the math rule
    const before = neededFirst(own);
    const simple = before.filter((code) => known(code) && !courses[code].prereqs.length);

    const list = [];
    const seen = new Set();
    const add = (label, codes, open = false) => {
      const fresh = [...new Set(codes)].filter((code) => known(code) && !seen.has(code));
      fresh.forEach((code) => seen.add(code));
      if (fresh.length) list.push({ label, open, codes: fresh });
    };
    const religionCodes = religion.cornerstones.flatMap((c) => c.anyOf.flat());
    const elsewhere = new Set([...own, ...later, ...religionCodes]);
    add('First classes', [...general, ...math, ...simple].filter((code) => !elsewhere.has(code)), true);
    add('Religion', religionCodes, true);
    program.groups.forEach((g, i) => add(g.label.replace(/^Required /, '').replace(/\s*\(.*\)$/, '').replace(/ Courses?$/, ''), codesOf(g), i === 0));
    if (concentration) add(profile.concentration, concentration.groups.flatMap(codesOf));
    add('Needed before later classes', before);
    add('Advanced writing', later);
    return list;
  }

  const records = (profile, code) => profile.classesTaken.filter((c) => normCode(c.code) === normCode(code));
  const isOurs = (c) => c.id === `start-${normCode(c.code)}` && (c.grade === IN_PROGRESS || (!c.grade && !c.semester));

  function status(profile, code) {
    const found = records(profile, code);
    if (!found.length) return { when: '', locked: false };
    return { when: found.some((c) => c.grade !== IN_PROGRESS) ? 'done' : 'now', locked: !found.every(isOurs) };
  }

  // Returns false, and changes nothing, when the class is locked.
  function choose(profile, code, when, semester = '') {
    if (status(profile, code).locked || (when && !known(code))) return false;
    profile.classesTaken = profile.classesTaken.filter((c) => normCode(c.code) !== normCode(code));
    if (when) {
      profile.classesTaken.push({ id: `start-${normCode(code)}`, code, name: courses[code].title, credits: courses[code].credits,
        grade: when === 'now' ? IN_PROGRESS : '', semester: when === 'now' ? semester : '' });
    }
    return true;
  }

  // Classes in the plan that aren't in the lists, such as after changing majors or importing.
  function others(profile) {
    const listed = new Set(groups(profile).flatMap((g) => g.codes).map(normCode));
    return [...new Map(profile.classesTaken.filter((c) => !listed.has(normCode(c.code))).map((c) => [normCode(c.code), c.code])).values()];
  }

  return { majors, groups, status, choose, others };
}

if (typeof module !== 'undefined') module.exports = createStart;   // lets the tests use it
