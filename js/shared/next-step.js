/* =========================================================
   The link at the end of every page: back to My Path, where the
   student's next step is. Without a major nothing works yet, so
   it leads to the Goals Profile instead.
   Load after profile-store.js.
   ========================================================= */
(() => {
  const main = document.querySelector('main');
  if (!main) return;
  const onProfile = location.pathname.endsWith('/profile.html');

  const link = document.createElement('a');
  link.className = 'next-page';
  link.id = 'next-page';
  const title = document.createElement('strong');
  link.append(title);
  link.insertAdjacentHTML('beforeend', '<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#arrow-right"/></svg>');
  main.append(link);

  function render() {
    const ready = Boolean(AdvisorProfile.load().major);
    // These pages already ask for the major themselves.
    link.hidden = !ready && (onProfile || Boolean(document.getElementById('setup-needed')));
    link.href = ready ? 'index.html' : 'profile.html';
    title.textContent = ready ? 'Back to My Path' : 'Choose your major first';
  }
  render();
  if (onProfile) document.addEventListener('change', render);
})();
