/* =========================================================
   My Path engine (no page drawing here)
   Answers two questions for the My Path home:
     1. Where am I?        whereAmI()
     2. What should I do this week?   thisWeek()
   Nothing here is new advice. Items come from the Goals Profile,
   the semester planner, the résumé check-in, the Career Timeline
   and the Recruiting Radar, and keep their official source or
   their "tip" label.

   An item: { key, type, title, text, url, href, checkable, dateLabel, done }
     type      'official' (has a source link in url), 'tip', or 'app'
               (something to do in this app; href is the page)
     checkable true:  the student checks it off (AdvisorProfile.setDone)
               false: it goes away by itself once it's done in the app

   Use: const path = createMyPath(profile, { radarData, planner, timeline, radar });
        (planner, timeline and radar may be null when no major is picked.)
   ========================================================= */

function createMyPath(profile, { radarData, planner, timeline, radar }) {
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

  const staying = AdvisorProfile.isStaying(profile);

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
    const item = (key, title, text, href) => ({ key: `setup-${key}`, type: 'app', title, text, href, checkable: false });
    // Nothing else works without a major, so ask for that alone.
    if (!planner) return [item('major', 'Choose your major', 'Every plan in the app starts from it.', 'index.html')];
    const list = [];
    if (profile.major === 'Business Management' && !profile.concentration) {
      list.push(item('concentration', 'Choose your concentration', 'It decides which classes you need.', 'index.html'));
    }
    if (!profile.classesTaken.length) {
      list.push(item('classes', 'Add the classes you\'ve taken', 'Import them so your plan skips what you\'ve finished.', 'import.html'));
    }
    if (!staying && !profile.transferTerm) {
      list.push(item('transfer', 'Choose your first semester at BYU', 'It sets your application dates and where your BYU–Hawaii plan stops.', 'index.html'));
    }
    if (!profile.graduation.month || !profile.graduation.year) {
      list.push(item('graduation', 'Add your expected graduation', 'It helps check that your plan finishes on time.', 'index.html'));
    }
    if (!profile.careerGoal) {
      list.push(item('goal', 'Add a career goal', 'A rough idea is fine. You can change it any time.', 'index.html'));
    }
    return list;
  }

  function semesterItems(today) {
    const now = AdvisorProfile.currentSemester(today);
    const month = today.getMonth() + 1;
    const list = [];

    // Classes still marked "In progress" from a semester that's over.
    const waiting = profile.classesTaken.filter((c) => {
      const k = termKey(c.semester);
      return c.grade === 'In progress' && k && termIndexOf(k) < termIndexOf(now.key);
    });
    if (waiting.length) {
      list.push({ key: 'semester-grades', type: 'app', title: 'Add your final grades', checkable: false, href: 'index.html',
        text: `Still marked "In progress": ${waiting.map((c) => c.code).join(', ')}.` });
    }

    // Near the end of a semester: look back, then look ahead.
    const ending = [4, 6, 7, 8, 11, 12].includes(month);
    if (ending && !profile.resume.checkIns[now.key]) {
      list.push({ key: `checkin-${now.key}`, type: 'app', title: `Do your ${now.label} résumé check-in`, checkable: false, href: 'resume.html',
        text: 'Add what you did this semester while you remember it.' });
    }
    const next = !atByu(today) && planner && planner.buildPlan().semesters[0];
    if (ending && next) {
      const label = `${planner.termName(next.term)} ${next.year}`;
      list.push({ key: `plan-${next.term}-${next.year}`, type: 'app', title: `Look over your ${label} classes`, checkable: true, href: 'planner.html',
        text: 'Check them against the class schedule and with your advisor before you register.' });
    }
    return list;
  }

  function dateItems(today) {
    if (!radar) return [];
    const day = startOfDay(today);
    return radar.reminders()
      .filter((r) => r.date - day <= SOON_DAYS * DAY)
      // Reminders stay up all month, but a deadline that has passed is over.
      .filter((r) => r.id !== 'application-deadline' || r.date >= day)
      .map((r) => ({ key: r.key, type: r.type, title: r.title, text: r.text, url: r.url, dateLabel: r.dateLabel, checkable: true,
        urgent: r.date >= day && r.date - day <= URGENT_DAYS * DAY }));
  }

  // Career Timeline steps for "now": official ones first, then tips.
  function anytimeItems(today) {
    if (!timeline) return [];
    const steps = timeline.buildSteps(timeline.keyDates())
      .filter((s) => s.when === 'now' && !(atByu(today) && /^byuh/.test(s.source || '')));
    return [...steps.filter((s) => s.type === 'official'), ...steps.filter((s) => s.type !== 'official')]
      .map((s) => ({ key: `todo-${s.id}`, type: s.type, title: s.title, text: s.text, url: s.url, checkable: true }));
  }

  // Small habits that come back every week.
  function weeklyItems(today) {
    const week = AdvisorProfile.dayKey(startOfWeek(today));
    return radarData.weekly.map((w, i) => ({ key: `weekly-${i}-${week}`, type: w.type, title: w.text, text: '', checkable: true }));
  }

  function allItems(today) {
    const setup = setupItems();
    if (!planner) return setup;
    const dated = dateItems(today);
    return [...dated.filter((i) => i.urgent), ...setup, ...semesterItems(today), ...dated.filter((i) => !i.urgent),
      ...anytimeItems(today), ...weeklyItems(today)]
      .map((i) => ({ ...i, done: Boolean(i.checkable && profile.radarDone[i.key]) }));
  }


  /* ---------------------------------------------------------
     3. This week's short list
     What was checked off this week stays on the list, so three
     check-marks finish the week instead of pulling in more work.
     --------------------------------------------------------- */

  function thisWeek() {
    const today = new Date();
    const monday = AdvisorProfile.dayKey(startOfWeek(today));
    const all = allItems(today);
    const doneNow = all.filter((i) => {
      const day = i.done && profile.radarDone[i.key];
      return typeof day === 'string' && day >= monday;   // older check-offs are just "true"
    });
    const open = all.filter((i) => !i.done);
    const room = Math.max(0, WEEK_SIZE - doneNow.length);
    const picked = open.filter((i, n) => n < room || i.urgent);
    return {
      weekOf: monday,
      items: [...picked, ...doneNow],
      doneCount: doneNow.length,
      finished: !picked.length,
      more: open.filter((i) => !picked.includes(i))   // for students who want to keep going
    };
  }

  return { whereAmI, thisWeek };
}
