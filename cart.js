/* ==========================================================================
   cart.js: menu cards, cart drawer, WhatsApp order

   Loaded AFTER main.js (see index.html).
   You normally only edit CONFIG and MENU below.

   Sections
     1. CONFIG + MENU        your data
     2. Helpers              $, money format, storage
     3. Page setup           apply CONFIG to phone / WhatsApp links
     4. Cart drawer markup   built once and added to the page
     5. Village selection    shared with the picker in the delivery section
     6. Menu cards           category tabs + cards
     7. Cart state           add / remove / totals / render
     8. Drawer open / close
     9. Send the order to WhatsApp
    10. Buttons that open the cart or scroll to a section
   ========================================================================== */
(() => {
  'use strict';


  /* ------------------------------------------------------------------------
     1. CONFIG + MENU
     ------------------------------------------------------------------------ */
  const CONFIG = {
    whatsapp: '213557364078',
    phoneDisplay: '+213 557 36 40 78',  
    open: 11, close: 23,             
    currency: 'DA',
    fees: {},                        
    defaultFee: null                 
  };

  const MENU = [
    { id: 'p1', cat: 'pack', name: 'HAMBURGER', count: 5, price: 1000, img: 'burger.png', extra: { img: 'coke.png', label: '1 LITRE' } },
    { id: 'p2', cat: 'pack', name: 'HAMBURGER', count: 3, price: 650, img: 'burger.png', extra: { img: 'coke.png', label: '1 LITRE' } },
    { id: 'p3', cat: 'pack', name: 'HAMBURGER', count: 2, price: 450, img: 'burger.png', extra: { img: 'coke.png', label: '33 CL' } },
    { id: 'p4', cat: 'pack', name: 'CHEESE BURGER', count: 4, price: 1100, img: 'burger.png', extra: { img: 'coke.png', label: '1 LITRE' } },
    { id: 'p5', cat: 'pack', name: 'TACOS POULET', count: 2, price: 850, img: 'burger.png', extra: { img: 'coke.png', label: '1 LITRE' } },
    { id: 'p6', cat: 'pack', name: 'SANDWICH POULET', count: 3, price: 900, img: 'burger.png', extra: { img: 'coke.png', label: '1 LITRE' } },
    { id: 'h1', cat: 'hamburger', name: 'HAMBURGER CLASSIQUE', price: 250, img: 'burger.png' },
    { id: 'h2', cat: 'hamburger', name: 'CHEESE BURGER', price: 300, img: 'burger.png' },
    { id: 't1', cat: 'taco', name: 'TACOS POULET', price: 400, img: 'burger.png' },
    { id: 's1', cat: 'sandwich', name: 'SANDWICH POULET', price: 300, img: 'burger.png' },
    { id: 'b1', cat: 'boisson', name: 'COCA-COLA 1L', price: 150, img: 'coke.png' },
    { id: 'b2', cat: 'boisson', name: 'EAU MINÉRALE', price: 50, img: 'coke.png' }
  ];


    //  2. HELPERS

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const formatPrice = amount => amount.toLocaleString('fr-FR') + ' ' + CONFIG.currency;
  const findItem = id => MENU.find(item => item.id === id);
  const itemLabel = item => (item.count ? `Pack ${item.count} ` : '') + item.name;

  const isOpenNow = () => {
    const hour = new Date().getHours();
    return hour >= CONFIG.open && hour < CONFIG.close;
  };

  // localStorage that never crashes (private mode, storage full...)
  const store = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
    }
  };

  let basket = store.get('bf-cart', {});
  let customer = store.get('bf-cust', {});

  let toastTimer;
  function toast(message) {
    const element = $('.toast');
    element.textContent = message;
    element.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('show'), 2200);
  }


    //  3. PAGE SETUP: one place (CONFIG) controls every phone / WhatsApp link
  $$('a[href*="wa.me"]').forEach(link => (link.href = `https://wa.me/${CONFIG.whatsapp}`));
  $$('a[href^="tel:"]').forEach(link => (link.href = 'tel:+' + CONFIG.whatsapp));
  $$('span, p').forEach(element => {
    const isPlaceholderNumber = !element.children.length && element.textContent.trim() === '+213 123 456 789';
    if (isPlaceholderNumber) element.textContent = CONFIG.phoneDisplay;
  });


    //  4. CART DRAWER MARKUP (styles: section 9 of style.css)
  document.body.insertAdjacentHTML('beforeend', `
    <div class="cart-overlay"></div>
    <aside class="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title" inert>
      <div class="cart-head">
        <h2 id="cart-title">Votre commande</h2>
        <button type="button" class="cart-close" aria-label="Fermer le panier">✕</button>
      </div>
      <div class="cart-body">
        <div class="cart-lines"></div>
        <form class="cart-form" novalidate>
          <p class="cart-status"></p>
          <label>Nom<input name="name" autocomplete="name"></label>
          <label>Téléphone<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="05 55 12 34 56"></label>
          <label>Village de livraison<select name="village"></select></label>
          <label>Adresse ou repère (optionnel)<input name="addr" placeholder="Près de…, étage, maison…"></label>
          <label>Note (optionnel)<textarea name="note" rows="2"></textarea></label>
          <div class="cart-totals"></div>
          <p class="cart-error" role="alert"></p>
          <button type="submit" class="cart-send">Envoyer sur WhatsApp</button>
          <button type="button" class="cart-clear">Vider le panier</button>
        </form>
      </div>
    </aside>
    <div class="toast" role="status"></div>`);

  const drawer = $('.cart-drawer');
  const drawerOverlay = $('.cart-overlay');
  const form = $('.cart-form');
  const villageSelect = $('select[name=village]');


  /* ------------------------------------------------------------------------
     5. VILLAGE SELECTION
        single source of truth = the village buttons in the delivery section;
        the <select> in the drawer is built from them
        (the picker opens / closes in main.js)
     ------------------------------------------------------------------------ */
  villageSelect.innerHTML =
    '<option value="">Choisir votre village…</option>' +
    $$('.zone-group').map(group => {
      const zoneName = $('.zone-btn span', group).textContent;
      const options = $$('.village-btn', group)
        .map(button => `<option value="${button.dataset.value}">${button.textContent}</option>`)
        .join('');
      return `<optgroup label="${zoneName}">${options}</optgroup>`;
    }).join('');

  const markSelectedVillage = () => {
    $$('.village-btn').forEach(button => {
      button.classList.toggle('selected', button.dataset.value === customer.village);
    });
  };

  function selectVillage(value) {
    customer.village = value;
    store.set('bf-cust', customer);
    villageSelect.value = value;
    markSelectedVillage();
    render();
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('.village-btn');
    if (!button) return;
    selectVillage(button.dataset.value);
    toast(`Livraison à ${button.textContent.trim()}`);
  });
  villageSelect.addEventListener('change', () => selectVillage(villageSelect.value));

  // restore what the customer typed last time
  if (customer.village) villageSelect.value = customer.village;
  ['name', 'phone', 'addr'].forEach(field => {
    if (customer[field]) form.elements[field].value = customer[field];
  });
  form.addEventListener('input', () => {
    ['name', 'phone', 'addr'].forEach(field => (customer[field] = form.elements[field].value));
    store.set('bf-cust', customer);
  });
  markSelectedVillage();


  /* ------------------------------------------------------------------------
     6. MENU CARDS
     ------------------------------------------------------------------------ */
  const menuGrid = $('.menu-items');
  const categoryTabs = $$('.our-menu .buttons button');
  const categoryOf = tab => tab.textContent.trim().toLowerCase().replace(/s$/, '');   // "PACKS" -> "pack"

  // small +/- icons and cart icon used inside the cards
  const quantityIcon = withPlus => `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#000"/>
      <path d="M7 12h10${withPlus ? 'M12 7v10' : ''}" stroke="#ffc001" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  const CART_ICON = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 18a2 2 0 100 4 2 2 0 000-4zm10 0a2 2 0 100 4 2 2 0 000-4zM1 2v2h2l3.6 7.6-1.4 2.4A2 2 0 007 17h12v-2H7.4l1.1-2h7.5a2 2 0 001.7-1l3.6-6.5A1 1 0 0020.4 4H5.2l-.9-2z"/>
    </svg>`;

  const cardHTML = item => `
    <div class="item" role="listitem" data-id="${item.id}">
      <div class="burger-and-amount">
        <div class="img-container"><img src="./Assets/pics/${item.img}" alt="${item.name}" loading="lazy"></div>
        <div class="amount">
          ${item.count ? `<p aria-hidden="true">×<span>${item.count}</span></p>` : ''}
          <div class="food-name"><p>${item.name}</p><img src="./Assets/pics/brush.png" alt="" aria-hidden="true"></div>
        </div>
      </div>
      ${item.extra ? `
      <div class="additions">
        <span aria-hidden="true">+</span>
        <img src="./Assets/pics/${item.extra.img}" alt="">
        <div class="vertical-line" aria-hidden="true"></div>
        <p>${item.extra.label}</p>
      </div>` : ''}
<div class="price-row">
  <div class="price"><p>${formatPrice(item.price)}</p></div>
  <div class="quantity">
    <div class="div">
      <button type="button" data-act="dec" aria-label="Diminuer la quantité">${quantityIcon(false)}</button>
      <span class="qty" aria-live="polite">1</span>
      <button type="button" data-act="inc" aria-label="Augmenter la quantité">${quantityIcon(true)}</button>
    </div>
  </div>
</div>
      <button class="add" type="button" data-act="add" aria-label="Ajouter ${itemLabel(item)} à la commande">${CART_ICON}<p>Ajouter à la commande</p></button>
    </div>`;

  function showCategory(category) {
    categoryTabs.forEach(tab => {
      const isActive = categoryOf(tab) === category;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-pressed', isActive);
    });
    const items = MENU.filter(item => item.cat === category);
    menuGrid.innerHTML = items.length ? items.map(cardHTML).join('') : '<p class="empty-cat">Bientôt disponible.</p>';
  }

  categoryTabs.forEach(tab => tab.addEventListener('click', () => showCategory(categoryOf(tab))));
  showCategory(categoryOf(categoryTabs[0]));

  // + / - / "Ajouter" buttons inside the cards (one listener for all cards)
  menuGrid.addEventListener('click', event => {
    const button = event.target.closest('button[data-act]');
    if (!button) return;
    const card = button.closest('.item');
    const qty = $('.qty', card);
    const current = Number(qty.textContent);

    if (button.dataset.act === 'inc') qty.textContent = Math.min(20, current + 1);
    else if (button.dataset.act === 'dec') qty.textContent = Math.max(1, current - 1);
    else {
      addToBasket(card.dataset.id, current);
      qty.textContent = 1;
      toast('Ajouté à la commande');
    }
  });


  /* ------------------------------------------------------------------------
     7. CART STATE
     ------------------------------------------------------------------------ */
  Object.keys(basket).forEach(id => { if (!findItem(id)) delete basket[id]; });   // forget items removed from MENU

  const basketLines = () => Object.entries(basket)
    .map(([id, quantity]) => ({ item: findItem(id), quantity }))
    .filter(line => line.item);
  const basketCount = () => basketLines().reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = () => basketLines().reduce((sum, line) => sum + line.item.price * line.quantity, 0);
  const deliveryFee = () => CONFIG.fees[customer.village] ?? CONFIG.defaultFee;

  function saveBasket() {
    store.set('bf-cart', basket);
    render();
  }
  function addToBasket(id, quantity = 1) {
    basket[id] = Math.min(50, (basket[id] || 0) + quantity);
    saveBasket();
  }
  function setQuantity(id, quantity) {
    if (quantity <= 0) delete basket[id];
    else basket[id] = Math.min(50, quantity);
    saveBasket();
  }

  const lineHTML = ({ item, quantity }) => `
    <div class="cart-line" data-id="${item.id}">
      <div><strong>${itemLabel(item)}</strong><small>${formatPrice(item.price)} × ${quantity}</small></div>
      <div class="cart-qty">
        <button type="button" data-c="dec" aria-label="Diminuer">−</button>
        <span>${quantity}</span>
        <button type="button" data-c="inc" aria-label="Augmenter">+</button>
      </div>
      <b>${formatPrice(item.price * quantity)}</b>
    </div>`;

  const EMPTY_CART_HTML = `
    <div class="cart-empty">
      <p>Votre panier est vide.</p>
      <button type="button" class="cart-browse">Voir le menu</button>
    </div>`;

  function render() {
    const count = basketCount();
    const lines = basketLines();
    const total = subtotal();
    const fee = deliveryFee();

    // badges on the cart buttons
    $$('.order-nums').forEach(badge => (badge.textContent = count));
    $('#cart')?.setAttribute('aria-label', `Voir le panier, ${count} article${count > 1 ? 's' : ''}`);

    // lines (the form is hidden while the cart is empty)
    $('.cart-lines').innerHTML = lines.length ? lines.map(lineHTML).join('') : EMPTY_CART_HTML;
    form.style.display = lines.length ? '' : 'none';

    // totals
    const feeText = fee == null ? 'à confirmer' : fee ? formatPrice(fee) : 'Gratuite';
    $('.cart-totals').innerHTML =
      `<div><span>Sous-total</span><b>${formatPrice(total)}</b></div>` +
      `<div><span>Livraison</span><b>${feeText}</b></div>` +
      `<div class="grand"><span>Total</span><b>${formatPrice(total + (fee || 0))}${fee == null ? ' + livraison' : ''}</b></div>`;

    // closed-shop notice
    $('.cart-status').textContent = isOpenNow()
      ? ''
      : `Nous sommes fermés (ouvert de ${CONFIG.open}h à ${CONFIG.close}h). Votre commande sera traitée à l’ouverture.`;
  }

  // + / - inside the drawer, and the "Voir le menu" button of the empty cart
  drawer.addEventListener('click', event => {
    const stepper = event.target.closest('[data-c]');
    if (stepper) {
      const id = stepper.closest('.cart-line').dataset.id;
      setQuantity(id, (basket[id] || 0) + (stepper.dataset.c === 'inc' ? 1 : -1));
      return;
    }
    if (event.target.closest('.cart-browse')) {
      closeCart();
      scrollToSection('#menu');
    }
  });

  $('.cart-clear').addEventListener('click', () => {
    if (confirm('Vider le panier ?')) {
      basket = {};
      saveBasket();
    }
  });


  /* ------------------------------------------------------------------------
     8. DRAWER OPEN / CLOSE
     ------------------------------------------------------------------------ */
  let focusBeforeOpen;

  function openCart() {
    window.site?.closeMenu();               // main.js: close the sidebar first
    render();
    focusBeforeOpen = document.activeElement;
    drawer.inert = false;
    drawer.classList.add('open');
    drawerOverlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    $('.cart-close').focus();
  }

  function closeCart() {
    drawer.classList.remove('open');
    drawerOverlay.classList.remove('open');
    drawer.inert = true;
    document.body.style.overflow = '';
    focusBeforeOpen?.focus?.();
  }

  function scrollToSection(selector) {
    window.site?.closeMenu();
    $(selector)?.scrollIntoView({ behavior: 'smooth' });
  }

  drawerOverlay.addEventListener('click', closeCart);
  $('.cart-close').addEventListener('click', closeCart);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && drawer.classList.contains('open')) closeCart();
  });


  /* ------------------------------------------------------------------------
     PHONE NUMBERS: accepts any country
     returns the number in international form (+213557364078) or null if invalid
       0557364078 / 05 57 36 40 78 / 213557364078 / +213 557364078 / +213 0557364078
       +33 6 12 34 56 78 / 0033 6 12 34 56 78 / +1 (415) 555-2671 ...
     a number WITHOUT a country code is read as Algerian (05 / 06 / 07)
     ------------------------------------------------------------------------ */
  function normalizePhone(raw) {
    let p = raw.trim().replace(/[\s.\-()]/g, '');
    if (p.startsWith('00')) p = '+' + p.slice(2);                 // 0033... -> +33...
    if (/^0[567]\d{8}$/.test(p)) p = '+213' + p.slice(1);        // 0557364078 -> +213557364078
    else if (/^213[567]\d{8}$/.test(p)) p = '+' + p;             // 213557364078 -> +213557364078
    p = p.replace(/^\+2130/, '+213');                            // +213 0557... (extra zero)
    if (p.startsWith('+213')) return /^\+213[567]\d{8}$/.test(p) ? p : null;   // Algeria: strict
    return /^\+[1-9]\d{7,14}$/.test(p) ? p : null;               // anywhere else: 8 to 15 digits
  }

  /* ------------------------------------------------------------------------
     9. SEND THE ORDER TO WHATSAPP
     ------------------------------------------------------------------------ */
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const errorBox = $('.cart-error');
    const phone = normalizePhone(data.phone);

    // validation (see normalizePhone above)
    if (data.name.trim().length < 2) return (errorBox.textContent = 'Entrez votre nom.');
    if (!phone) return (errorBox.textContent = 'Numéro invalide. Exemples : 0557 36 40 78 ou +33 6 12 34 56 78.');
    if (!data.village) return (errorBox.textContent = 'Choisissez votre village de livraison.');
    errorBox.textContent = '';

    const village = villageSelect.selectedOptions[0];
    const total = subtotal();
    const fee = deliveryFee();

    const message = [
      '*Nouvelle commande — Bouzeguene Food*',
      '',
      `Client : ${data.name.trim()}`,
      `Téléphone : ${phone}`,
      `Zone : ${village.parentElement.label} — ${village.textContent}`,
      data.addr.trim() ? `Repère : ${data.addr.trim()}` : false,
      '',
      ...basketLines().map(({ item, quantity }) => `• ${quantity} × ${itemLabel(item)} — ${formatPrice(item.price * quantity)}`),
      '',
      `Sous-total : ${formatPrice(total)}`,
      `Livraison : ${fee == null ? 'à confirmer' : formatPrice(fee)}`,
      `*Total : ${formatPrice(total + (fee || 0))}*`,
      data.note.trim() ? `Note : ${data.note.trim()}` : false
    ].filter(line => line !== false).join('\n');

    const url = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(message)}`;
    if (!window.open(url, '_blank')) location.href = url;   // popup blocked -> same tab
    toast('Ouverture de WhatsApp…');
  });


  /* ------------------------------------------------------------------------
     10. BUTTONS THAT OPEN THE CART OR SCROLL TO A SECTION
     ------------------------------------------------------------------------ */
  const onClick = (selector, handler) => $$(selector).forEach(element => element.addEventListener('click', handler));

  const orderNow = () => {
    if (basketCount()) openCart();
    else {
      scrollToSection('#menu');
      toast('Choisissez vos plats d’abord');
    }
  };

  onClick('#cart, header .menu .cart', openCart);
  onClick('.order-laptop, header .order-now, .hero-buttons .order, .third-step button', orderNow);
  onClick('.hero-buttons .menu, .first-one button', () => scrollToSection('#menu'));
  onClick('.second-step button', () => scrollToSection('#delivery'));

  render();
})();
