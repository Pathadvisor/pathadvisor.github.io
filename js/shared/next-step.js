/* =========================================================
   "Next" link at the end of every page
   - One path through the app, so students always know where to
     go after the page they're on.
   - Skips what doesn't apply: no Transfer Check for students
     who are staying.
   - Students who came from My Path go back there instead.
   Load after profile-store.js and data-paths.js.
   ========================================================= */
(() => {
  const main = document.querySelector('main');
  if (!main) return;

  // The pages a student can be sent to, and why to go there.
  const PAGES = {
    'profile.html': ['Goals Profile', 'Add this semester\'s classes to keep your plan up to date.'],
    'planner.html': ['Semester Planner', 'See which classes to take each semester.'],
    'transfer.html': ['Transfer Check', `See which classes count at ${DataFiles.schools.to}.`],
    'career.html': ['Career Timeline', 'See when to work on internships, clubs and your résumé.'],
    'radar.html': ['Recruiting Radar', 'Get reminders for recruiting and application dates.'],
    'resume.html': ['Résumé', 'Add what you\'ve done so it\'s ready when you need it.'],
    'gap.html': ['Job Gap Finder', 'Compare your skills with a real job posting.'],
    'friends.html': ['Plan with Friends', 'Share your plan by link and find classes to take together.']
  };

  // The main path, in order. The last page leads back to the first.
  const PATH = Object.keys(PAGES);
  // Pages beside the path, and where they lead.
  const SIDE = { 'import.html': 'profile.html', 'whatif.html': 'planner.html', 'ask.html': 'planner.html' };

  const here = location.pathname.split('/').pop() || 'index.html';

  // Set by my-path.js for this tab only.
  let fromMyPath = false;
  try { fromMyPath = sessionStorage.getItem('fromMyPath') === '1'; } catch { /* storage blocked */ }

  function nextPage(profile) {
    if (SIDE[here]) return SIDE[here];
    const path = PATH.filter((p) => p !== 'transfer.html' || p === here || !AdvisorProfile.isStaying(profile));
    const i = path.indexOf(here);
    return i === -1 ? null : path[(i + 1) % path.length];
  }

  const link = document.createElement('a');
  link.className = 'next-page';
  link.id = 'next-page';
  const text = document.createElement('span');
  const title = document.createElement('strong');
  const why = document.createElement('span');
  why.className = 'hint';
  text.append(title, why);
  link.append(text);
  link.insertAdjacentHTML('beforeend', '<span class="next-page-arrow"><svg class="icon" aria-hidden="true"><use href="assets/icons.svg#arrow-right"/></svg></span>');
  main.append(link);

  function render() {
    const profile = AdvisorProfile.load();
    let next = nextPage(profile);
    let reason = next && PAGES[next][1];
    // Nothing works without a major, so everything leads to the goals first.
    if (!profile.major) {
      next = here === 'profile.html' ? null : 'profile.html';
      reason = 'Choose your major first. Every other page uses it.';
      // These pages already show a "set up your profile" card.
      if (document.getElementById('setup-needed')) next = null;
    }
    if (profile.major && fromMyPath) {
      next = 'index.html';
      reason = 'See what to do this week.';
    }
    link.hidden = !next;
    if (!next) return;
    link.href = next;
    title.textContent = next === 'index.html' ? 'Back to My Path' : `Next: ${PAGES[next][0]}`;
    why.textContent = reason;
  }

  render();
  // The Goals Profile can change the next page (choosing a major, or staying).
  if (here === 'profile.html') document.addEventListener('change', render);
})();
