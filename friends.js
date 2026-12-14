/* =========================================================
   Plan with Friends page
   - A student copies a share link that holds their name, major
     and the BYU–Hawaii classes in their Semester Planner.
   - The plan is in the part of the link after "#", which browsers
     never send to the website, so nothing is stored online.
   - Friends' plans are saved in this browser (profile.friends)
     and compared with the student's own plan.
   Uses: profile-store.js, planner-engine.js, transfer-engine.js,
   data/byuh-requirements.json (official BYU–Hawaii catalog data).
   ========================================================= */

const $ = (id) => document.getElementById(id);
let profile = AdvisorProfile.load();
let requirements = null;
let planner = null;
let incoming = null;          // a friend's plan from the link this page was opened with

const MAX_FRIENDS = 20;

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;   // textContent keeps shared text safe
  return e;
}

/* ---------------------------------------------------------
   1. My plan, and turning a plan into a link and back
   --------------------------------------------------------- */

// The student's planned classes by semester: [{ term: 'F-2027', courses: ['ACCT 201', ...] }]
// Real catalog classes only (not placeholders like "Religion elective 1").
function myPlan() {
  return planner.buildPlan().semesters
    .map((s) => ({ term: `${s.term}-${s.year}`, courses: s.courses.filter((c) => Object.hasOwn(requirements.courses, c.code)).map((c) => c.code) }))
    .filter((s) => s.courses.length);
}

function termLabel(key) {
  const [t, y] = key.split('-');
  return `${planner.termName(t)} ${y}`;
}
const termRank = (key) => { const [t, y] = key.split('-'); return Number(y) * 3 + TERM_ORDER.indexOf(t); };

// Text -> base64 that is safe inside a link (works for names like "Mālia").
function encode(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

function shareLink() {
  const now = new Date();   // local date, so an evening share in Hawaii isn't dated tomorrow
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const plan = {
    v: 1,
    n: profile.shareName.trim() || 'A friend',
    m: profile.major,
    c: profile.concentration || '',
    d: today,
    s: myPlan().map((s) => [s.term, s.courses])
  };
  return `${location.origin}${location.pathname}#plan=${encode(plan)}`;
}

// Reads a shared link (or just the part after "plan="). Anything that
// doesn't look like a real plan is left out. Returns null if unreadable.
function readShared(text) {
  const m = String(text).match(/plan=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  let raw;
  try { raw = decode(m[1]); } catch { return null; }
  if (!raw || raw.v !== 1 || !Array.isArray(raw.s)) return null;
  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const semesters = raw.s.slice(0, 20)
    .filter((s) => Array.isArray(s) && /^[FWS]-\d{4}$/.test(s[0]) && Array.isArray(s[1]))
    .map(([term, codes]) => ({ term, courses: codes.filter((c) => typeof c === 'string' && Object.hasOwn(requirements.courses, c)).slice(0, 12) }))
    .filter((s) => s.courses.length);
  return {
    name: str(raw.n, 40) || 'A friend',
    major: str(raw.m, 60),
    concentration: str(raw.c, 60),
    sharedOn: /^\d{4}-\d{2}-\d{2}$/.test(raw.d) ? raw.d : '',
    semesters
  };
}

/* ---------------------------------------------------------
   2. Comparing plans
   --------------------------------------------------------- */

// Classes both students plan to take: same semester, or different semesters.
function compare(friend) {
  const mine = new Map();
  myPlan().forEach((s) => s.courses.forEach((c) => mine.set(c, s.term)));
  const together = [];
  const apart = [];
  friend.semesters.forEach((s) => s.courses.forEach((code) => {
    if (!mine.has(code)) return;
    const item = { code, title: requirements.courses[code].title, mine: mine.get(code), theirs: s.term };
    (item.mine === item.theirs ? together : apart).push(item);
  }));
  const byTerm = (a, b) => termRank(a.mine) - termRank(b.mine) || a.code.localeCompare(b.code);
  return { together: together.sort(byTerm), apart: apart.sort(byTerm) };
}

function studyLine(f) {
  return f.major ? f.major + (f.concentration ? ` (${f.concentration})` : '') : 'Major not listed';
}
function sharedDate(f) {
  if (!f.sharedOn) return '';
  const [y, m, d] = f.sharedOn.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ---------------------------------------------------------
   3. Show it on the page
   --------------------------------------------------------- */

function courseItem(c, friendName) {
  const li = el('li', 'course');
  const left = el('div');
  left.append(el('span', 'course-code', c.code), document.createTextNode(' ' + c.title));
  if (c.mine !== c.theirs) {
    left.append(el('span', 'course-note', `You: ${termLabel(c.mine)} · ${friendName}: ${termLabel(c.theirs)}`));
  }
  li.append(left);
  return li;
}

function renderFriends() {
  const box = $('friend-list');
  box.innerHTML = '';
  if (!profile.friends.length) {
    box.append(el('p', 'hint', 'No friends added yet. When a friend sends you their share link, open it or paste it above.'));
    return;
  }
  profile.friends.forEach((f) => {
    const { together, apart } = compare(f);
    const card = el('article', 'friend');
    const head = el('div', 'friend-head');
    const who = el('div');
    who.append(el('h3', '', f.name), el('p', 'hint', studyLine(f) + (f.sharedOn ? ` · shared ${sharedDate(f)}` : '')));
    const remove = el('button', 'btn btn-secondary btn-small', 'Remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Remove ${f.name}`);
    remove.addEventListener('click', () => removeFriend(f.id));
    head.append(who, remove);
    card.append(head);

    if (!together.length && !apart.length) {
      card.append(el('p', '', 'No planned classes in common.'));
    }
    if (together.length) {
      card.append(el('h4', '', `Same semester (${together.length})`));
      const list = el('ul', 'course-list');
      // Grouped by semester, so it reads like a schedule.
      let last = '';
      together.forEach((c) => {
        if (c.mine !== last) { list.append(el('li', 'friend-term', termLabel(c.mine))); last = c.mine; }
        list.append(courseItem(c, f.name));
      });
      card.append(list);
    }
    if (apart.length) {
      card.append(el('h4', '', `Different semesters (${apart.length})`));
      const list = el('ul', 'course-list');
      apart.forEach((c) => list.append(courseItem(c, f.name)));
      card.append(list);
      card.append(el('p', 'hint', 'To take one of these together, one of you would move it. Check prerequisites and when it\'s offered, and ask your advisor first.'));
    }
    box.append(card);
  });
}

function save(message) {
  try {
    AdvisorProfile.save(profile);
    $('save-status').textContent = message || '';
    return true;
  } catch {
    $('save-status').textContent = 'Could not save. Your browser may be blocking storage.';
    return false;
  }
}

/* ---------------------------------------------------------
   4. Adding and removing friends
   --------------------------------------------------------- */

// A friend who shares again (same name and major) replaces their old plan.
function addFriend(friend) {
  const same = profile.friends.findIndex((f) => f.name === friend.name && f.major === friend.major);
  if (same < 0 && profile.friends.length >= MAX_FRIENDS) {
    return `You can add up to ${MAX_FRIENDS} friends. Remove one first.`;
  }
  const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...friend };
  if (same >= 0) profile.friends[same] = entry;
  else profile.friends.push(entry);
  if (!save()) return 'Could not save. Your browser may be blocking storage.';
  renderFriends();
  return same >= 0 ? `Updated ${friend.name}'s plan.` : `Added ${friend.name}.`;
}

function removeFriend(id) {
  const f = profile.friends.find((x) => x.id === id);
  profile.friends = profile.friends.filter((x) => x.id !== id);
  save(f ? `Removed ${f.name}.` : '');
  renderFriends();
}

// Clears the plan out of the address bar, so a refresh doesn't ask again.
function clearHash() {
  history.replaceState(null, '', location.pathname + location.search);
}

function setUpIncoming() {
  if (!location.hash.includes('plan=')) return;
  incoming = readShared(location.hash);
  const card = $('incoming');
  card.hidden = false;
  if (!incoming) {
    $('incoming-text').textContent = 'This share link couldn\'t be read. Ask your friend to copy it again.';
    $('incoming-add').hidden = true;
    $('incoming-skip').textContent = 'OK';
  } else {
    const count = incoming.semesters.reduce((n, s) => n + s.courses.length, 0);
    $('incoming-text').textContent = `${incoming.name} (${studyLine(incoming)}) shared a plan with ${count} BYU–Hawaii classes. Add it to see which classes you could take together?`;
  }
  $('incoming-add').addEventListener('click', () => {
    $('save-status').textContent = addFriend(incoming);
    card.hidden = true;
    clearHash();
  });
  $('incoming-skip').addEventListener('click', () => {
    card.hidden = true;
    clearHash();
  });
}

function setUpShare() {
  const name = $('share-name');
  // Default: the first name from the Goals Profile.
  name.value = profile.shareName || (profile.name || '').trim().split(/\s+/)[0] || '';
  profile.shareName = name.value;
  name.addEventListener('input', () => {
    profile.shareName = name.value;
    save();
    $('link-box').hidden = true;
    $('copy-status').textContent = '';
  });
  $('share-count').textContent = String(myPlan().reduce((n, s) => n + s.courses.length, 0));

  $('copy-link').addEventListener('click', async () => {
    const link = shareLink();
    $('share-link').value = link;
    $('link-box').hidden = false;
    try {
      await navigator.clipboard.writeText(link);
      $('copy-status').textContent = 'Copied. Text or message it to a friend.';
    } catch {
      $('share-link').select();
      $('copy-status').textContent = 'Copy the link below and send it to a friend.';
    }
  });

  $('add-friend').addEventListener('click', () => {
    const text = $('friend-link').value.trim();
    const friend = text ? readShared(text) : null;
    if (!friend) {
      $('add-status').textContent = text ? 'That doesn\'t look like a share link. Ask your friend to copy it again.' : 'Paste a share link first.';
      return;
    }
    $('add-status').textContent = addFriend(friend);
    $('friend-link').value = '';
  });
}

/* ---------------------------------------------------------
   5. Start: load the official data, then draw the page
   --------------------------------------------------------- */

function showSetup(message) {
  $('setup-message').textContent = message;
  $('setup-needed').hidden = false;
  $('friends').hidden = true;
}

const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });

Promise.all([
  getJSON('data/byuh-requirements.json'),
  getJSON('data/byu-transfer-equivalencies.json'),
  getJSON('data/byu-marriott-prerequisites.json')
])
  .then(([req, equivalencies, marriott]) => {
    requirements = req;
    if (!requirements.majors[profile.major]) {
      showSetup('Pick your major on the Goals Profile and add the classes you\'ve taken, so your Semester Planner has a plan to share. If a friend sent you a link, open it again after that.');
      return;
    }
    planner = createPlanner(profile, requirements, { transferValue: transferValue(profile, { equivalencies, marriott }) });
    $('friends').hidden = false;
    setUpShare();
    setUpIncoming();
    renderFriends();
  })
  .catch(() => {
    showSetup('The course data couldn\'t load. If you opened this page straight from a file on your computer, use the online version instead (browsers block data files opened that way).');
  });
