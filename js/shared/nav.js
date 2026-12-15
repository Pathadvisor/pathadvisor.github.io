/* =========================================================
   Menu and pop-ups, the same on every page
   - The menu is plain links written into each page, so it works
     even without this script.
   - Students who are transferring see Transfer; everyone else
     sees What If.
   - A button with data-dialog="more" opens the pop-up with that id.
   Load after profile-store.js.
   ========================================================= */

function drawMenu(profile = AdvisorProfile.load()) {
  const transfer = document.getElementById('nav-transfer');
  const whatif = document.getElementById('nav-whatif');
  const more = document.querySelector('.dock [data-dialog="more"]');
  if (!transfer) return;
  // The page you're on always keeps its place in the menu.
  transfer.hidden = !AdvisorProfile.isTransferring(profile) && !transfer.hasAttribute('aria-current');
  whatif.hidden = !transfer.hidden;
  const shown = document.querySelector('.dock a[aria-current]:not([hidden])');
  if (shown) more.removeAttribute('aria-current'); else more.setAttribute('aria-current', 'true');
}

(() => {
  drawMenu();
  // The Goals Profile can change the answer.
  document.addEventListener('change', () => setTimeout(drawMenu));

  document.querySelectorAll('[data-dialog]').forEach((button) => button.addEventListener('click', () => {
    document.getElementById(button.dataset.dialog).showModal();
  }));
  document.querySelectorAll('dialog').forEach((d) => {
    d.querySelector('.x').addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });   // a tap outside
  });
})();
