/* =========================================================
   Class import reader
   Reads text pasted from a degree audit, an unofficial
   transcript or the Canvas "All Courses" page, and lists the
   classes it finds. It never invents anything: a grade, credit
   amount or semester is filled in only when it's in the text
   (or, for the name and credits, in the official catalog).
   Nothing here saves or sends data; import.js does the saving.
   ========================================================= */

const ClassImport = (() => {
  // Grades the Goals Profile accepts (same list as its Grade dropdown).
  const GRADES = ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'E', 'P', 'In progress'];
  // Other marks a record can show. They're never turned into a grade.
  const OTHER_MARKS = ['W', 'WF', 'UW', 'I', 'F', 'T', 'TR', 'CR', 'NC', 'AU', 'NR', 'NG'];
  const IN_PROGRESS = /\b(in[\s-]?progress|enrolled|currently\s+taking)\b|(^|\s)IP(\s|$)/i;

  // Letters + number that look like a course code but aren't one.
  const NOT_COURSES = new Set(['SAT', 'ACT', 'GPA', 'PAGE', 'ID', 'ROOM', 'BLDG', 'BOX', 'PO', 'HI', 'ZIP', 'TOTAL',
    'TERM', 'SECTION', 'SEC', 'UNIT', 'STEP', 'PHONE', 'FAX', 'APT', 'SUITE', 'HWY', 'RT', 'GRADE', 'CREDITS', 'HOURS']);
  // A course code: ECON 200, ECON-200, ECON200, BUSM 411R, with an optional section (ECON 200-01).
  const CODE = /\b([A-Z]{2,5})[ -]?(\d{3}[A-Z]?)(?:[-.]\d{1,3})?(?![\d.])/g;
  // Words that mean a code is only mentioned (a requirement still needed, a prerequisite...).
  const MENTION = /\b(still\s+needed|needed|needs?|required|requirement|remaining|not\s+(met|complete|completed|taken)|choose|select|pick|take|prereq\w*|co-?req\w*|recommended|planned|plan\s+to|options?|or\s*$|and\s*$|from\s*$|in\s*$|of\s*$)\b/i;

  const SEASONS = { fall: 'Fall', fa: 'Fall', f: 'Fall', winter: 'Winter', wi: 'Winter', w: 'Winter',
    spring: 'Spring', sp: 'Spring', summer: 'Summer', su: 'Summer' };
  const SEMESTER_PATTERNS = [
    /\b(Fall|Winter|Spring|Summer)\s*(?:Semester|Term|Session)?\s*,?\s*(20\d{2})\b/i,   // Fall 2025, Fall Semester 2025
    /\b(20\d{2})\s*[- ]?\s*(Fall|Winter|Spring|Summer)\b/i,                             // 2025 Fall
    /\b(FA|WI|SP|SU)\s?-?\s?(\d{2}|20\d{2})\b/,                                         // FA25, FA 2025
    /\b(F|W|SP|SU)-(20\d{2})\b/                                                         // F-2025 (as the planner writes it)
  ];

  const clean = (s) => String(s || '').replace(/[ \t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const normCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const prettyCode = (dept, num) => `${dept.toUpperCase()} ${num.toUpperCase()}`;

  // Finds a semester in some text and writes it as "Fall 2025". Returns '' if there isn't one.
  function findSemester(text) {
    for (const re of SEMESTER_PATTERNS) {
      const m = String(text || '').match(re);
      if (!m) continue;
      let [a, b] = [m[1], m[2]];
      if (/^\d/.test(a)) [a, b] = [b, a];             // "2025 Fall"
      const season = SEASONS[a.toLowerCase()];
      if (!season) continue;
      const year = b.length === 2 ? `20${b}` : b;
      return { semester: `${season} ${year}`, index: m.index, length: m[0].length };
    }
    return null;
  }
  const normSemester = (text) => (findSemester(text) || { semester: clean(text) }).semester.toLowerCase();

  // A grade token as the Goals Profile writes it, or null if it isn't one.
  function readGrade(token) {
    const t = token.toUpperCase();
    if (t === 'IP') return { grade: 'In progress' };
    const known = GRADES.find((g) => g.toUpperCase() === t);
    if (known) return { grade: known };
    if (OTHER_MARKS.includes(t)) return { grade: '', mark: t };
    return null;
  }

  // Reads one class from the text that follows its course code.
  function readRest(rest) {
    let text = ' ' + rest + ' ';
    const out = { name: '', credits: '', grade: '', mark: '', semester: '', inProgress: false };

    const sem = findSemester(text);
    if (sem) {
      out.semester = sem.semester;
      text = text.slice(0, sem.index) + ' | ' + text.slice(sem.index + sem.length);
    }
    if (IN_PROGRESS.test(text)) {
      out.inProgress = true;
      text = text.replace(IN_PROGRESS, ' | ');
    }

    // The name is the words before the first number, semester or column break.
    const tokens = text.replace(/^[\s:–—-]+/, '').split(/\s+/).filter(Boolean);
    const nameWords = [];
    let i = 0;
    for (; i < tokens.length; i++) {
      const tk = tokens[i];
      if (tk === '|' || /^\d+(\.\d+)?$/.test(tk)) break;
      nameWords.push(tk);
    }
    // Degree audits often put the grade just before the credits ("Principles of Accounting II A 3.0").
    // Only clear letter grades count here, so a Roman numeral like "Accounting I" stays in the name.
    const last = nameWords[nameWords.length - 1];
    if (nameWords.length > 1 && i < tokens.length && /^\d/.test(tokens[i]) && /^([A-D][+-]?|E|P|IP|W)$/i.test(last || '')) {
      const g = readGrade(nameWords.pop());
      out.grade = g.grade; out.mark = g.mark || '';
    }
    out.name = nameWords.join(' ').replace(/^[:\-–—\s]+|[:\-–—,;\s]+$/g, '').replace(/\s*\((?:section|sec\.?)\s*\d+\)$/i, '');

    // Credits: the first number after the name, from 0 to 12. A grade only counts if it comes after the credits.
    for (; i < tokens.length; i++) {
      const tk = tokens[i];
      if (/^\d{1,2}(\.\d{1,2})?$/.test(tk) && out.credits === '') {
        const n = Number(tk);
        if (n >= 0 && n <= 12) out.credits = String(n);
        continue;
      }
      if (out.credits !== '' && !out.grade && !out.mark) {
        const g = readGrade(tk.replace(/[,;]$/, ''));
        if (g) { out.grade = g.grade; out.mark = g.mark || ''; }
      }
    }
    if (out.inProgress && !out.grade && !out.mark) out.grade = 'In progress';
    return out;
  }

  // Splits a line into the classes on it. A code that comes after other words
  // (like "Prereq: ACCT 210") counts only if credits or a grade follow it.
  function classesOnLine(line) {
    const found = [];
    const matches = [...line.matchAll(CODE)].filter((m) => !NOT_COURSES.has(m[1]));
    matches.forEach((m, k) => {
      const end = k + 1 < matches.length ? matches[k + 1].index : line.length;
      const before = line.slice(k ? matches[k - 1].index + matches[k - 1][0].length : 0, m.index);
      const rest = readRest(line.slice(m.index + m[0].length, end));
      const hasData = rest.credits !== '' || rest.grade || rest.mark;
      if (MENTION.test(before) && !hasData) return;          // only mentioned, not taken
      if (k > 0 && !hasData) return;                        // a second code that's only a mention
      found.push({ code: prettyCode(m[1], m[2]), ...rest });
    });
    return found;
  }

  /**
   * Reads pasted text and returns the classes found.
   * catalog: the "courses" object from data/byuh/2026-27/byuh-requirements.json.
   * Each class: { code, name, credits, grade, semester, matched, checked, notes[] }
   */
  function parse(rawText, catalog = {}) {
    const catalogByCode = new Map(Object.keys(catalog).map((k) => [normCode(k), { code: k, ...catalog[k] }]));
    const lines = String(rawText || '').replace(/\r/g, '').split('\n').map(clean).filter(Boolean);
    let currentSemester = '';
    let canvasGroup = '';     // Canvas lists courses under Current, Past and Future Enrollments
    const byKey = new Map();

    for (const line of lines) {
      const canvas = line.match(/^(current|past|future)\s+enrollments?\b/i);
      if (canvas) { canvasGroup = canvas[1].toLowerCase(); continue; }

      const classes = classesOnLine(line);
      if (!classes.length) {
        const heading = findSemester(line);
        if (heading) currentSemester = heading.semester;   // e.g. "Fall Semester 2025" above a block of classes
        continue;
      }
      if (/\b(teacher|ta|teaching assistant|designer|observer)\b/i.test(line) && canvasGroup) continue; // not taken as a student

      for (const c of classes) {
        const official = catalogByCode.get(normCode(c.code));
        const notes = [];
        const item = {
          code: official ? official.code : c.code,
          name: official ? official.title : c.name,
          credits: c.credits !== '' ? c.credits : (official ? String(official.credits) : ''),
          grade: c.grade,
          semester: c.semester || (classes.length === 1 && findSemester(line)?.semester) || currentSemester,
          matched: Boolean(official),
          checked: true,
          notes
        };
        if (official && c.credits === '') notes.push('Credits from the BYU–Hawaii catalog.');
        if (c.mark === 'W' || c.mark === 'WF' || c.mark === 'UW') {
          item.checked = false;
          notes.push(`Marked ${c.mark} (withdrawn), so it isn't added unless you check it.`);
        } else if (c.mark) {
          notes.push(`Your record shows "${c.mark}", which isn't a grade on the list. Pick a grade or leave it blank.`);
        }
        if (canvasGroup === 'future') {
          item.checked = false;
          notes.push("Canvas lists this as a future course, so it isn't added unless you check it.");
        } else if (canvasGroup === 'current' && !item.grade) {
          item.grade = 'In progress';
          notes.push('Canvas lists this as a current course.');
        } else if (canvasGroup && !item.grade) {
          notes.push("Canvas doesn't show grades. Pick yours.");
        }
        if (!item.name) notes.push('Add the course name.');
        if (item.credits === '') notes.push('Add the credits.');
        if (!item.semester) notes.push('Add the semester if you know it.');

        // The same class in the same semester (repeated headers, two pages) is listed once.
        const key = normCode(item.code) + '|' + item.semester.toLowerCase();
        const prev = byKey.get(key);
        if (!prev || (!prev.grade && item.grade) || (prev.credits === '' && item.credits !== '')) byKey.set(key, item);
      }
    }
    return [...byKey.values()];
  }

  // True if the profile already has this class in the same semester.
  function isDuplicate(existing, item) {
    return existing.some((c) => normCode(c.code) === normCode(item.code)
      && normSemester(c.semester) === normSemester(item.semester));
  }

  return { GRADES, parse, isDuplicate, normCode, findSemester };
})();

if (typeof module !== 'undefined') module.exports = ClassImport;   // lets the test script use it
else window.ClassImport = ClassImport;
