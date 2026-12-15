/* =========================================================
   Friend testing
   1. The feedback link at the bottom of every page.
   2. "Try with a sample student" on the first visit to My Path, and the
      "Sample student" banner (with Clear sample) on every page.
   Load after profile-store.js.
   ========================================================= */

/* ---------------------------------------------------------
   THE ONE PLACE TO SET THE FEEDBACK LINK.
   It points to the "Path Advisor feedback" Google Form in
   Preston's Drive (no sign-in, no emails collected). Any
   https: or mailto: link works. If it's ever set to something
   else, pages show a plain line with no link, so friends never
   hit a broken page.
   --------------------------------------------------------- */
const FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfA6eG0VNbpnTpwWjFr7nxUB60qFex6zS4DYW6LtFQ_ZwYm-g/viewform';

(() => {
  const SAMPLE_FLAG = 'advisorSampleActive';     // '1' while the sample student is loaded
  const BACKUP_KEY = 'advisorProfileBackup';     // the student's own profile, kept while the sample is loaded
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    remove: (k) => { try { localStorage.removeItem(k); } catch { /* storage blocked */ } }
  };
  const sampleActive = () => store.get(SAMPLE_FLAG) === '1';

  /* ---- 1. Feedback, in every page's footer ---- */
  const footer = document.querySelector('.site-footer .container');
  if (footer) {
    const p = document.createElement('p');
    p.className = 'feedback';
    const ready = /^(https?:|mailto:)/.test(FEEDBACK_URL);
    p.append('Found something confusing or broken? ');
    if (ready) {
      const a = document.createElement('a');
      a.href = FEEDBACK_URL;
      a.textContent = 'Give feedback';
      if (FEEDBACK_URL.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; }
      p.append(a);
    } else {
      p.append('Tell the person who shared this app with you.');
    }
    footer.prepend(p);
  }

  /* ---- 2. The sample student ---- */
  function sampleProfile() {
    const year = new Date().getFullYear();
    return {
      version: 2,
      name: 'Sample Student (demo)',
      currentSchool: 'BYU–Hawaii',
      major: 'Business Management',
      concentration: 'Finance',
      path: 'transfer',
      transferSchool: 'BYU Provo',
      transferTerm: `F-${year + 1}`,
      careerGoal: 'Financial analyst',
      graduation: { month: '4', year: String(year + 3) },
      classesTaken: [
        { id: 'sample1', code: 'STDEV 101', name: 'Holokai Foundations', credits: 2, grade: 'A', semester: `Fall ${year - 1}` },
        { id: 'sample2', code: 'ACCT 200', name: 'Principles of Accounting I', credits: 3, grade: 'A-', semester: `Fall ${year - 1}` },
        { id: 'sample3', code: 'MATH 110', name: 'College Algebra', credits: 3, grade: 'B+', semester: `Fall ${year - 1}` },
        { id: 'sample4', code: 'REL 200', name: 'The Eternal Family', credits: 2, grade: 'A', semester: `Fall ${year - 1}` },
        { id: 'sample5', code: 'ENGL 101', name: 'Communication in Writing, Speaking, and Reading', credits: 3, grade: 'B', semester: `Winter ${year}` },
        { id: 'sample6', code: 'BUSM 186', name: 'Foundations of Data Analytics', credits: 3, grade: 'A', semester: `Winter ${year}` },
        { id: 'sample7', code: 'ACCT 210', name: 'Principles of Accounting II', credits: 3, grade: 'In progress', semester: `Fall ${year}` }
      ],
      updatedAt: new Date().toISOString()
    };
  }

  // Is there a profile the student made themselves (anything filled in)?
  function hasOwnProfile() {
    const raw = store.get(AdvisorProfile.STORAGE_KEY);
    if (!raw || sampleActive()) return false;
    try {
      return AdvisorProfile.isStarted(JSON.parse(raw));
    } catch { return false; }
  }

  function loadSample() {
    if (hasOwnProfile()) {
      const ok = confirm('Load a sample student?\n\nYour own profile will be put aside (not deleted). '
        + 'Choose "Clear sample" at the top of any page to bring it back.');
      if (!ok) return;
      if (!store.set(BACKUP_KEY, store.get(AdvisorProfile.STORAGE_KEY))) {
        alert('Could not put your profile aside, so the sample was not loaded. Your browser may be blocking storage.');
        return;
      }
    }
    store.set(AdvisorProfile.STORAGE_KEY, JSON.stringify(sampleProfile()));
    store.set(SAMPLE_FLAG, '1');
    // Open the sample at the top of My Path, not where the button was (my-path.js does the rest).
    history.scrollRestoration = 'manual';
    try { sessionStorage.setItem('openAtTop', '1'); } catch { /* storage blocked */ }
    scrollTo(0, 0);
    location.reload();
  }

  function clearSample() {
    const backup = store.get(BACKUP_KEY);
    if (backup) store.set(AdvisorProfile.STORAGE_KEY, backup);
    else store.remove(AdvisorProfile.STORAGE_KEY);
    store.remove(BACKUP_KEY);
    store.remove(SAMPLE_FLAG);
    location.reload();
  }

  // The "Try with a sample student" button (My Path, first visit only)
  const tryBox = document.getElementById('sample-try');
  if (tryBox) {
    tryBox.hidden = sampleActive() || hasOwnProfile();   // only for new visitors
    document.getElementById('sample-load').addEventListener('click', loadSample);
  }
  // Save and restore are for the student's own plan, so they wait until the sample is cleared.
  const backupCard = document.getElementById('backup');
  if (backupCard) backupCard.hidden = sampleActive();

  // The banner on every page while the sample is loaded
  const main = document.querySelector('main');
  if (sampleActive() && main) {
    const banner = document.createElement('section');
    banner.className = 'notice warning sample-banner';
    banner.setAttribute('aria-label', 'Sample student');
    const text = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = 'Sample student. ';
    text.append(strong, store.get(BACKUP_KEY)
      ? 'You\'re trying the app with made-up data. Your own profile is saved and comes back when you clear the sample.'
      : 'You\'re trying the app with made-up data.');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-secondary btn-small';
    button.textContent = 'Clear sample';
    button.addEventListener('click', clearSample);
    banner.append(text, button);
    main.prepend(banner);
  }
})();
