/* Yang Editions — shared: nav, footer, cart, helpers. Loads after data/*.js */
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // prices are shown in the currency the gallery listed them in: S$ for SGD, US$ for USD
  const SYM = { SGD: 'S$', USD: 'US$' };
  const money = (n, cur) => { cur = cur || window.SITE.currency; return (SYM[cur] || cur + ' ') + Number(n).toLocaleString('en-SG', { minimumFractionDigits: 0 }); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const page = document.body.dataset.page || '';

  // ---------- page wrapper ----------
  // Everything on the page lives in #site > #site-scroll so the whole page can step back when the menu card arrives.
  // Normally both are plain blocks and the window scrolls as usual; only while the menu is open does #site become a fixed, scaled frame.
  const site = document.createElement('div'); site.id = 'site';
  const scroller = document.createElement('div'); scroller.id = 'site-scroll';
  [...document.body.children].forEach(el => { if (el.tagName !== 'SCRIPT' && !['fdrawer', 'fdrawer-overlay'].includes(el.id)) scroller.appendChild(el); });
  site.appendChild(scroller); document.body.prepend(site);

  // ---------- nav + footer ----------
  // The wordmark draws its A's without the crossbar (a Λ); screen readers still hear "Yang Editions".
  const WORDMARK = '<span aria-hidden="true">Y<span class="a">Λ</span>NG EDITIONS</span>';
  const nav = document.createElement('header'); nav.id = 'nav';
  const ICON = {
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l1 13H5L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  };
  nav.innerHTML = `<div class="left">
      <button class="ib" id="open-menu" aria-label="Menu">${ICON.menu}<span>Menu</span></button>
      <a class="ib txt-link" href="shop.html"><span>Shop all</span></a>
    </div>
    <a class="wm" href="index.html" aria-label="Yang Editions home">${WORDMARK}</a>
    <div class="right">
      <a class="txt" href="contact.html">Contact Us</a>
      <a class="ib" href="shop.html?wish=1" aria-label="Saved pieces">${ICON.heart}<b id="wish-count" style="display:none"></b></a>
      <button class="ib" id="open-cart" aria-label="Open cart">${ICON.bag}<b id="cart-count">0</b></button>
    </div>
    <nav class="row" aria-label="Sections"><a href="artists.html">Artists</a><a href="shop.html">Shop all</a><a href="about.html">About us</a><a href="contact.html">Contact us</a></nav>`;
  scroller.prepend(nav);
  // menu card
  const menu = document.createElement('nav'); menu.id = 'menu'; menu.setAttribute('aria-label', 'Menu');
  const on = (p) => page === p || (p === 'artists' && page.startsWith('artist')) || (p === 'shop' && (page.startsWith('shop') || page === 'product')) ? ' class="on"' : '';
  menu.innerHTML = `<header><span>Menu</span><button id="close-menu" aria-label="Close menu">Close</button></header>
    <div class="in">
      <ul class="main">
        <li><a href="index.html"${on('home')}>Home</a></li>
        <li><a href="artists.html"${on('artists')}>Artists</a></li>
        <li><a href="shop.html"${on('shop')}>Shop</a></li>
        <li><a href="about.html"${on('about')}>About us</a></li>
        <li><a href="contact.html"${on('contact')}>Contact</a></li>
      </ul>
      <h4>Artists</h4>
      <ul class="sub">${(window.ARTISTS || []).map(a => `<li><a href="artist.html?a=${a.slug}">${esc(a.name)}</a></li>`).join('')}</ul>
      <h4>Shop</h4>
      <ul class="sub"><li><a href="shop.html">All pieces</a></li><li><a href="shop.html?wish=1">Saved pieces</a></li><li><a href="shop.html?cat=Apparel">Apparel</a></li><li><a href="shop.html?cat=Wall%20Art">Wall art</a></li></ul>
    </div>`;
  document.body.append(menu); menu.inert = true;
  $$('.main li, h4, .sub li', menu).forEach((el, i) => el.style.setProperty('--i', i));   // the rows arrive one after another
  // Opening: freeze the page into a fixed frame at its current scroll position, then let it step back while the card slides in.
  let menuY = 0, menuT;
  const B = document.body.classList;
  const openMenu = () => { if (B.contains('menu')) return; clearTimeout(menuT);
    if (!B.contains('menu-live')) { menuY = scrollY; B.add('menu-live'); scroller.scrollTop = menuY; }
    void site.offsetWidth; B.add('menu'); menu.inert = false; };
  const closeMenu = () => { if (!B.contains('menu')) return;
    B.remove('menu'); menu.inert = true;
    menuT = setTimeout(() => { const y = scroller.scrollTop; B.remove('menu-live'); scrollTo({ top: y, behavior: 'instant' }); }, 920); };
  $('#open-menu').onclick = openMenu; $('#close-menu').onclick = closeMenu;
  // while the card is out, a click anywhere on the stepped-back page closes it
  site.addEventListener('click', e => { if (B.contains('menu')) { e.preventDefault(); e.stopPropagation(); closeMenu(); } }, true);
  // On the home page the nav sits clear and white over the hero picture, with a row of links under the wordmark,
  // and turns back into the white bar once the next section has covered the picture.
  const dark = document.querySelector('[data-dark]'), heroNext = document.body.classList.contains('has-hero') ? document.getElementById('carousel') : null;
  const solid = () => { if (B.contains('menu-live')) return;
    const over = !!heroNext && heroNext.getBoundingClientRect().top > 70;
    nav.classList.toggle('over', over); nav.classList.toggle('solid', !over && scrollY > 40);
    if (dark) { const y = scrollY + 30, top = dark.offsetTop; nav.classList.toggle('dark', y >= top && y < top + dark.offsetHeight); } };
  addEventListener('scroll', solid, { passive: true }); addEventListener('resize', solid); solid();

  const foot = document.createElement('footer'); foot.className = 'site';
  const artistsLinks = (window.ARTISTS || []).slice(0, 6).map(a => `<li><a href="artist.html?a=${a.slug}">${esc(a.name)}</a></li>`).join('');
  foot.innerHTML = `<div class="top">
      <div><div class="wm" aria-label="Yang Editions">${WORDMARK}</div></div>
      <div><h4>Artists</h4><ul>${artistsLinks}<li><a href="artists.html">All artists</a></li></ul></div>
      <div><h4>Shop</h4><ul><li><a href="shop.html">Shop by artist</a></li><li><a href="shop.html?artist=basquiat">Basquiat</a></li><li><a href="shop.html?cat=Apparel">Apparel</a></li><li><a href="shop.html?cat=Wall%20Art">Wall art</a></li></ul></div>
      <div><h4>Visit</h4><ul><li>${esc(window.SITE.address)}</li><li>${esc(window.SITE.hours)}</li><li><a href="mailto:${esc(window.SITE.orderEmail)}">${esc(window.SITE.orderEmail)}</a></li><li><a href="https://instagram.com/${esc(window.SITE.instagram)}" target="_blank" rel="noopener">@${esc(window.SITE.instagram)}</a></li></ul></div>
    </div>
    <div class="bottom"><span>© ${new Date().getFullYear()} Yang Editions · Singapore</span><span><a href="#top">Back to top</a></span></div>`;
  // service strip: four quiet columns just above the footer, on every page
  const svc = document.createElement('section'); svc.className = 'services';
  const SVC = {
    truck: '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M2 7h13v10H2zM15 11h5l3 3v3h-8"/><circle cx="7" cy="19" r="2"/><circle cx="19" cy="19" r="2"/></svg>',
    store: '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M3 10l2-5h16l2 5M4 10v11h18V10M3 10h20M11 21v-6h4v6"/></svg>',
    phone: '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M8 3l3 5-2 2a12 12 0 0 0 7 7l2-2 5 3-2 4C12 21 5 14 4 5z"/></svg>',
    lock: '<svg viewBox="0 0 26 26" aria-hidden="true"><rect x="4" y="11" width="18" height="12" rx="1"/><path d="M8 11V8a5 5 0 0 1 10 0v3"/></svg>',
  };
  const S = window.SITE;
  svc.innerHTML = `<div class="in">
      <div>${SVC.truck}<h4>Delivery</h4><p>Islandwide delivery in Singapore, free above ${money(S.freeShippingOver)}.</p></div>
      <div>${SVC.store}<h4>Collect in person</h4><p>Collect free from Yang Gallery. We email you when your piece is ready.</p></div>
      <div>${SVC.phone}<h4>Client service</h4><p>${esc(S.hours)}.<br><a href="contact.html">Contact us</a></p></div>
      <div>${SVC.lock}<h4>Authenticity</h4><p>Every piece is sourced from the artist's studio or official estate.</p></div>
    </div>`;
  if (page === 'home') scroller.append(svc);   // the service strip belongs on the home page only
  scroller.append(foot);

  // ---------- toast ----------
  const toast = document.createElement('div'); toast.id = 'toast'; document.body.append(toast);
  let tt; const say = m => { toast.textContent = m; toast.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove('on'), 2200); };

  // ---------- cart ----------
  const KEY = 'ye-cart';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const save = c => localStorage.setItem(KEY, JSON.stringify(c));
  const prod = id => (window.PRODUCTS || []).find(p => p.id === id);
  const cart = {
    items: load(),
    add(id, opt, qty = 1) {
      const k = this.items.find(i => i.id === id && i.opt === opt);
      if (k) k.qty += qty; else this.items.push({ id, opt, qty });
      save(this.items); render(); say('Added to cart'); open();
    },
    set(id, opt, qty) { const k = this.items.find(i => i.id === id && i.opt === opt); if (!k) return; k.qty = qty; if (qty <= 0) this.items = this.items.filter(i => i !== k); save(this.items); render(); },
    clear() { this.items = []; save(this.items); render(); },
    lines() { return this.items.map(i => ({ ...i, p: prod(i.id) })).filter(i => i.p); },
    // totals per currency, e.g. { SGD: 1420, USD: 880 }; the two are never added together
    sums() { const t = {}; this.lines().forEach(i => { const c = i.p.cur || window.SITE.currency; t[c] = (t[c] || 0) + i.p.price * i.qty; }); return t; },
    sumText(extra = 0, extraCur = this.shipCur()) { const t = this.sums(); if (extra) t[extraCur] = (t[extraCur] || 0) + extra; const k = Object.keys(t).sort(); return k.length ? k.map(c => money(t[c], c)).join(' + ') : money(0); },
    subtotal() { const t = this.sums(); return (t.SGD || 0) + (t.USD || 0) * (window.SITE.usdToSgd || 1.3); },   // rough SGD value, only for the free-delivery check
    // Delivery follows the same rule as the payment server (supabase/functions/_shared/pricing.ts):
    // the fee is in Singapore dollars when the bag has any, otherwise in US dollars, and it is charged once.
    shipCur() { const t = this.sums(); return ('SGD' in t || !Object.keys(t).length) ? 'SGD' : 'USD'; },
    shipping(method) { if (method === 'collect') return 0; const s = this.subtotal(); if (s >= window.SITE.freeShippingOver) return 0; return this.shipCur() === 'USD' ? window.SITE.shippingUSD : window.SITE.shippingSG; },
    // the currency to pay first; a bag with both is paid in two steps
    payCur() { const t = this.sums(); return 'SGD' in t ? 'SGD' : (Object.keys(t)[0] || 'SGD'); },
    clearCurrency(cur) { this.items = this.items.filter(i => { const p = prod(i.id); return p && (p.cur || window.SITE.currency) !== cur; }); save(this.items); render(); },
    count() { return this.items.reduce((s, i) => s + i.qty, 0); },
  };
  window.cart = cart; window.money = money; window.esc = esc; window.say = say;

  const ov = document.createElement('div'); ov.id = 'cart-overlay'; document.body.append(ov);
  const dr = document.createElement('aside'); dr.id = 'cart'; dr.setAttribute('aria-label', 'Shopping cart');
  dr.innerHTML = `<header><span>Your cart</span><button id="close-cart" aria-label="Close cart">Close</button></header><div class="items"></div><footer><div class="tot"><span>Subtotal</span><b id="cart-sub"></b></div><a class="btn" href="checkout.html">Checkout</a><p class="small" style="margin-top:10px;text-align:center">Delivery calculated at checkout</p></footer>`;
  document.body.append(dr);
  const open = () => document.body.classList.add('cart-open'), close = () => document.body.classList.remove('cart-open');
  $('#open-cart').onclick = open; $('#close-cart').onclick = close; ov.onclick = close;
  addEventListener('keydown', e => { if (e.key === 'Escape') { close(); closeMenu(); } });

  function render() {
    $('#cart-count').textContent = cart.count();
    const box = $('#cart .items'), lines = cart.lines();
    if (!lines.length) { box.innerHTML = '<div class="empty"><p>Your cart is empty.</p><a class="cta" href="shop.html">Go to the shop</a></div>'; $('#cart footer').style.display = 'none'; }
    else {
      $('#cart footer').style.display = '';
      box.innerHTML = lines.map(i => `<div class="ci">
        <a href="product.html?id=${i.id}"><img src="${i.p.img}" alt=""></a>
        <div><h4>${esc(i.p.name)}</h4><div class="k">${esc(artistName(i.p.artist))}${i.opt ? ' · ' + esc(i.opt) : ''}</div>
          <div class="q"><button data-d="-1">−</button><span>${i.qty}</span><button data-d="1">+</button><button class="rm" data-rm>Remove</button></div></div>
        <div class="p">${money(i.p.price * i.qty, i.p.cur)}</div></div>`).join('');
      box.querySelectorAll('.ci').forEach((el, n) => {
        const l = lines[n];
        el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => cart.set(l.id, l.opt, l.qty + +b.dataset.d));
        el.querySelector('[data-rm]').onclick = () => cart.set(l.id, l.opt, 0);
      });
    }
    $('#cart-sub').textContent = cart.sumText();
    document.dispatchEvent(new CustomEvent('cart:change'));
  }
  function artistName(slug) { const a = (window.ARTISTS || []).find(a => a.slug === slug); return a ? a.name : slug; }
  window.artistName = artistName;
  render();

  // ---------- reveal on scroll ----------
  // items in the same row queue in from left to right, each dropping into place a beat after the one before
  const queue = el => { const sib = [...el.parentElement.children]; const col = sib.filter(s => s !== el && s.offsetTop === el.offsetTop && s.offsetLeft < el.offsetLeft).length;
    el.style.transitionDelay = (col * 120) + 'ms'; };
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { queue(e.target); e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  $$('.rv').forEach(el => io.observe(el));
  // if the observer is slow (background tab, old browser), show whatever is already on screen
  const sweep = () => $$('.rv:not(.in)').forEach(el => { const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) { queue(el); el.classList.add('in'); } });
  window.reveal = root => { $$('.rv:not(.in)', root || document).forEach(el => io.observe(el)); setTimeout(sweep, 900); };
  setTimeout(sweep, 900);

  // ---------- helpers for pages ----------
  window.qs = k => new URLSearchParams(location.search).get(k);
  window.artistCard = (a, extra = '') => `<div class="card ${extra}" data-href="artist.html?a=${a.slug}" tabindex="0" role="link" aria-label="${esc(a.name)}">
      <img src="assets/img/artists/${a.slug}.jpg" alt="${esc(a.name)}" loading="lazy">
      <div class="cap"><div class="k">${esc(a.tag)}</div><h3>${esc(a.name)}</h3></div>
      <div class="ov"><div class="k">${esc(a.tag)}</div><h3>${esc(a.name)}</h3><p>${esc(a.short)}</p><a class="more" href="artist.html?a=${a.slug}">Read more</a></div>
    </div>`;
  // a card is a link: click anywhere on it (the inner "Read more" is a real link for keyboards and crawlers)
  document.addEventListener('click', e => { const c = e.target.closest('.card[data-href]'); if (!c || e.target.closest('a')) return;
    // on touch, the first tap opens the overlay; the second tap (or "Read more") navigates
    if (matchMedia('(hover: none)').matches && !c.classList.contains('open')) { $$('.card.open').forEach(x => x.classList.remove('open')); c.classList.add('open'); return; }
    location.href = c.dataset.href; });
  document.addEventListener('keydown', e => { const c = e.target.closest && e.target.closest('.card[data-href]'); if (c && e.key === 'Enter') location.href = c.dataset.href; });
  // ---------- saved pieces (heart on each tile) ----------
  const WKEY = 'ye-wish';
  const wish = { ids: (() => { try { return JSON.parse(localStorage.getItem(WKEY)) || []; } catch { return []; } })(),
    has(id) { return this.ids.includes(id); },
    toggle(id) { this.ids = this.has(id) ? this.ids.filter(x => x !== id) : [...this.ids, id]; localStorage.setItem(WKEY, JSON.stringify(this.ids)); wishCount(); } };
  window.wish = wish;
  function wishCount() { const b = $('#wish-count'); if (!b) return; b.textContent = wish.ids.length; b.style.display = wish.ids.length ? '' : 'none'; }
  wishCount();
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z"/></svg>';
  window.productCard = p => `<div class="product rv"><a href="product.html?id=${p.id}"><figure><img src="${p.img}" alt="${esc(p.name)}" loading="lazy"></figure></a>
    <button class="wish ${wish.has(p.id) ? 'on' : ''}" data-wish="${p.id}" aria-label="Save ${esc(p.name)}">${HEART}</button>
    <a href="product.html?id=${p.id}"><h3>${esc(p.name)}</h3><div class="k">${esc(artistName(p.artist))} · ${esc(p.cat)}</div><div class="p">${money(p.price, p.cur)}</div></a></div>`;
  document.addEventListener('click', e => { const b = e.target.closest('[data-wish]'); if (!b) return; e.preventDefault(); wish.toggle(+b.dataset.wish); b.classList.toggle('on', wish.has(+b.dataset.wish)); say(b.classList.contains('on') ? 'Saved' : 'Removed'); });
})();
