/* ==========================================================================
   main.js: page behaviour (header, sidebar, village picker, footer, nav links)

   Loaded BEFORE cart.js (see index.html).
   Rebuilt from the HTML + CSS because the original file was lost.

   What this file needs from the HTML:
     header .strip              announcement bar (hides when you scroll)
     .menu-toggle               button that opens the sidebar
     header .menu               the sidebar            (class "active" = open)
     header .menu-overlay       dark layer behind it    (class "active" = visible)
     .zone-group                one delivery zone (button + village list)
     .overlay                   dark layer behind the open village list
     footer .links .button      one footer accordion on mobile (class "open")
     .year                      <span> that receives the current year

   What cart.js needs from this file:
     window.site.closeMenu()    closes the sidebar before the cart opens
   ========================================================================== */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];


  /* ------------------------------------------------------------------------
     1. HEADER: the announcement strip sits above the navbar, and both slide
        up when the page is scrolled (CSS: body.scrolled, --strip-height)
     ------------------------------------------------------------------------ */
  const strip = $('header .strip');

  function updateStripHeight() {
    document.documentElement.style.setProperty('--strip-height', strip.offsetHeight + 'px');
  }

  function updateScrolledState() {
    document.body.classList.toggle('scrolled', window.scrollY > 10);
  }

  updateStripHeight();
  updateScrolledState();
  window.addEventListener('load', updateStripHeight);     // fonts may change the height
  window.addEventListener('resize', updateStripHeight);   // the text can wrap on small screens
  window.addEventListener('scroll', updateScrolledState, { passive: true });


  /* ------------------------------------------------------------------------
     2. SIDEBAR MENU (mobile)
        "inert" keeps the closed sidebar out of the keyboard tab order
     ------------------------------------------------------------------------ */
  const sidebar = $('header .menu');
  const sidebarOverlay = $('header .menu-overlay');
  const menuToggle = $('.menu-toggle');

  function openMenu() {
    sidebar.inert = false;
    sidebar.classList.add('active');
    sidebarOverlay.classList.add('active');
    menuToggle.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    $('.cancel-icon', sidebar).focus({ preventScroll: true });
  }

  function closeMenu() {
    if (!sidebar.classList.contains('active')) return;
    const focusWasInside = sidebar.contains(document.activeElement);
    sidebar.classList.remove('active');
    sidebarOverlay.classList.remove('active');
    sidebar.inert = true;
    menuToggle.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    if (focusWasInside) menuToggle.focus({ preventScroll: true });
  }

  menuToggle.addEventListener('click', openMenu);
  sidebarOverlay.addEventListener('click', closeMenu);
  $('.cancel-icon', sidebar).addEventListener('click', closeMenu);
  $('.menu-closer button', sidebar).addEventListener('click', closeMenu);
  sidebar.addEventListener('click', event => {
    if (event.target.closest('a')) closeMenu();            // any link inside the sidebar closes it
  });
  // the toggle button disappears from 768px up, so close the sidebar if the window gets that wide
  window.matchMedia('(min-width: 768px)').addEventListener('change', event => {
    if (event.matches) closeMenu();
  });


  /* ------------------------------------------------------------------------
     3. VILLAGE PICKER (delivery section)
        one zone open at a time; .active-zone lifts it above the dark overlay
        (the chosen village itself is saved by cart.js)
     ------------------------------------------------------------------------ */
  const zoneGroups = $$('.zone-group');
  const zoneOverlay = $('.overlay');

  function closeZones() {
    zoneGroups.forEach(group => {
      group.classList.remove('active-zone');
      $('.zone-btn', group).setAttribute('aria-expanded', 'false');
      $('.villages', group).classList.add('hidden');
    });
    zoneOverlay.classList.remove('active');
  }

  function openZone(group) {
    closeZones();
    group.classList.add('active-zone');
    $('.zone-btn', group).setAttribute('aria-expanded', 'true');
    $('.villages', group).classList.remove('hidden');
    zoneOverlay.classList.add('active');
  }

  zoneGroups.forEach(group => {
    $('.zone-btn', group).addEventListener('click', () => {
      const isOpen = group.classList.contains('active-zone');
      isOpen ? closeZones() : openZone(group);
    });
  });
  zoneOverlay.addEventListener('click', closeZones);
  document.addEventListener('click', event => {
    if (event.target.closest('.village-btn')) closeZones(); // choosing a village closes the list
  });


  /* ------------------------------------------------------------------------
     4. FOOTER: link groups open/close on mobile
        (from 1224px up the buttons are hidden and the lists always show)
     ------------------------------------------------------------------------ */
  $$('footer .links .button > button').forEach(button => {
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => {
      const group = button.parentElement;
      const isOpen = group.classList.toggle('open');
      button.setAttribute('aria-expanded', String(isOpen));
    });
  });

  $$('.year').forEach(element => (element.textContent = new Date().getFullYear()));


  /* ------------------------------------------------------------------------
     5. ACTIVE NAV LINK
        click  -> the clicked link lights up immediately
        scroll -> the link of the section you are reading lights up
        (CSS: .active, see section 2 of style.css)
     ------------------------------------------------------------------------ */
  const navLinks = $$('.bigger-screen-menu-li a, .menu .nav-links a');
  const sectionIds = [...new Set(navLinks.map(link => link.hash.slice(1)))];
  const sections = sectionIds.map(id => document.getElementById(id)).filter(Boolean);

  function setActiveLink(id) {
    navLinks.forEach(link => {
      const isActive = link.hash.slice(1) === id;
      link.classList.toggle('active', isActive);
      if (isActive) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  // after a click, ignore scroll events for 1s so the smooth scroll does not flicker the highlight
  let scrollSpyPaused = false;
  let pauseTimer;
  navLinks.forEach(link => {
    link.addEventListener('click', () => {
      setActiveLink(link.hash.slice(1));
      scrollSpyPaused = true;
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(() => (scrollSpyPaused = false), 1000);
    });
  });

  function updateActiveLinkOnScroll() {
    if (scrollSpyPaused) return;
    const readingLine = window.innerHeight * 0.35;
    let current = sections[0].id;
    sections.forEach(section => {
      if (section.getBoundingClientRect().top <= readingLine) current = section.id;
    });
    const atPageBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atPageBottom) current = sections[sections.length - 1].id;
    setActiveLink(current);
  }

  window.addEventListener('scroll', updateActiveLinkOnScroll, { passive: true });
  updateActiveLinkOnScroll();


  /* ------------------------------------------------------------------------
     6. KEYBOARD + SHARED API
     ------------------------------------------------------------------------ */
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    closeMenu();
    closeZones();
  });

  window.site = { closeMenu };   // used by cart.js
})();
