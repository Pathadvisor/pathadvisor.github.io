/* =========================================================
   Semester cost engine (no page drawing here)
   Shared by the Semester Planner and What If pages.
   Uses official 2026–27 figures (data/shared/semester-costs.json):
     - tuition for BYU–Hawaii and BYU, member or non-member rate
     - living costs (food and housing, books, personal, transportation)
     - income given up by starting full-time work later
   Costs are estimates. Amounts are [low, high] ranges because the
   official food-and-housing figures are ranges.

   Use: const costs = createCostEstimator(profile, costData, planner);
   (planner keeps BYU–Hawaii semesters within the school's credit limit)
   ========================================================= */

function createCostEstimator(profile, data, planner = null) {
  const settings = () => ({ tuitionRate: 'member', living: 'onCampus', salary: null, ...(profile.costSettings || {}) });
  const rate = () => (settings().tuitionRate === 'nonMember' ? 'nonMember' : 'member');

  // The student's planned load (they're assumed to fill each semester).
  const load = () => profile.plannerSettings.creditsPerSemester;

  function tuitionFrom(table, credits) {
    const r = rate();
    if (credits >= table.fullTimeCredits) return table[r];
    if (table.partTime && credits >= table.partTime.fromCredits) return table.partTime[r];
    return Math.round(credits * table.perCredit[r]);
  }

  function livingFrom(school) {
    const choice = settings().living;
    // BYU has no "living with family" estimate: use its off-campus one.
    const l = school.living[choice] || school.living.offCampus;
    const other = l.books + l.personal + l.transportation;
    return [l.foodHousing[0] + other, l.foodHousing[1] + other];
  }

  // One BYU–Hawaii semester. term: 'F' | 'W' | 'S'.
  function byuhSemester(term, wanted = load()) {
    const credits = planner ? planner.loadFor(term, wanted) : wanted;
    const tuition = tuitionFrom(data.byuh.tuition[term === 'S' ? 'S' : 'FW'], credits);
    const living = livingFrom(data.byuh);
    return { tuition, living, total: [tuition + living[0], tuition + living[1]] };
  }

  // One BYU Fall or Winter semester.
  function byuSemester(credits = load()) {
    const tuition = tuitionFrom(data.byu.tuition.FW, credits);
    const living = livingFrom(data.byu);
    return { tuition, living, total: [tuition + living[0], tuition + living[1]] };
  }

  const salary = () => Number(settings().salary) || data.salary.amount;

  // Income given up when starting full-time work one semester later.
  function lostIncome(term) {
    return Math.round(salary() * data.monthsPerSemester[term === 'S' ? 'S' : 'F'] / 12);
  }

  // Total cost of a BYU–Hawaii plan's semesters (from planner.buildPlan()).
  function planCost(semesters) {
    return semesters.reduce((sum, s) => {
      const c = byuhSemester(s.term);
      return [sum[0] + c.total[0], sum[1] + c.total[1]];
    }, [0, 0]);
  }

  // When a semester ends (month number), to compare finish dates.
  const END_MONTH = { W: 4, S: 6, F: 12 };
  const finishKey = (s) => s.year * 12 + END_MONTH[s.term];

  // Income difference if school ends `months` later (negative = earlier).
  const incomeForMonths = (months) => Math.round(salary() * months / 12);

  return { settings, byuhSemester, byuSemester, lostIncome, planCost, finishKey, incomeForMonths, salary };
}

// "$7,958" or "$7,958–$9,060" for a [low, high] range.
function formatMoney(amount) {
  const one = (n) => '$' + Math.round(n).toLocaleString('en-US');
  if (Array.isArray(amount)) return amount[0] === amount[1] ? one(amount[0]) : `${one(amount[0])}–${one(amount[1])}`;
  return one(amount);
}
