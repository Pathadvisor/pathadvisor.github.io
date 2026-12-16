/* =========================================================
   My Path engine (no page drawing here)
   Answers the questions on the My Path home:
     1. Where am I?                     whereAmI()
     2. What should I do this week?     thisWeek()
     3. Is anything wrong?              warning()
     4. Which dates are next?           comingUp()
     5. When would I graduate?          graduationEstimate(credits)
   Nothing here is new advice. Items come from the Goals Profile,
   the semester planner, the résumé check-in, the Career Timeline
   and the Recruiting Radar, and keep their official source or
   their "tip" label.

   An item: { key, type, title, text, url, href, checkable, dateLabel, done, action, canSkip }
     type      'official' (has a source link in url), 'tip', or 'app'
               (something to do in this app; href is the page)
     checkable true:  the student checks it off (AdvisorProfile.setDone)
               false: it goes away by itself once it's done in the app
     action    what the student can do on My Path itself: 'classes' (with
               classes and credits), 'grades' (with classes), 'resume' or 'link'
     meet      'office' or 'person' for steps that happen with people, so "Pick a time"
               makes sense. Never setup, grades, the résumé or deadlines.
     canSkip   true: "Not for me" may put it away. Never deadlines, grades or setup.

   Use: const path = createMyPath(profile, { radarData, planner, timeline, radar, transfer, costs, totals, plannerFor });
        (planner, timeline, radar and transfer may be null when no major is picked.)
        costs       createCostEstimator(profile, costData, planner)
        totals      credits a degree takes, from data/: { byuh: 120, byu: { totalCredits, residencyCredits } }
                    Leave byu out when there's no official source for it.
        plannerFor  (credits) => a planner for that many credits each semester
   ========================================================= */

function createMyPath(profile, { radarData, planner, timeline, radar, transfer = null, costs = null, totals = {}, plannerFor = null }) {
  const WEEK_SIZE = 3;        // a short list the student can finish
  const URGENT_DAYS = 14;     // a date this close always makes the list
  const SOON_DAYS = 30;       // later dates wait on the Recruiting Radar
  const DAY = 24 * 60 * 60 * 1000;

  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // Weeks start on Monday.
  function startOfWeek(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  }
  const termIndexOf = (key) => {
    const [term, year] = key.split('-');
    return Number(year) * 3 + ['W', 'S', 'F'].indexOf(term);
  };
  // "Fall 2026" -> 'F-2026'. Anything else the student typed -> null.
  function termKey(text) {
    const m = /^\s*(Winter|Spring|Fall)\s+(\d{4})\s*$/i.exec(text || '');
    return m ? `${m[1][0].toUpperCase()}-${m[2]}` : null;
  }

  const transferring = AdvisorProfile.isTransferring(profile);

  // Already started at BYU? Then BYU–Hawaii steps no longer apply.
  function atByu(today) {
    const t = planner && planner.transferTerm();
    return Boolean(t && new Date(t.year, t.month - 1, 1) <= today);
  }


  /* ---------------------------------------------------------
     1. Where the student is
     --------------------------------------------------------- */

  function whereAmI() {
    const today = new Date();
    const now = AdvisorProfile.currentSemester(today);
    // Semesters before this one that the student entered classes for.
    const past = new Set(profile.classesTaken.map((c) => termKey(c.semester))
      .filter((k) => k && termIndexOf(k) < termIndexOf(now.key)));
    const here = {
      credits: AdvisorProfile.creditsCompleted(profile),
      semestersDone: past.size,
      now: atByu(today) ? null : now.label,
      atByu: atByu(today),
      next: null, ahead: [], classesLeft: null, finish: null
    };
    if (!planner) return here;

    const plan = planner.buildPlan();
    const transfer = planner.transferTerm();
    const grad = planner.graduationTerm();
    here.ahead = plan.semesters.map((s) => ({ label: `${planner.termName(s.term)} ${s.year}`, credits: s.credits,
      courses: s.courses.map((c) => ({ code: c.code, title: c.title })) }));
    here.next = here.ahead[0] || null;
    here.classesLeft = plan.total - plan.leftAtTransfer.length;   // the rest are met at BYU, under BYU's rules
    // The end of this board: starting at BYU, or graduating.
    if (transfer) here.finish = { type: 'transfer', label: transfer.label };
    else if (grad) here.finish = { type: 'graduate', label: `${planner.termName(grad.term)} ${grad.year}` };
    return here;
  }


  /* ---------------------------------------------------------
     2. Everything the student could do now, most important first
     --------------------------------------------------------- */

  function setupItems() {
    const item = (key, title, text, href) => ({ key: `setup-${key}`, type: 'app', title, text, href, checkable: false, action: 'link' });
    // Nothing else works without a major, so ask for that alone.
    if (!planner) return [item('major', 'Choose your major', 'Every plan in the app starts from it.', 'start.html')];
    const list = [];
    if (profile.major === 'Business Management' && !profile.concentration) {
      list.push(item('concentration', 'Choose your concentration', 'It decides which classes you need.', 'profile.html'));
    }
    if (AdvisorProfile.needsClasses(profile)) {
      list.push(item('classes', 'Add the classes you\'ve taken', 'Import them so your plan skips what you\'ve finished.', 'import.html'));
    }
    if (!profile.path) {
      list.push(item('path', 'Choose where you\'ll graduate', 'Transfer, stay at BYU–Hawaii or not sure yet. Your steps and dates depend on it.', 'profile.html'));
    } else if (transferring && !profile.transferTerm) {
      list.push(item('transfer', 'Choose your first semester at BYU', 'It sets your application dates and where your BYU–Hawaii plan stops.', 'profile.html'));
    }
    if (!profile.graduation.month || !profile.graduation.year) {
      list.push(item('graduation', 'Add your expected graduation', 'It helps check that your plan finishes on time.', 'profile.html'));
    }
    if (!profile.careerGoal) {
      list.push(item('goal', 'Add a career goal', 'A rough idea is fine. You can change it any time.', 'profile.html'));
    }
    return list;
  }

  // Classes still marked "In progress" from a semester that's over.
  function waitingForGrades(today) {
    const now = AdvisorProfile.currentSemester(today);
    return profile.classesTaken.filter((c) => {
      const k = termKey(c.semester);
      return c.grade === 'In progress' && k && termIndexOf(k) < termIndexOf(now.key);
    });
  }

  function semesterItems(today) {
    const now = AdvisorProfile.currentSemester(today);
    const month = today.getMonth() + 1;
    const list = [];

    const waiting = waitingForGrades(today);
    // A key for each semester, so finished grades count toward the week they're added in.
    const newest = (a, b) => termIndexOf(b) - termIndexOf(a);
    const lastDone = Object.keys(profile.radarDone).filter((k) => /^grades-[WSF]-\d{4}$/.test(k))
      .sort((a, b) => String(profile.radarDone[b]).localeCompare(String(profile.radarDone[a])))[0];
    const gradesKey = waiting.length ? `grades-${waiting.map((c) => termKey(c.semester)).sort(newest)[0]}` : lastDone;
    if (gradesKey) {
      const several = new Set(waiting.map((c) => termKey(c.semester))).size > 1;
      const term = gradesKey.split('-')[1];
      list.push({ key: gradesKey, type: 'app', checkable: false, href: 'profile.html', action: 'grades',
        title: several || !planner ? 'Add your final grades' : `Add ${planner.termName(term)} grades`,
        text: waiting.length ? `Still marked "In progress": ${waiting.map((c) => c.code).join(', ')}.` : '',
        classes: waiting.map((c) => ({ id: c.id, code: c.code, title: c.name, credits: Number(c.credits) || 0 })) });
    }

    // Near the end of a semester: look ahead (registration comes first), then look back.
    const ending = [4, 6, 7, 8, 11, 12].includes(month);
    const next = !atByu(today) && planner && planner.buildPlan().semesters[0];
    if (ending && next && next.courses.length) {
      list.push({ key: `plan-${next.term}-${next.year}`, type: 'app', title: `Check ${planner.termName(next.term)} classes`, checkable: true, href: 'planner.html',
        text: 'Check them against the class schedule and with your advisor before you register.', action: 'classes', credits: next.credits,
        classes: next.courses.map((c) => ({ code: c.code, title: c.title, credits: c.credits,
          // What BYU's records say, for students who transfer.
          byu: transferring && transfer && !c.placeholder ? transfer.check(c.code, { when: { term: next.term, year: next.year } }).status : null })) });
    }
    const checkin = `checkin-${now.key}`;
    if (ending && (!profile.resume.checkIns[now.key] || profile.radarDone[checkin])) {
      list.push({ key: checkin, type: 'app', title: `Add ${[7, 8].includes(month) ? 'last' : 'this'} semester to your résumé`, checkable: false, href: 'resume.html',
        text: 'Add what you did this semester while you remember it.', action: 'resume', semester: now.key });
    }
    return list;
  }

  // Dates and facts are news ("Applications open"), so each step says what to do.
  // The official wording stays in the step's text.
  function stepTitle(id, title) {
    const program = AdvisorProfile.byuProgram(profile);
    return {
      'application-opens': `Start your BYU ${program} application`,
      'application-deadline': `Apply to BYU ${program}`,
      'early-admission': 'Apply early if you\'re ready',
      'internship-eligible': 'Look into a BYU–Hawaii internship',
      'fin-180': 'Look at FIN 180',
      'byuh-career-fair': 'Plan for the Career and Graduate Fair',
      'byu-recruiting-season': 'Get ready for BYU recruiting',
      'finance-recruiting': 'Get ready for finance recruiting',
      'peer-counselor': 'Meet your peer counselor',
      'tip-informational': 'Talk to someone in your dream job'
    }[id] || title;
  }

  function dateItems(today) {
    if (!radar) return [];
    const day = startOfDay(today);
    return radar.reminders()
      .filter((r) => r.date - day <= SOON_DAYS * DAY)
      // Reminders stay up all month, but a deadline that has passed is over.
      .filter((r) => r.id !== 'application-deadline' || r.date >= day)
      .map((r) => ({ key: r.key, id: r.id, type: r.type, title: stepTitle(r.id, r.title), action: 'link', canSkip: !/^application-/.test(r.id), text: r.text, url: r.url, dateLabel: r.dateLabel, checkable: true,
        urgent: r.date >= day && r.date - day <= URGENT_DAYS * DAY }));
  }

  // Steps that happen with people. 'office' is a campus office with its own hours.
  const MEET = { 'peer-counselor': 'office', pas: 'person', ohana: 'person', 'tip-informational': 'person', 'tip-professors': 'person' };

  // Career Timeline steps for "now": official ones first, then tips.
  function anytimeItems(today) {
    if (!timeline) return [];
    const steps = timeline.buildSteps(timeline.keyDates())
      .filter((s) => s.when === 'now' && !(atByu(today) && /^byuh/.test(s.source || '')));
    return [...steps.filter((s) => s.type === 'official'), ...steps.filter((s) => s.type !== 'official')]
      .map((s) => ({ key: `todo-${s.id}`, id: s.id, type: s.type, title: stepTitle(s.id, s.title), action: 'link', meet: MEET[s.id], canSkip: true, text: s.text, url: s.url, checkable: true }));
  }

  // Small habits that come back every week.
  function weeklyItems(today) {
    const week = AdvisorProfile.dayKey(startOfWeek(today));
    return radarData.weekly.map((w, i) => ({ key: `weekly-${i}-${week}`, type: w.type, checkable: true, action: 'link', canSkip: true, text: w.text,
      href: /Résumé/.test(w.text) ? 'resume.html' : undefined,
      title: /Handshake/.test(w.text) ? 'Check Handshake for new postings' : /Résumé/.test(w.text) ? 'Keep your résumé up to date' : w.text }));
  }

  function allItems(today) {
    const setup = setupItems();
    if (!planner) return setup;
    const dated = dateItems(today);
    // The answers the class plan depends on, then everything else. A graduation date and a
    // career goal can wait until the end. thisWeek() puts one real step before all of them.
    const steps = [...dated.filter((i) => i.urgent), ...semesterItems(today), ...dated.filter((i) => !i.urgent),
      ...anytimeItems(today), ...weeklyItems(today)];
    const canWait = (i) => ['setup-graduation', 'setup-goal'].includes(i.key);
    return [...setup.filter((i) => !canWait(i)), ...steps, ...setup.filter(canWait)]
      .map((i) => ({ ...i, done: Boolean(profile.radarDone[i.key]) && !(i.action === 'grades' && i.classes.length) }));
  }


  /* ---------------------------------------------------------
     3. This week's short list
     What was checked off this week stays on the list, so three
     check-marks finish the week instead of pulling in more work.
     --------------------------------------------------------- */

  // "Not for me" puts a step away for good (weekly habits too, whatever the week).
  // "I don't have them yet" puts grades away for a week.
  const awayKey = (item) => item.key.replace(/^(weekly-\d+)-.*/, '$1');
  function awayOn(item) {
    const day = profile.stepsAway[awayKey(item)];
    if (!day || item.action !== 'grades') return day || '';
    const [y, m, d] = String(day).split('-').map(Number);
    return startOfDay(new Date()) - new Date(y, m - 1, d) < 7 * DAY ? day : '';
  }
  function putAway(item, away = true) {
    if (away) profile.stepsAway[awayKey(item)] = AdvisorProfile.dayKey(new Date()); else delete profile.stepsAway[awayKey(item)];
  }

  function thisWeek() {
    const today = new Date();
    const monday = AdvisorProfile.dayKey(startOfWeek(today));
    const all = allItems(today);
    const thisWeekOnly = (day) => typeof day === 'string' && day >= monday;   // older check-offs are just "true"
    const doneNow = all.filter((i) => i.done && thisWeekOnly(profile.radarDone[i.key]));
    const waiting = all.filter((i) => !i.done && !awayOn(i));
    const first = waiting.filter((i) => !/^setup-/.test(i.key)).slice(0, 1);
    const open = [...first, ...waiting.filter((i) => !first.includes(i))];
    const room = Math.max(0, WEEK_SIZE - doneNow.length);
    // A missing concentration or first semester at BYU always gets a spot, however many steps are done.
    const held = open.filter((i) => ['setup-concentration', 'setup-transfer'].includes(i.key)).slice(0, room > 1 ? room - 1 : room);
    const others = open.filter((i) => !held.includes(i)).slice(0, room - held.length);
    const picked = open.filter((i) => held.includes(i) || others.includes(i) || i.urgent);
    return {
      weekOf: monday,
      items: [...picked, ...doneNow],
      doneCount: doneNow.length,
      finished: !picked.length,
      away: all.filter((i) => !i.done && thisWeekOnly(awayOn(i))),   // put away this week: can be undone
      more: open.filter((i) => !picked.includes(i))                  // for students who want to keep going
    };
  }


  /* ---------------------------------------------------------
     4. The one problem that matters most, or null
     --------------------------------------------------------- */

  function warning() {
    const today = new Date();
    if (!planner) return null;

    // Transferring: classes BYU has no record of.
    const unchecked = !transferring || !transfer ? [] : transfer.takenItems()
      .filter((i) => i.grade !== 'E' && i.result.headline === 'Not evaluated by BYU yet')
      .filter((i, n, list) => list.findIndex((x) => normCode(x.code) === normCode(i.code)) === n);
    const askedOn = (i) => profile.byuAsked[normCode(i.code)];
    const toAsk = unchecked.filter((i) => !askedOn(i));
    if (toAsk.length) {
      return { kind: 'byu-check', codes: toAsk.map((i) => i.code), url: toAsk[0].result.link.href };
    }

    // Asked in the last week: still waiting for BYU's answer.
    const recent = AdvisorProfile.dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7));
    const waiting = unchecked.filter((i) => askedOn(i) === true || askedOn(i) >= recent).map((i) => i.code);

    // Everyone: a class this semester whose grade decides if a planned class can be taken.
    const now = termIndexOf(AdvisorProfile.currentSemester(today).key);
    const current = profile.classesTaken.filter((c) => {
      const k = termKey(c.semester);
      return c.grade === 'In progress' && (!k || termIndexOf(k) === now);
    });
    const plan = atByu(today) ? [] : planner.buildPlan().semesters;
    for (const semester of plan) {
      const found = semester.courses.map((course) => ({ course, needs: gradeNeeds(course, current) })).filter((x) => x.needs.length)
        .sort((a, b) => b.needs.length - a.needs.length)[0];
      if (found) {
        return { kind: 'min-grade', course: found.course.code, title: found.course.title, needs: found.needs, waiting,
          semester: `${planner.termName(semester.term)} ${semester.year}` };
      }
    }

    // Nothing to do but wait for BYU's answer.
    return waiting.length ? { kind: 'byu-waiting', codes: waiting } : null;
  }

  // Classes in progress that a planned class needs a minimum grade in, when
  // nothing else the student has done already meets that prerequisite.
  function gradeNeeds(course, current) {
    const finished = profile.classesTaken.filter((c) => c.grade && !['In progress', 'E'].includes(c.grade));
    const needs = [];
    course.prereqs.forEach((options) => {
      const met = options.some((o) => (o.test && profile.plannerSettings.mathPlacement)
        || (o.course && finished.some((c) => normCode(c.code) === normCode(o.course)
          && (!o.minGrade || planner.gradeRank(c.grade) >= planner.gradeRank(o.minGrade)))));
      if (met) return;
      const option = options.find((o) => o.course && o.minGrade && current.some((c) => normCode(c.code) === normCode(o.course)));
      if (option && !needs.some((n) => normCode(n.code) === normCode(option.course))) needs.push({ code: option.course, minGrade: option.minGrade });
    });
    return needs;
  }

  // "I've asked BYU" about these classes, or undo it.
  function setAsked(codes, asked = true) {
    codes.forEach((code) => {
      if (asked) profile.byuAsked[normCode(code)] = AdvisorProfile.dayKey(new Date()); else delete profile.byuAsked[normCode(code)];
    });
  }


  /* ---------------------------------------------------------
     5. The next dates (Recruiting Radar), one of each kind
     --------------------------------------------------------- */

  function comingUp(count = 3) {
    if (!radar) return [];
    const day = startOfDay(new Date());
    const seen = new Set();
    return radar.reminders()
      .filter((r) => !profile.radarDone[r.key] && !profile.stepsAway[r.key])
      .filter((r) => !/ \d{1,2}, \d{4}/.test(r.dateLabel) || r.date >= day)
      .filter((r) => !seen.has(r.id) && seen.add(r.id))
      .slice(0, count)
      .map((r) => ({ id: r.id, key: r.key, type: r.type, title: r.title, text: r.text, url: r.url, dateLabel: r.dateLabel, ...howSoon(r, day) }));
  }

  // "16 weeks" or "5 months" away. A season with no set date keeps its name.
  function howSoon(r, day) {
    if (/check/i.test(r.dateLabel)) return { count: r.dateLabel.replace(/\s*\(.*/, ''), unit: '', soon: false };
    const unit = (n, name) => ({ count: String(n), unit: `${name}${n === 1 ? '' : 's'}` });
    const exact = / \d{1,2}, \d{4}/.test(r.dateLabel);
    const days = Math.round((r.date - day) / DAY);
    const months = (r.date.getFullYear() - day.getFullYear()) * 12 + r.date.getMonth() - day.getMonth();
    const soon = r.id === 'application-deadline' && days <= 120;
    if (exact && days === 0) return { count: 'Today', unit: '', soon };
    if (exact && days < 14) return { ...unit(days, 'day'), soon };
    if (exact && days < 120) return { ...unit(Math.floor(days / 7), 'week'), soon };
    return months <= 0 ? { count: 'Now', unit: '', soon } : { ...unit(months, 'month'), soon };
  }


  /* ---------------------------------------------------------
     6. When the student would graduate (an estimate)
     Counts credits only: finished, in progress, then the next
     planned semester, then `credits` in each one after that, up to
     the official total. BYU–Hawaii semesters stay within its credit
     limit. It never finishes before the planner does.
     --------------------------------------------------------- */

  const END = { W: ['April', 4], S: ['June', 6], F: ['December', 12] };
  const BYUH_LOAD = () => profile.plannerSettings.creditsPerSemester;

  function graduationEstimate(credits = BYUH_LOAD()) {
    const missing = [];
    if (!planner) missing.push('major');
    if (AdvisorProfile.needsClasses(profile)) missing.push('classes');
    if (!profile.graduation.month || !profile.graduation.year) missing.push('graduation');
    if (transferring && !profile.transferTerm) missing.push('transfer');
    if (missing.length) return { missing };
    const total = transferring ? totals.byu && totals.byu.totalCredits : totals.byuh;
    if (!total) return { missing, unknown: true };   // no official total to count toward

    const today = new Date();
    const now = AdvisorProfile.currentSemester(today);
    const sum = (list) => list.reduce((n, c) => n + (Number(c.credits) || 0), 0);
    const done = AdvisorProfile.creditsCompleted(profile);
    const waitingList = waitingForGrades(today);
    const waiting = sum(waitingList);
    const current = sum(profile.classesTaken.filter((c) => c.grade === 'In progress' && !waitingList.includes(c)));
    let left = Math.max(0, total - done - waiting - current);

    // Credits that must still be earned at BYU itself, whatever transfers.
    const there = atByu(today);
    const residency = transferring && !there ? totals.byu.residencyCredits || 0 : 0;

    const plan = planner.buildPlan().semesters;
    const planned = (t) => (plan.find((s) => s.term === t.term && s.year === t.year) || {}).credits;
    const segments = [['done', done], ['waiting', waiting], ['now', current]].filter(([, n]) => n).map(([kind, n]) => ({ kind, credits: n }));
    const semesters = [];
    let atByuCredits = 0;
    let finish = { term: now.key[0], year: Number(now.key.slice(2)) };
    let t = planner.firstPlanTerm(today);
    for (let i = 0; i < 60 && (left > 0 || atByuCredits < residency); i++, t = planner.nextTerm(t)) {
      const here = !transferring || planner.beforeTransfer(t);
      // BYU–Hawaii semesters follow the student's plan. At BYU, count Fall and Winter.
      if (here ? !profile.plannerSettings.terms[t.term] : t.term === 'S') continue;
      const first = here && !semesters.length;
      const load = !here ? credits : (first && planned(t)) || planner.loadFor(t.term, transferring ? BYUH_LOAD() : credits);
      const n = Math.min(load, Math.max(left, here ? 0 : residency - atByuCredits));
      if (n <= 0) continue;
      left = Math.max(0, left - n);
      if (!here) atByuCredits += n;
      semesters.push({ ...t, credits: n, byu: !here });
      segments.push({ kind: first ? 'next' : 'later', credits: n, label: `${planner.termName(t.term)} ${t.year}` });
      finish = { term: t.term, year: t.year };
    }
    if (left > 0) return { missing: ['semesters'] };   // no semesters chosen on the planner

    // Never sooner than the planner's last semester at this pace.
    const paced = (plannerFor && !transferring ? plannerFor(credits) : planner).buildPlan().semesters;
    const last = paced[paced.length - 1];
    const heldByPlan = Boolean(last && planner.termIndex(last) > planner.termIndex(finish));
    if (heldByPlan) finish = { term: last.term, year: last.year };

    // Compared with the student's goal, in semesters they'd attend.
    const goal = planner.graduationTerm();
    const later = planner.termIndex(finish) > planner.termIndex(goal);
    const [from, to] = later ? [goal, finish] : [finish, goal];
    const between = [];
    for (let x = planner.nextTerm(from); planner.termIndex(x) <= planner.termIndex(to); x = planner.nextTerm(x)) {
      const here = !transferring || planner.beforeTransfer(x);
      if (here ? profile.plannerSettings.terms[x.term] : x.term !== 'S') between.push({ ...x, byu: !here });
    }
    const cost = costs ? between.map((x) => (x.byu ? costs.byuSemester(credits) : costs.byuhSemester(x.term, credits)).total)
      .reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]) : null;

    return {
      missing, total, done, waiting, current, credits, segments, semesters, heldByPlan, transferring,
      // Semesters where the school's limit is lower than `credits`.
      limited: !transferring && semesters.slice(1).some((s) => planner.loadFor(s.term, credits) < credits),
      // Attending now, but no classes added for it, so its credits aren't counted.
      notAdded: !there && !current && profile.plannerSettings.terms[now.key[0]] ? now.label : null,
      next: segments.find((x) => x.kind === 'next') || null,
      toGo: segments.filter((x) => x.kind === 'later').reduce((n, x) => n + x.credits, 0),
      finish: { ...finish, label: `${END[finish.term][0]} ${finish.year}` },
      difference: later ? between.length : -between.length,      // semesters after (+) or before (-) the goal
      cost                                                       // of those semesters, [low, high]
    };
  }

  return { whereAmI, thisWeek, putAway, warning, setAsked, comingUp, graduationEstimate };
}
