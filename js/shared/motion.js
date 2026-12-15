/* =========================================================
   Motion: numbers that count up, the "Saved ✓" pop and small
   celebrations. Page scripts aren't changed: this only watches
   what they write on the page. When the device asks for
   reduced motion, numbers and messages just appear.
   ========================================================= */
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const watch = (el, fn) => new MutationObserver(fn).observe(el, { childList: true, characterData: true, subtree: true });

  // ---- 1. Summary numbers count up ----
  // Only text made of numbers ("21", "$14,744–$16,948"); words and dates like "Spring 2027" stay as they are.
  const NUMBERS_ONLY = /^[\s$\d.,–+-]*\d[\s$\d.,–+-]*$/;
  const written = new WeakMap(); // the last text this script wrote into each number
  const frames = new WeakMap();

  const split = (text) => text.split(/(\d[\d,]*(?:\.\d+)?)/); // odd items are the numbers
  const value = (part) => parseFloat(part.replace(/,/g, ''));
  const format = (n, like) => {
    const decimals = (like.split('.')[1] || '').length;
    return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: like.includes(',') });
  };

  function countUp(el, from, to) {
    const parts = split(to);
    const old = split(from);
    const start = (i) => (old.length === parts.length && NUMBERS_ONLY.test(from) ? value(old[i]) : 0);
    const began = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - began) / 700);
      const ease = 1 - Math.pow(1 - t, 3);
      const text = t < 1
        ? parts.map((p, i) => (i % 2 ? format(start(i) + (value(p) - start(i)) * ease, p) : p)).join('')
        : to;
      written.set(el, text);
      el.textContent = text;
      if (t < 1) frames.set(el, requestAnimationFrame(step));
    };
    cancelAnimationFrame(frames.get(el));
    frames.set(el, requestAnimationFrame(step));
  }

  document.querySelectorAll('.stat-number').forEach((el) => {
    let last = el.textContent.trim();
    watch(el, () => {
      const text = el.textContent.trim();
      if (text === written.get(el)) return; // our own frame
      const from = last;
      last = text;
      if (!calm.matches && NUMBERS_ONLY.test(text) && text !== from) countUp(el, from, text);
      celebrateNumber(el, text);
    });
  });

  // ---- 2. "Saved ✓" pops in, then fades away ----
  document.querySelectorAll('.save-status').forEach((el) => {
    let timer;
    let shown = '';
    watch(el, () => {
      clearTimeout(timer);
      const text = el.textContent.trim();
      const failed = /^could not/i.test(text);
      // Typing saves on every key: if the same message is already showing,
      // keep it on screen longer instead of popping it again.
      const stillShowing = text && text === shown && !el.classList.contains('is-gone');
      shown = text;
      if (stillShowing) {
        timer = setTimeout(() => el.classList.add('is-gone'), failed ? 6000 : 2600);
        return;
      }
      el.classList.remove('is-saved', 'is-error', 'is-gone');
      if (!text) return;
      void el.offsetWidth; // restart the pop animation (only for a new message now)
      el.classList.add(failed ? 'is-error' : 'is-saved');
      timer = setTimeout(() => el.classList.add('is-gone'), failed ? 6000 : 2600);
    });
  });

  // ---- 3. Small celebrations ----
  const COLORS = ['#A6D3FF', '#FF8A69', '#FFB0D0', '#FFD56B', '#A9E5C0'];
  function burst(anchor) {
    if (calm.matches || !anchor) return;
    const r = anchor.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    for (let i = 0; i < 16; i++) {
      const bit = document.createElement('span');
      bit.className = 'confetti';
      bit.setAttribute('aria-hidden', 'true');
      bit.style.left = `${x}px`;
      bit.style.top = `${y}px`;
      bit.style.background = COLORS[i % COLORS.length];
      document.body.append(bit);
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
      const reach = 40 + Math.random() * 50;
      bit.animate([
        { transform: 'translate(-50%, -50%)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * reach - 4}px, ${Math.sin(angle) * reach + 30}px) rotate(${Math.round(Math.random() * 360)}deg) scale(.6)`, opacity: 0 },
      ], { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.2, .7, .3, 1)' }).onfinish = () => bit.remove();
    }
  }

  // Planner: every class is planned ("Done"). Transfer Check: more classes count than last time.
  function celebrateNumber(el, text) {
    if (el.id === 'summary-finish' && text === 'Done') burst(el.closest('.stat'));
    if (el.id === 'summary-counts' && /^\d+$/.test(text)) {
      const key = 'advisorSeenCounts'; // separate from the saved profile
      let seen = NaN;
      try { seen = parseInt(localStorage.getItem(key), 10); localStorage.setItem(key, text); } catch {}
      if (Number(text) > (Number.isNaN(seen) ? 0 : seen)) setTimeout(() => burst(el.closest('.stat')), 600);
    }
  }

  // Recruiting Radar: checking off a step. Listens early ("capture"), before the
  // page redraws its list, so the confetti starts at the box that was checked.
  document.addEventListener('change', (e) => {
    const box = e.target;
    if (box.matches && box.matches('.radar-item input[type="checkbox"]') && box.checked) burst(box);
  }, true);
})();
