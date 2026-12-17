(() => {
  'use strict';
  const sidebar = document.querySelector('.sidebar');
  const nav = document.getElementById('nav');
  if (!sidebar || !nav || document.getElementById('mobileMenuToggle')) return;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'mobileMenuToggle';
  toggle.className = 'mobile-menu-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'nav');
  toggle.innerHTML = '<span class="menu-left"><span class="menu-icon" aria-hidden="true">☰</span><span class="menu-current">Dashboard</span></span><span class="menu-chevron" aria-hidden="true">⌄</span>';
  const brand = sidebar.querySelector('.brand');
  if (brand) brand.insertAdjacentElement('afterend', toggle);
  else sidebar.insertBefore(toggle, nav);
  const current = toggle.querySelector('.menu-current');
  const menuIcon = toggle.querySelector('.menu-icon');
  const setOpen = open => {
    sidebar.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    menuIcon.textContent = open ? '✕' : '☰';
  };
  toggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('menu-open')));
  nav.addEventListener('click', event => {
    const item = event.target.closest('[data-view]');
    if (!item) return;
    const label = item.querySelector('span');
    current.textContent = label ? label.textContent.trim() : item.textContent.trim();
    setOpen(false);
  });
  const active = nav.querySelector('[data-view].active');
  if (active) {
    const label = active.querySelector('span');
    if (label) current.textContent = label.textContent.trim();
  }
  window.addEventListener('resize', () => {
    if (window.innerWidth > 1100) setOpen(false);
  }, {passive:true});
})();