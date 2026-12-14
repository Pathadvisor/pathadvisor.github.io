/* Re-checks the class import reader against the sample pastes.
   Run from the project folder:  node tests/check-import.js
   The samples use made-up data only. */
const fs = require('fs');
const path = require('path');
const ClassImport = require('../js/engines/import-engine.js');
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '..', require('../js/shared/data-paths.js').byuhRequirements), 'utf8')).courses;

// What each sample should give: code|semester -> expected fields (checked defaults to true).
const expected = {
  'degree-audit.txt': {
    'STDEV 101|Fall 2025': { grade: 'A', credits: '2' },
    'REL 200|Fall 2025': { grade: 'A-', credits: '2' },
    'REL 225|Fall 2026': { grade: 'In progress', credits: '2' },
    'ACCT 200|Fall 2025': { grade: 'A', credits: '3' },
    'ACCT 210|Fall 2026': { grade: 'In progress', credits: '3' },
    'BUSM 186|Winter 2026': { grade: 'B+', credits: '3' },
    'MATH 121|Winter 2026': { grade: 'B', credits: '3' },
    'ECON 200|Winter 2026': { grade: 'B+', credits: '3' },
    'HIST 201|Winter 2026': { grade: 'A', credits: '3', matched: false },
    'ART 105|Winter 2026': { grade: '', checked: false, matched: false }
  },
  'transcript.txt': {
    'STDEV 101|Fall 2025': { grade: 'A', credits: '2' },
    'ACCT 200|Fall 2025': { grade: 'A', credits: '3', name: 'Principles of Accounting I' },
    'MATH 110|Fall 2025': { grade: 'B+', credits: '3' },
    'ENGL 101|Fall 2025': { grade: 'A-', credits: '3' },
    'REL 200|Fall 2025': { grade: 'A-', credits: '2' },
    'BUSM 186|Winter 2026': { grade: 'A', credits: '3' },
    'MATH 121|Winter 2026': { grade: 'B', credits: '3' },
    'ECON 200|Winter 2026': { grade: 'B+', credits: '3' },
    'PSYC 111|Winter 2026': { grade: 'P', credits: '3', matched: false },
    'ACCT 210|Fall 2026': { grade: 'In progress', credits: '3' },
    'BUSM 320|Fall 2026': { grade: 'In progress', credits: '3' }
  },
  'canvas-courses.txt': {
    'ACCT 210|Fall 2026': { grade: 'In progress', credits: '3' },
    'BUSM 320|Fall 2026': { grade: 'In progress', credits: '3' },
    'REL 225|Fall 2026': { grade: 'In progress', credits: '2' },
    'ACCT 200|Fall 2025': { grade: '', credits: '3' },
    'MATH 110|Fall 2025': { grade: '', credits: '3' },
    'ECON 200|Winter 2026': { grade: '', credits: '3' },
    'STDEV 101|Fall 2025': { grade: '', credits: '2' },
    'ACCT 301|Winter 2027': { checked: false }
  },
  'messy.txt': {
    'ACCT 200|Fall 2025': { grade: 'A', credits: '3' },
    'ACCT 210|Winter 2026': { grade: 'B+', credits: '3' },
    'MATH 107|Fall 2025': { grade: 'C', credits: '3' },
    'GEOG 101|Fall 2025': { grade: 'A-', credits: '3', matched: false, name: 'Intro to Geography (not in catalog)' },
    'ACCT 210|Fall 2026': { grade: 'A', credits: '3' }
  }
};

let problems = 0;
for (const [file, want] of Object.entries(expected)) {
  const text = fs.readFileSync(path.join(__dirname, 'import-samples', file), 'utf8');
  const got = ClassImport.parse(text, catalog);
  const byKey = new Map(got.map((c) => [`${c.code}|${c.semester}`, c]));
  const issues = [];
  for (const [key, fields] of Object.entries(want)) {
    const c = byKey.get(key);
    if (!c) { issues.push(`missing ${key}`); continue; }
    for (const [f, v] of Object.entries({ checked: true, matched: true, ...fields })) {
      if (c[f] !== v) issues.push(`${key}: ${f} is ${JSON.stringify(c[f])}, expected ${JSON.stringify(v)}`);
    }
  }
  for (const key of byKey.keys()) if (!(key in want)) issues.push(`unexpected ${key}`);
  problems += issues.length;
  console.log(`${issues.length ? '✗' : '✓'} ${file}: found ${got.length} classes${issues.length ? '\n    ' + issues.join('\n    ') : ''}`);
}

// Duplicates: a class already in the profile (same code and semester) is skipped.
const dup = ClassImport.isDuplicate([{ code: 'acct200', semester: 'fall 2025' }], { code: 'ACCT 200', semester: 'Fall 2025' });
const notDup = ClassImport.isDuplicate([{ code: 'ACCT 200', semester: 'Fall 2025' }], { code: 'ACCT 200', semester: 'Fall 2026' });
if (!dup || notDup) { problems++; console.log('✗ duplicate check'); } else console.log('✓ duplicate check');

console.log(problems ? `\n${problems} problem(s)` : '\nAll checks passed');
process.exit(problems ? 1 : 0);
