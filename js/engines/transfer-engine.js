/* =========================================================
   Transfer Check engine (no page drawing here)
   Shared by the Transfer Check and Ask the advisor pages.
   Marks each BYU–Hawaii class (taken or planned) as:
     counts : BYU lists an equal BYU course
     maybe  : elective credit only, not evaluated, outside BYU's
              evaluation dates, or a grade below C-
     no     : BYU doesn't accept it, or the class was failed
   Every answer comes from BYU's own records (data/ folder).
   It never guesses: when BYU hasn't decided, the answer is "maybe".

   Use: const transfer = createTransferCheck(profile, { equivalencies, marriott, planner });
   (planner may be null when no major is picked.)
   ========================================================= */

function createTransferCheck(profile, { equivalencies, marriott, planner }) {
  const EVALUATION_REQUEST_URL = 'https://commtech.byu.edu/noauth/transferEquivalency/request/request.php';


  /* ---------------------------------------------------------
     1. Semesters and BYU's date codes
     --------------------------------------------------------- */

  // BYU year-term codes: year + 1 Winter, 3 Spring, 4 Summer, 5 Fall.
  const BYU_TERM_DIGIT = { W: '1', S: '3', F: '5' };
  const BYU_TERM_NAME = { 1: 'Winter', 3: 'Spring', 4: 'Summer', 5: 'Fall' };

  function byuCode({ term, year }) { return String(year) + BYU_TERM_DIGIT[term]; }
  function byuCodeLabel(code) {
    if (!code || code === '19001') return null;
    return `${BYU_TERM_NAME[code[4]] || 'Term ' + code[4]} ${code.slice(0, 4)}`;
  }

  // Reads what the student typed, like "Fall 2025" or "2025 fall".
  // BYU–Hawaii has no summer semester, so "Summer" is read as Spring.
  function parseSemester(text) {
    const t = String(text || '').toLowerCase();
    const year = (t.match(/\b(19|20)\d{2}\b/) || [])[0];
    const season = (t.match(/fall|winter|spring|summer/) || [])[0];
    if (!year || !season) return null;
    return { term: { fall: 'F', winter: 'W', spring: 'S', summer: 'S' }[season], year: Number(year) };
  }

  const termLabel = ({ term, year }) => `${{ F: 'Fall', W: 'Winter', S: 'Spring' }[term]} ${year}`;


  /* ---------------------------------------------------------
     2. Check one class against BYU's records
     --------------------------------------------------------- */

  function check(code, { grade = '', when = null } = {}) {
    const rows = equivalencies.classes.filter((r) => normCode(r.code) === normCode(code));
    const evaluationLink = { text: 'Request a BYU evaluation', href: EVALUATION_REQUEST_URL };

    if (!rows.length) {
      return { status: 'maybe', headline: 'Not evaluated by BYU yet',
        detail: 'BYU has no record for this BYU–Hawaii class. Ask BYU to evaluate it (free; BYU says it answers within three business days).',
        link: evaluationLink };
    }
    if (grade === 'E') {
      return { status: 'no', headline: 'Failed class', detail: 'A failing grade earns no credit to transfer.' };
    }

    // Pick BYU's evaluation for the semester the class was (or will be) taken.
    const latest = rows.reduce((a, b) => (b.validThrough > a.validThrough ? b : a));
    let row = latest;
    const notes = [];
    if (when) {
      const c = byuCode(when);
      row = rows.find((r) => r.validFrom <= c && c <= r.validThrough);
      if (!row) {
        const after = c > latest.validThrough;
        return { status: 'maybe', headline: after ? 'Outside BYU\'s evaluation dates' : 'Taken before BYU\'s current evaluation',
          detail: after
            ? `BYU's evaluation covers this class only through ${byuCodeLabel(latest.validThrough)}. Taken in ${termLabel(when)}, it will need a new evaluation. (Before then it ${describe(latest)}.)`
            : `BYU's evaluation of this class starts ${byuCodeLabel(latest.validFrom)}. Ask BYU how the ${termLabel(when)} version counts.`,
          link: evaluationLink };
      }
    } else {
      notes.push('Add the semester you took it on your Goals Profile for a more exact check.');
    }

    if (!row.accepted) {
      return { status: 'no', headline: 'Not accepted by BYU', detail: 'BYU doesn\'t accept this class for transfer credit.' };
    }
    if (['D+', 'D', 'D-'].includes(grade)) {
      return { status: 'maybe', headline: 'Elective credit only (grade below C-)',
        detail: 'BYU gives classes below C- elective credit, but not as an equal BYU course.' };
    }

    const validity = row.validThrough ? `BYU evaluation valid through ${byuCodeLabel(row.validThrough)}.` : '';
    if (row.byuEquivalent) {
      const fills = [...row.byuGE.map((g) => `GE: ${g}`), ...row.byuReligion.map((r) => `Religion: ${r}`)];
      return { status: 'counts', headline: `Counts as BYU ${row.byuEquivalent}`, byu: row.byuEquivalent, credits: row.credits,
        detail: [fills.length ? 'Fills ' + fills.join('; ') + '.' : '', validity, ...notes].filter(Boolean).join(' ') };
    }
    return { status: 'maybe', headline: 'Elective credit only',
      detail: ['Counts toward BYU\'s 120 credits, but not as a specific BYU course. The BYU major advisement center decides if it can fill a major requirement.', validity, ...notes].filter(Boolean).join(' ') };
  }

  function describe(row) {
    if (!row.accepted) return 'wasn\'t accepted';
    return row.byuEquivalent ? `counted as BYU ${row.byuEquivalent}` : 'counted as elective credit';
  }


  /* ---------------------------------------------------------
     3. Gather taken and planned classes
     --------------------------------------------------------- */

  function takenItems() {
    return profile.classesTaken.map((c) => {
      const when = parseSemester(c.semester);
      return { code: c.code, title: c.name, grade: c.grade, when, source: 'taken',
        result: check(c.code, { grade: c.grade, when }) };
    });
  }

  function plannedItems() {
    if (!planner) return [];
    const items = [];
    planner.buildPlan().semesters.forEach((s) => {
      s.courses.forEach((c) => {
        const when = { term: s.term, year: s.year };
        const result = c.placeholder
          ? { status: 'maybe', headline: 'Depends on the class you choose',
              detail: 'Most BYU–Hawaii religion classes count toward BYU religion hours. Check the one you pick in BYU\'s Transfer Equivalency Search.' }
          : check(c.code, { when });
        items.push({ code: c.code, title: c.title, when, source: 'planned', result });
      });
    });
    return items;
  }


  /* ---------------------------------------------------------
     4. BYU Marriott prerequisites
     --------------------------------------------------------- */

  // Which of the student's classes count as a given BYU course.
  function coveredBy(byuCourse, items) {
    return items.filter((i) => i.result.status === 'counts' && normCode(i.result.byu) === normCode(byuCourse));
  }

  // "3 credits from this list": the choices the student's classes already cover, how many
  // credits those are, and the other choices. A BYU course only counts once.
  function chooseStatus({ credits, from }, items) {
    const rows = from.map((item) => ({ item, ...prereqStatus(item, items) }));
    const covered = rows.filter((r) => r.status === 'counts');
    const counted = new Map();
    covered.forEach((r) => r.by.forEach((i) => counted.set(normCode(i.result.byu), Number(i.result.credits) || 0)));
    const have = [...counted.values()].reduce((a, b) => a + b, 0);
    return { credits, have, short: Math.max(0, credits - have), covered, others: rows.filter((r) => r.status !== 'counts') };
  }

  // One prerequisite line, e.g. "ACC 200", "IS 303 or CS 111", "GSCM 201 and GSCM 211".
  function prereqStatus(item, items) {
    const options = item.split(' or ').map((o) => o.split(' and '));
    const title = (c) => marriott.courseTitles[c] ? `${c}: ${marriott.courseTitles[c]}` : c;
    const label = options.map((parts) => parts.map(title).join(' and ')).join(', or ');

    if (options.every((parts) => parts.some((c) => marriott.nonTransferable.includes(c)))) {
      return { status: 'no', badge: 'Take at BYU', label, headline: 'Must be taken at BYU',
        detail: 'BYU Marriott doesn\'t evaluate transfer credit for this course.' };
    }
    for (const parts of options) {
      const found = parts.map((c) => coveredBy(c, items));
      if (found.every((f) => f.length)) {
        const all = found.flat();
        const taken = all.filter((i) => i.source === 'taken');
        const names = all.map((i) => `${i.code}${i.source === 'planned' ? ' (planned ' + termLabel(i.when) + ')' : ''}`).join(', ');
        return { status: 'counts', badge: 'Covered', label, by: all,
          headline: taken.length ? `Covered by your ${names}` : `Covered by ${names} in your plan`,
          detail: 'Transfer prerequisites must be graded and on your BYU transcript before the application deadline, and their grades are discounted one step on the application (for example, A to A-).' };
      }
    }
    return { status: 'maybe', badge: 'Not covered yet', label, headline: 'Not covered by your BYU–Hawaii classes yet',
      detail: 'None of your taken or planned BYU–Hawaii classes is listed by BYU as equal to this course. Plan to take it at BYU, or ask BYU to evaluate a BYU–Hawaii class.' };
  }

  return { check, takenItems, plannedItems, prereqStatus, chooseStatus, termLabel };
}


/* ---------------------------------------------------------
   How much a BYU–Hawaii class is worth at BYU (for the planner)
   Used to put classes that count at BYU first for students who
   transfer. Based only on BYU's own records:
     3 = counts as a BYU Marriott prerequisite for the student's program
     2 = counts as a specific BYU course
     1 = elective credit only, or a religion elective still to choose
     0 = not evaluated, not accepted, or outside BYU's dates
   Use: createPlanner(profile, data, { transferValue: transferValue(profile, { equivalencies, marriott }) })
   --------------------------------------------------------- */

function transferValue(profile, { equivalencies, marriott }) {
  const records = createTransferCheck(profile, { equivalencies, marriott, planner: null });

  // BYU courses that are prerequisites for the student's program (and can be
  // transferred). Worked out again if the student switches program.
  let cachedFor = null;
  let prereqs = new Set();
  function programPrereqs() {
    const name = AdvisorProfile.byuProgram(profile);
    if (name !== cachedFor) {
      const program = marriott.programs[name];
      const lines = program ? [...program.required, ...(program.chooseCredits ? program.chooseCredits.from : [])] : [];
      prereqs = new Set(lines
        .flatMap((line) => line.split(' or ').flatMap((option) => option.split(' and ')))
        .filter((c) => !marriott.nonTransferable.includes(c))
        .map(normCode));
      cachedFor = name;
    }
    return prereqs;
  }

  return (need) => {
    if (need.placeholder) return 1;
    const r = records.check(need.code);
    if (r.status === 'counts') return programPrereqs().has(normCode(r.byu)) ? 3 : 2;
    return r.status === 'maybe' && r.headline === 'Elective credit only' ? 1 : 0;
  };
}
