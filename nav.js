/* =========================================================
   Page menu: opens and closes the "More" panel on phones.
   The menu itself is plain links written into each page,
   so every link works even without this script.
   On laptops the same list is always visible as the sidebar.
   ========================================================= */
(() => {
  const more = document.querySelector('.tab-more');
  const menu = document.getElementById('nav-menu');
  if (!more || !menu) return;

  const closeButton = menu.querySelector('.nav-close');
  const laptop = matchMedia('(min-width: 960px)');
  const pageParts = document.querySelectorAll('body > header, body > main, body > footer');

  // A dim layer behind the panel; tapping it closes the panel.
  const scrim = document.createElement('div');
  scrim.className = 'nav-scrim';
  menu.before(scrim);

  function setOpen(open, { returnFocus = true } = {}) {
    document.body.classList.toggle('menu-open', open);
    more.setAttribute('aria-expanded', String(open));
    // While the panel is open, the page behind it can't be reached by Tab.
    pageParts.forEach((el) => { el.inert = open; });
    if (open) menu.querySelector('a').focus();
    else if (returnFocus) more.focus();
  }
  const isOpen = () => document.body.classList.contains('menu-open');

  more.addEventListener('click', () => setOpen(!isOpen()));
  closeButton.addEventListener('click', () => setOpen(false));
  scrim.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) setOpen(false);
  });
  // If the window grows to laptop size, the sidebar takes over.
  laptop.addEventListener('change', () => { if (laptop.matches && isOpen()) setOpen(false, { returnFocus: false }); });
})();
