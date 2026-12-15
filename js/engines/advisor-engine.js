/* =========================================================
   Advisor questions engine (no page drawing here)
   Works out what a student should ask their advisor, by fixed
   rules, from their own plan and the official data. No AI.
   - Staying students never get a transfer question.
   - Undecided students only get questions that fit both paths.
   - Questions about transfer credit quote BYU's records and stay
     neutral: they never suggest dropping a class.
   - The copied text has no name and no grades.

   A question: { id, title, why, source }   (source: { text, href } or null)

   advisor.atByu is true once their first semester at BYU has started: their advisor is there now.

   Use: const advisor = createAdvisorQuestions(profile, { requirements, equivalencies, planner, transfer });
        advisor.questions();      advisor.text('the student\'s own question');
   ========================================================= */

function createAdvisorQuestions(profile, { requirements, equivalencies, planner, transfer }) {
  const MOST = 4;   // a short visit: the student's own question comes on top of these
  const RECORDS = { text: 'BYU\'s transfer records', href: equivalencies._about.source };
  const CATALOG = { text: 'BYU–Hawaii catalog', href: requirements.majors[profile.major].source };

  const RULES = { text: 'BYU–Hawaii catalog', href: requirements.university.source };

  const moving = AdvisorProfile.isTransferring(profile);
  const staying = AdvisorProfile.isStaying(profile);
  const start = moving ? planner.transferTerm() : null;
  const atByu = Boolean(start && new Date(start.year, start.month - 1, 1) <= new Date());

  const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
  const codesOf = (items) => [...new Set(items.map((i) => i.code))];
  const termOf = (s) => `${planner.termName(s.term)} ${s.year}`;
  const these = (codes, one, many) => (codes.length === 1 ? one : many);

  // Planned classes that BYU's records say count only as electives, or not at all
  function stillTake(next) {
    const items = transfer.plannedItems()
      // Without a first semester at BYU, the plan runs to graduation, so only the next semester is certain.
      .filter((i) => start || (i.when.term === next.term && i.when.year === next.year));
    const electives = codesOf(items.filter((i) => i.result.headline === 'Elective credit only'));
    const refused = codesOf(items.filter((i) => i.result.headline === 'Not accepted by BYU'));
    const all = [...electives, ...refused];
    if (!all.length) return null;
    return { id: 'still-take', source: RECORDS,
      title: `Should I still take ${these(all, all[0], `these ${all.length} classes`)} here if I'm transferring?`,
      why: ['BYU\'s records say',
        electives.length && `${and(electives)} ${these(electives, 'counts', 'count')} as elective credit, not as a specific BYU class`,
        electives.length && refused.length && 'and',
        refused.length && `${and(refused)} ${these(refused, 'isn\'t', 'aren\'t')} accepted for credit`].filter(Boolean).join(' ') + '.' };
  }

  // Classes BYU hasn't decided about: no record, or its review doesn't cover that semester
  function notDecided() {
    const items = [...transfer.takenItems().filter((i) => i.grade !== 'E'), ...(atByu ? [] : transfer.plannedItems())].filter((i) => i.result.link);
    if (!items.length) return null;
    const none = codesOf(items.filter((i) => i.result.headline === 'Not evaluated by BYU yet'));
    const dates = codesOf(items.filter((i) => i.result.headline !== 'Not evaluated by BYU yet')).filter((c) => !none.includes(c));
    const all = [...none, ...dates];
    const asked = all.every((c) => profile.byuAsked[normCode(c)]);
    return { id: 'not-decided', source: RECORDS,
      title: `How might BYU count ${these(all, all[0], `these ${all.length} classes`)}?`,
      why: [none.length && `BYU has no record of ${and(none)} yet.`,
        dates.length && `BYU's review of ${and(dates)} doesn't cover the semester in my plan.`,
        asked ? 'I\'ve asked BYU to check.' : `I can ask BYU to check ${these(all, 'it', 'them')}.`].filter(Boolean).join(' ') };
  }

  function questions() {
    const plan = planner.buildPlan();
    const semesters = atByu ? [] : plan.semesters.filter((s) => s.courses.length);
    const next = semesters[0];
    const last = semesters[semesters.length - 1];
    const list = [];

    if (next) {
      list.push({ id: 'next', source: CATALOG, title: `Are these the right classes for ${termOf(next)}?`,
        why: `${next.courses.map((c) => c.code).join(', ')} (${next.credits} credits).` });
    }
    if (moving) {
      if (next) list.push(stillTake(next));
      list.push(notDecided());
    }
    if (profile.major === 'Business Management' && !profile.concentration && !atByu) {
      list.push({ id: 'concentration', source: CATALOG, title: 'Which concentration fits my goals?',
        why: `${and(Object.keys(requirements.majors[profile.major].concentrations))} are the choices. My plan is missing those classes until I pick one.` });
    }
    if (moving && !atByu && plan.leftAtTransfer.length) {
      const n = plan.leftAtTransfer.length;
      list.push({ id: 'before-transfer', source: null, title: 'Should I finish anything else at BYU–Hawaii before I transfer?',
        why: `My plan leaves ${n} BYU–Hawaii ${n === 1 ? 'class' : 'classes'} unfinished. After I transfer, BYU's requirements apply instead.` });
    }
    if (!moving && plan.unplaced.length) {
      list.push({ id: 'no-room', source: null, title: `How can I fit in ${and(codesOf(plan.unplaced))}?`, why: 'My plan couldn\'t find a semester for everything.' });
    }
    if (staying) {
      list.push({ id: 'minors', source: RULES, title: 'Which minors or certificates fit my plan?',
        why: 'My degree needs two, from the other two Holokai categories. This plan doesn\'t include them yet.' });
      if (last && !plan.unplaced.length) {
        const goal = planner.graduationTerm();
        const late = goal && planner.termIndex(last) > planner.termIndex(goal);
        list.push(late
          ? { id: 'finish', source: null, title: `How could I still graduate in ${termOf(goal)}?`, why: `In my plan, the last required classes are in ${termOf(last)}, before adding minors or electives.` }
          : { id: 'finish', source: null, title: `Can I finish my required classes by ${termOf(last)}?`, why: 'That\'s when my plan has the last ones. It doesn\'t include minors or electives.' });
      }
    }
    if (!moving && !staying) {
      if (next) {
        list.push({ id: 'both-paths', source: null, title: 'Which of these classes help me whether I stay or transfer?', why: 'I haven\'t decided where I\'ll graduate.' });
        list.push({ id: 'decide-by', source: null, title: 'When should I decide, so I don\'t lose time or credits?',
          why: `For now, my plan assumes I stay at BYU–Hawaii through ${termOf(last)}.` });
      }
    }
    return list.filter(Boolean).slice(0, MOST);
  }

  // What gets copied. No name and no grades.
  function text(own = '') {
    const about = [`Major: ${profile.major}${profile.concentration ? `, ${profile.concentration}` : ''}`,
      moving && `Plan: ${atByu ? 'at' : 'transferring to'} BYU Provo${start ? `, starting ${start.label}` : ''}`].filter(Boolean);
    const list = questions().map((q) => [q.title, q.why, q.source && `(From the ${q.source.text.replace(/^BYU's/, 'BYU')}: ${q.source.href})`].filter(Boolean));
    if (own.trim()) list.push([own.trim()]);
    return ['Questions for my advisor', ...about, '',
      ...list.map(([title, ...rest], i) => [`${i + 1}. ${title}`, ...rest.map((r) => `   ${r}`)].join('\n'))].join('\n');
  }

  return { questions, text, atByu };
}
