/* Lola Jing's public Client Boutique v1.2.0: menu, cart, PH order form, GCash / QR Ph checkout */
(async function () {
  const { sb, $, $$, esc, peso, photoUrl, toast, CATEGORIES, icon } = L;
  const state = { settings: null, dishes: [], usage: [], cart: [], cat: 'All', q: '', sel: {}, date: null, calYM: null, checkout: null, detail: null, pop: null, lastN: 0 };
  const preview = new URLSearchParams(location.search).has('preview');
  let menuKey = '', catKey = '';

  async function refresh() {
    try {
      const [s, d, u] = await Promise.all([L.loadSettings(), L.loadDishes(false), L.loadUsage()]);
      state.settings = s; state.dishes = d; state.usage = u;
      if (!state.date || !L.dateHasSlot(s, state.date) || L.isBlocked(s, state.date)) state.date = earliestDate();
      if (!state.calYM) state.calYM = L.parseYM(state.date);
      render();
    } catch (e) { $('#menu').innerHTML = '<div class="banner closed">Sorry, the menu could not load. Please check your internet and refresh.</div>'; console.error(e); }
  }

  function earliestDate() { return L.earliestAvailableDate(state.settings); }
  function slotOk(ds, sl) {
    if (L.isBlocked(state.settings, ds)) return false;
    const lead = (state.settings?.lead_time_hours ?? 120) * 3600e3;
    return L.slotStart(ds, sl).getTime() >= Date.now() + lead;
  }

  // ---------- page chrome: brand, hero, banners ----------
  function render() {
    const s = state.settings;
    L.applyBrand(s);
    renderChrome(s);
    renderCats();
    renderMenu();
    renderCart();
    if ($('#dishSheet')) renderDetail();
  }

  function renderChrome(s) {
    const b = s.brand || {};
    const nm = (s.store_name || "Lola Jing's").trim();
    const logo = L.logoSrc(s);
    ['#brandLogo', '#heroLogo img', '#footLogo'].forEach((sel) => { const im = $(sel); if (im && im.getAttribute('src') !== logo) im.src = logo; if (im && sel !== '#footLogo') im.alt = nm; });
    $('#brandName').textContent = nm;
    document.title = nm + ' · Filipino Home Catering Preorders';
    const ban = $('#storeBanner'); let bh = '';
    if (preview) bh += '<div class="banner info">' + icon('eye') + ' Staff preview of the Client Boutique</div>';
    if (!s.store_open) bh += '<div class="banner closed">' + icon('clock') + ' ' + esc(s.closed_message) + '</div>';
    if (state.dishes.some((d) => d.is_sample)) bh += '<div class="banner warn">Sample menu for testing. Real dishes coming soon.</div>';
    const earliest = earliestDate();
    bh += '<div class="cal-preview" id="calPreviewBar"><div><b>' + icon('calendar') + ' ' + esc(L.leadBadge(s.lead_time_hours)) + '</b><span>Earliest available date: <b>' + esc(L.fmtDate(earliest)) + '</b> · Selected: <b>' + esc(L.fmtDate(state.date)) + '</b></span></div><button type="button" class="btn sm ghost pill" id="openCalPreview">' + icon('calendar') + ' Booking Calendar</button></div>';
    ban.innerHTML = bh;
    if ($('#openCalPreview')) $('#openCalPreview').onclick = openCalPreview;
    const st = $('#heroStatus');
    st.className = 'status-pill' + (s.store_open ? '' : ' closed');
    st.innerHTML = '<span class="dot pulse"></span>' + (s.store_open ? 'Open for preorders' : 'Not taking preorders right now');
    if ($('#heroLeadPill')) $('#heroLeadPill').textContent = L.leadBadge(s.lead_time_hours);
    $$('.promo-lead').forEach((el) => { el.textContent = '★ ' + L.leadBadge(s.lead_time_hours); });
    $('#heroTitle').innerHTML = b.hero_title ? esc(b.hero_title) : 'Lutong bahay, <em>made with love</em> for every handaan';
    $('#heroTagline').textContent = s.tagline || '';
    let ht = $('#heroText');
    const htxt = b.hero_text || 'Crispy favourites, merienda and ready-to-cook packs, freshly prepared to order by Lola Jing\'s family kitchen.';
    if (!ht) { ht = document.createElement('p'); ht.className = 'hero-text'; ht.id = 'heroText'; $('#heroTagline').after(ht); }
    ht.textContent = htxt;
    const fee = Number(s.delivery_fee) > 0 ? 'Delivery ' + peso(s.delivery_fee) : 'Lalamove / Grab delivery';
    $('#heroBadges').innerHTML = [
      [icon('calendar'), L.leadBadge(s.lead_time_hours)],
      [icon('truck'), 'Pickup or ' + fee],
      [icon('qr'), 'GCash / QR Ph · ₱0 fees'],
    ].map(([i, t]) => '<span class="hero-badge">' + i + esc(t) + '</span>').join('');
    renderHeroArt();
    const fc = $('.foot div'); if (fc && s.contact_text) { let c = $('#footContact'); if (!c) { c = document.createElement('div'); c.id = 'footContact'; fc.after(c); } c.textContent = '📞 ' + s.contact_text; }
  }

  let artKey = '';
  function renderHeroArt() {
    const withPh = state.dishes.filter((d) => d.photo_path).slice(0, 3);
    const key = withPh.map((d) => d.photo_path).join('|') + '#' + (state.dishes[0]?.id || '');
    if (key === artKey) return; artKey = key;
    const a = $('#heroArt');
    if (withPh.length) {
      a.innerHTML = '<div class="collage">' + withPh.map((d) => '<figure><img src="' + esc(photoUrl(d.photo_path)) + '" alt="' + esc(d.name) + '"></figure>').join('') + '</div><div class="hero-sticker">Made<br>fresh to<br>order</div>';
    } else {
      const ds = state.dishes.length ? state.dishes : [{ name: 'Pancit', category: 'Pancit & Noodles' }, { name: 'Lumpia', category: '' }, { name: 'Flan', category: 'Desserts' }];
      const pick = (i) => ds[i % ds.length];
      a.innerHTML = '<div class="plates"><div class="pl p2">' + L.plateSvg(pick(1)) + '</div><div class="pl p1">' + L.plateSvg(pick(0)) + '</div><div class="pl p3">' + L.plateSvg(pick(3)) + '</div></div><div class="hero-sticker">Made<br>fresh to<br>order</div>';
    }
  }

  // ---------- categories with sliding indicator + search ----------
  function catList() {
    const s = state.settings;
    const order = (Array.isArray(s.categories) && s.categories.length) ? s.categories : CATEGORIES;
    const present = [...new Set(state.dishes.map((d) => d.category))];
    return ['All', ...order.filter((c) => present.includes(c)), ...present.filter((c) => !order.includes(c))];
  }
  function renderCats() {
    const cats = catList();
    if (!cats.includes(state.cat)) state.cat = 'All';
    const box = $('#cats');
    const key = cats.join('|');
    if (key !== catKey) {
      catKey = key;
      box.innerHTML = '<span class="cat-ind" aria-hidden="true"></span>' + cats.map((c) => '<button type="button" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('');
      $$('#cats button').forEach((btn) => btn.onclick = () => { state.cat = btn.dataset.cat; renderCats(); renderMenu(); btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); });
    }
    $$('#cats button').forEach((b) => b.classList.toggle('on', b.dataset.cat === state.cat));
    requestAnimationFrame(moveInd);
  }
  function moveInd() {
    const on = $('#cats button.on'); const ind = $('#cats .cat-ind'); if (!on || !ind) return;
    ind.style.width = on.offsetWidth + 'px'; ind.style.transform = 'translateX(' + (on.offsetLeft) + 'px)';
  }
  window.addEventListener('resize', moveInd);
  $('#menuSearch').addEventListener('input', (e) => { state.q = e.target.value; renderMenu(); });

  // ---------- menu ----------
  const sizesOf = (d) => Array.isArray(d.sizes) ? d.sizes : [];
  function selSize(d) { const sz = sizesOf(d); return sz.find((x) => x.label === state.sel[d.id]) || sz[0] || null; }
  function stockInfo(d) {
    const left = L.remaining(d, state.usage, state.date);
    const inCart = state.cart.filter((c) => c.dish_id === d.id).reduce((a, c) => a + c.qty, 0);
    const out = d.sold_out || (left !== null && left - inCart <= 0);
    const low = !out && left !== null && left <= 2;
    return { left, inCart, out, low };
  }
  function filtered() {
    const q = state.q.trim().toLowerCase();
    return state.dishes.filter((d) => (state.cat === 'All' || d.category === state.cat) && (!q || (d.name + ' ' + d.description + ' ' + d.category).toLowerCase().includes(q)));
  }

  function emptyShowcase() {
    return '<div class="empty-show"><svg class="steam" viewBox="0 0 200 140" fill="none" stroke-linecap="round"><path class="s" d="M70 40q-10-14 0-28M100 34q-10-14 0-28M130 40q-10-14 0-28" stroke="#D49A3A" stroke-width="5"/><path d="M28 70h144a72 60 0 0 1-144 0z" fill="#B84A27"/><path d="M20 70h160" stroke="#2A1B14" stroke-width="6"/></svg>' +
      '<div class="eyebrow">Kitchen prepping today\'s menu</div><h2>Our menu is being prepared</h2><p class="muted">Lola Jing\'s is cooking up the next batch. Please check back soon, or message us on Facebook for today\'s availability.</p>' +
      '<div class="highlights"><div>' + icon('heart') + '<span><b>Home-cooked</b><br>Family recipes, made fresh to order.</span></div><div>' + icon('truck') + '<span><b>Pickup or delivery</b><br>Lalamove / Grab to your barangay.</span></div><div>' + icon('qr') + '<span><b>GCash / QR Ph</b><br>Pay direct with ₱0 fees.</span></div></div></div>';
  }

  function renderMenu() {
    const m = $('#menu');
    const list = filtered();
    const head = $('#menuHead');
    head.innerHTML = state.dishes.length ? '<div><div class="eyebrow">' + (state.settings.store_open ? 'Preorder now' : 'Menu') + '</div><h2>' + (state.cat === 'All' ? 'Our Menu' : esc(state.cat)) + '</h2></div><span class="count">' + list.length + ' dish' + (list.length === 1 ? '' : 'es') + '</span>' : '';
    if (!state.dishes.length) { m.innerHTML = emptyShowcase(); menuKey = ''; return; }
    if (!list.length) { m.innerHTML = '<div class="empty-show"><h3>No dishes match “' + esc(state.q) + '”</h3><p class="muted">Try another word or tap All.</p></div>'; return; }
    const key = state.cat + '|' + state.q + '|' + list.map((d) => d.id).join(',');
    const animate = key !== menuKey; menuKey = key;
    m.innerHTML = list.map((d, i) => dishCard(d, animate, i)).join('');
    state.pop = null;
  }

  function buyControls(d, sz, out, big) {
    if (!sz) return '<span class="small muted">Message us for prices</span>';
    const c = state.cart.find((x) => x.dish_id === d.id && x.size === sz.label);
    if (c) {
      const pop = state.pop === d.id + '|' + sz.label ? ' class="pop"' : '';
      return '<div class="qty"><button type="button" data-dec="' + d.id + '" data-size="' + esc(sz.label) + '" aria-label="Less">−</button><span' + pop + '>' + c.qty + '</span><button type="button" class="add" data-add="' + d.id + '" data-size="' + esc(sz.label) + '" aria-label="More" ' + (out ? 'disabled' : '') + '>+</button></div>';
    }
    return '<button type="button" class="addbtn" data-add="' + d.id + '" data-size="' + esc(sz.label) + '" ' + (out || !state.settings.store_open ? 'disabled' : '') + '>' + icon('plus') + (big ? 'Add to order' : 'Add') + '</button>';
  }

  const CARD_THEMES = ['poster-navy', 'poster-emerald', 'poster-crimson', 'poster-orange'];
  function cardTheme(d, i) {
    const c = (d.category || '').toLowerCase();
    if (c.includes('ready-to-cook')) return i % 2 ? 'poster-crimson' : 'poster-orange';
    if (c.includes('snack') || c.includes('merienda')) return 'poster-emerald';
    return CARD_THEMES[i % CARD_THEMES.length];
  }
  function dishCard(d, animate, i) {
    const { left, inCart, out, low } = stockInfo(d);
    const sizes = sizesOf(d); const sz = selSize(d);
    const th = cardTheme(d, i);
    return '<article class="dish ' + th + ' ' + (out ? 'out ' : '') + (animate ? 'reveal' : '') + '" style="--i:' + Math.min(i, 8) + '" data-dish="' + d.id + '">' +
      '<div class="ph" data-open="' + d.id + '"><div class="ph-frame">' + (d.photo_path ? '<img src="' + esc(photoUrl(d.photo_path)) + '" alt="' + esc(d.name) + '" loading="lazy">' : L.dishArt(d)) + '</div>' +
        (out ? '<span class="badge soldout">Sold Out</span>' : low ? '<span class="badge low">Only ' + (left - inCart) + ' left for ' + esc(L.fmtDate(state.date)) + '</span>' : '') +
        (sz ? '<div class="price-sticker' + (state.tick === d.id ? ' tick' : '') + '"><span>FOR ONLY</span><b>' + peso(sz.price) + '</b></div>' : '') +
        '<span class="ph-view">View details</span></div>' +
      '<div class="body">' +
        '<div><span class="chip">' + esc(d.category) + '</span></div>' +
        '<h3 data-open="' + d.id + '">' + esc(d.name) + '</h3>' +
        '<div class="desc">' + esc(d.description) + '</div>' +
        (sizes.length > 1 ? '<div class="szpills" role="radiogroup" aria-label="Size">' + sizes.map((x) => '<button type="button" role="radio" aria-checked="' + (x === sz) + '" class="szpill ' + (x === sz ? 'on' : '') + '" data-pick="' + d.id + '" data-size="' + esc(x.label) + '">' + esc(x.label) + '<small>' + peso(x.price) + '</small></button>').join('') + '</div>' : '') +
        '<div class="buyrow"><div>' + (sz ? '<span class="price' + (state.tick === d.id ? ' tick' : '') + '">' + peso(sz.price) + '</span><span class="per">' + esc(sz.label) + '</span>' : '') + (low ? '<span class="stock-note">Low stock</span>' : '') + '</div>' + buyControls(d, sz, out, true) + '</div>' +
      '</div></article>';
  }

  $('#menu').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) {
      if (b.dataset.add) addToCart(b.dataset.add, b.dataset.size);
      else if (b.dataset.dec) changeQty(b.dataset.dec, b.dataset.size, -1);
      else if (b.dataset.pick) { state.sel[b.dataset.pick] = b.dataset.size; state.tick = b.dataset.pick; renderMenu(); state.tick = null; }
      return;
    }
    const o = e.target.closest('[data-open]'); if (o) openDetail(o.dataset.open);
  };

  function addToCart(id, size) {
    const d = state.dishes.find((x) => x.id === id); if (!d) return;
    const left = L.remaining(d, state.usage, state.date);
    const inCart = state.cart.filter((c) => c.dish_id === id).reduce((a, c) => a + c.qty, 0);
    if (d.sold_out || (left !== null && inCart + 1 > left)) { toast('Sorry, no more left for this date.', true); return; }
    const c = state.cart.find((x) => x.dish_id === id && x.size === size);
    if (c) c.qty++; else { const sz = d.sizes.find((x) => x.label === size); state.cart.push({ dish_id: id, name: d.name, size, price: Number(sz.price), qty: 1 }); }
    state.pop = id + '|' + size;
    if (!c) toast(d.name + ' added to your order');
    render();
  }
  function changeQty(id, size, delta) {
    const c = state.cart.find((x) => x.dish_id === id && x.size === size); if (!c) return;
    c.qty += delta; if (c.qty <= 0) state.cart = state.cart.filter((x) => x !== c);
    state.pop = id + '|' + size;
    render(); if ($('#checkoutPanel')) renderCheckout();
  }
  const subtotal = () => state.cart.reduce((a, c) => a + c.price * c.qty, 0);

  function renderCart() {
    const n = state.cart.reduce((a, c) => a + c.qty, 0);
    $('#cartbar').classList.toggle('hidden', n === 0);
    $('#cartCount').textContent = n + ' item' + (n === 1 ? '' : 's');
    $('#cartTotal').textContent = peso(subtotal());
    $('#cartBadge').textContent = n;
    if (n > state.lastN) { const hb = $('#headerCart'); hb.classList.remove('bump'); void hb.offsetWidth; hb.classList.add('bump'); }
    state.lastN = n;
  }
  $('#viewCart').onclick = () => openCheckout();
  $('#headerCart').onclick = () => { if (state.cart.length) openCheckout(); else { toast('Your order is empty. Add a dish first.'); $('#menuSec').scrollIntoView({ behavior: 'smooth' }); } };
  window.addEventListener('scroll', () => $('#topbar').classList.toggle('scrolled', window.scrollY > 8), { passive: true });

  // ---------- dish detail sheet ----------
  function openDetail(id) {
    if ($('#checkoutPanel')) return;
    state.detail = id;
    $('#sheetHost').innerHTML = '<div class="sheet" id="dishSheet"><div class="panel" id="dpanel"></div></div>';
    $('#dishSheet').addEventListener('click', (e) => { if (e.target.id === 'dishSheet') closeSheet(); });
    renderDetail();
  }
  function renderDetail() {
    const p = $('#dpanel'); if (!p) return;
    const d = state.dishes.find((x) => x.id === state.detail); if (!d) { closeSheet(); return; }
    const { left, inCart, out, low } = stockInfo(d);
    const n = state.cart.reduce((a, c) => a + c.qty, 0);
    p.innerHTML = '<div class="panel-head"><span class="chip">' + esc(d.category) + '</span><button class="iconbtn" id="dClose" aria-label="Close">' + icon('x') + '</button></div>' +
      '<div class="detail-ph">' + (d.photo_path ? '<img src="' + esc(photoUrl(d.photo_path)) + '" alt="' + esc(d.name) + '">' : L.dishArt(d)) + '</div>' +
      '<h2 style="margin-top:16px">' + esc(d.name) + '</h2><p class="muted">' + esc(d.description) + '</p>' +
      (out ? '<div class="banner closed">Sold out for ' + esc(L.fmtDate(state.date)) + '. Try another date at checkout.</div>' : low ? '<div class="banner warn">Only ' + (left - inCart) + ' left for ' + esc(L.fmtDate(state.date)) + '</div>' : '') +
      '<h3>Choose a size</h3>' + sizesOf(d).map((sz) => '<div class="size-row"><div><b>' + esc(sz.label) + '</b><div class="price">' + peso(sz.price) + '</div></div>' + buyControls(d, sz, out, true) + '</div>').join('') +
      '<div class="row" style="margin-top:16px"><button class="btn ghost grow" id="dBack">Keep browsing</button>' + (n ? '<button class="btn primary grow" id="dCart">View order (' + n + ')</button>' : '') + '</div>';
    state.pop = null;
    $('#dClose').onclick = closeSheet; $('#dBack').onclick = closeSheet;
    if ($('#dCart')) $('#dCart').onclick = () => openCheckout();
    p.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.add) addToCart(b.dataset.add, b.dataset.size); else if (b.dataset.dec) changeQty(b.dataset.dec, b.dataset.size, -1); };
  }


  // ---------- interactive Booking Calendar (Asia/Manila) ----------
  function renderCalendarHtml(idPrefix = 'bcal') {
    const s = state.settings;
    const today = L.manilaDateStr();
    const ym = state.calYM || L.parseYM(state.date);
    const curYM = L.parseYM(today);
    const grid = L.monthGrid(ym.year, ym.month);
    const canPrev = ym.year > curYM.year || (ym.year === curYM.year && ym.month > curYM.month);
    const blockedInMonth = [];
    const cells = grid.cells.map((cell) => {
      if (!cell) return '<span aria-hidden="true"></span>';
      const { dateStr, day } = cell;
      const blocked = L.isBlocked(s, dateStr);
      const ok = !blocked && L.dateHasSlot(s, dateStr);
      const sel = dateStr === state.date;
      const isToday = dateStr === today;
      const reason = blocked ? L.blockedReason(s, dateStr) : '';
      if (blocked && dateStr >= today) blockedInMonth.push({ dateStr, reason });
      const cls = ['cal-cell', blocked ? 'blocked' : ok ? 'avail' : 'past', sel ? 'sel' : '', isToday ? 'today' : ''].filter(Boolean).join(' ');
      const title = blocked ? ('Unavailable' + (reason ? ': ' + reason : '')) : (!ok ? ('Requires ' + L.leadLabel(s.lead_time_hours) + ' advance preorder') : ('Select ' + L.fmtDate(dateStr)));
      return '<button type="button" class="' + cls + '" data-caldate="' + dateStr + '" title="' + esc(title) + '" aria-label="' + esc(title) + '" ' + (ok ? '' : 'disabled') + '><span class="cal-d">' + day + '</span></button>';
    }).join('');
    const blockedNote = blockedInMonth.length
      ? '<div class="small muted" style="margin-top:8px"><b>Unavailable this month:</b> ' + blockedInMonth.map((x) => esc(L.fmtDate(x.dateStr)) + (x.reason ? ' (' + esc(x.reason) + ')' : '')).join(' · ') + '</div>'
      : '';
    return '<div class="cal" id="' + idPrefix + '">' +
      '<div class="cal-head"><button type="button" class="cal-nav" data-calnav="-1" aria-label="Previous month" ' + (canPrev ? '' : 'disabled') + '>‹</button><b data-caltitle>' + esc(grid.label) + '</b><button type="button" class="cal-nav" data-calnav="1" aria-label="Next month">›</button></div>' +
      '<div class="cal-dow"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>' +
      '<div class="cal-grid">' + cells + '</div>' +
      '<div class="cal-legend"><span><i class="lg-av"></i>Available</span><span><i class="lg-sel"></i>Selected</span><span><i class="lg-bl"></i>Blocked / Full</span><span><i class="lg-mu"></i>Too soon</span></div>' +
      blockedNote + '</div>' +
      '<div class="cal-picked"><div><span>' + icon('calendar') + ' ' + esc(L.fmtDate(state.date)) + '</span><small>Stock shown is for this date · ' + esc(L.leadBadge(s.lead_time_hours)) + '</small></div><span>✓</span></div>';
  }
  function bindCalendar(root, onPick) {
    $$('[data-calnav]', root).forEach((btn) => btn.onclick = () => {
      state.calYM = L.addMonths(state.calYM || L.parseYM(state.date), Number(btn.dataset.calnav));
      onPick(false);
    });
    $$('[data-caldate]', root).forEach((btn) => btn.onclick = () => {
      if (btn.disabled) return;
      state.date = btn.dataset.caldate;
      if (form.time_slot && !slotOk(state.date, form.time_slot)) form.time_slot = '';
      onPick(true);
    });
  }
  function openCalPreview() {
    state.calYM = L.parseYM(state.date);
    $('#sheetHost').innerHTML = '<div class="sheet" id="calPreviewSheet"><div class="panel" id="calPreviewPanel"></div></div>';
    $('#calPreviewSheet').addEventListener('click', (e) => { if (e.target.id === 'calPreviewSheet') closeSheet(); });
    const draw = () => {
      const p = $('#calPreviewPanel'); if (!p) return;
      const s = state.settings;
      p.innerHTML = '<div class="panel-head"><h2>Booking Calendar</h2><button class="iconbtn" id="calPrevClose" aria-label="Close">' + icon('x') + '</button></div>' +
        '<p class="small muted" style="margin-top:0">We accept <b>' + esc(L.leadLabel(s.lead_time_hours)) + ' advance preorders</b> so every dish is cooked fresh to order. Tap an available date below to check stock and start ordering.</p>' +
        renderCalendarHtml('previewCal') +
        '<button class="btn primary big" id="calPrevDone" style="margin-top:14px">Use ' + esc(L.fmtDate(state.date)) + '</button>';
      $('#calPrevClose').onclick = closeSheet;
      $('#calPrevDone').onclick = () => { render(); closeSheet(); toast('Showing availability for ' + L.fmtDate(state.date)); };
      bindCalendar(p, (picked) => { if (picked) render(); draw(); });
    };
    draw();
  }

  // ---------- checkout ----------
  const form = { customer_name: '', mobile: '', time_slot: '', fulfilment: 'pickup', barangay: '', street: '', landmark: '', notes: '', gcash_ref: '' };

  function openCheckout(step = 1) {
    state.calYM = L.parseYM(state.date);
    $('#sheetHost').innerHTML = '<div class="sheet drawer" id="checkoutPanel"><div class="panel" id="panel"></div></div>';
    $('#checkoutPanel').addEventListener('click', (e) => { if (e.target.id === 'checkoutPanel' && !state.checkout) closeSheet(); });
    renderCheckout(step);
  }
  function closeSheet() { $('#sheetHost').innerHTML = ''; state.detail = null; }
  function saveForm() { $$('#panel [name]').forEach((el) => { form[el.name] = el.value; }); }
  function stepsHtml(active) {
    const names = ['Your order', 'Pickup / Delivery', 'GCash / QR Ph'];
    return '<div class="steps" id="steps">' + names.map((n, i) => (i ? '<span class="bar"></span>' : '') + '<div class="st ' + (i + 1 < active ? 'done' : i + 1 === active ? 'on' : '') + '" data-step="' + (i + 1) + '"><i>' + (i + 1 < active ? '✓' : i + 1) + '</i><span>' + n + '</span></div>').join('') + '</div>';
  }
  function setStep(active) { $$('#steps .st').forEach((el) => { const n = +el.dataset.step; el.className = 'st ' + (n < active ? 'done' : n === active ? 'on' : ''); el.querySelector('i').textContent = n < active ? '✓' : n; }); }
  function thumbMini(c) { const d = state.dishes.find((x) => x.id === c.dish_id); return d && d.photo_path ? '<img class="thumbmini" src="' + esc(photoUrl(d.photo_path)) + '" alt="">' : '<span class="thumbmini">' + L.plateSvg(d || { name: c.name, category: '' }) + '</span>'; }

  function renderCheckout(step = 1) {
    const p = $('#panel'); if (!p) return;
    const s = state.settings;
    if (step === 1) {
      const keepScroll = p.scrollTop;
      const slots = L.SLOTS.map((sl) => '<option value="' + esc(sl) + '" ' + (form.time_slot === sl ? 'selected' : '') + ' ' + (slotOk(state.date, sl) ? '' : 'disabled') + '>' + esc(sl) + (slotOk(state.date, sl) ? '' : ' (too soon)') + '</option>').join('');
      const fee = form.fulfilment === 'delivery' ? Number(s.delivery_fee || 0) : 0;
      p.innerHTML = '<div class="panel-head"><h2>Your order</h2><button class="iconbtn" id="closeSheet" aria-label="Close">' + icon('x') + '</button></div>' + stepsHtml(1) +
        '<div class="sect"><h3><span class="n">1</span>Your order</h3><div id="cartLines">' + (state.cart.map((c) => '<div class="line cartline"><div class="row" style="flex-wrap:nowrap;gap:12px">' + thumbMini(c) + '<div><b>' + esc(c.name) + '</b><div class="small muted">' + esc(c.size) + ' · ' + peso(c.price) + '</div></div></div>' +
          '<div class="qty"><button data-cdec="' + c.dish_id + '" data-size="' + esc(c.size) + '" aria-label="Less">−</button><span>' + c.qty + '</span><button class="add" data-cadd="' + c.dish_id + '" data-size="' + esc(c.size) + '" aria-label="More">+</button></div></div>').join('') || '<p>Your order is empty.</p>') + '</div>' +
          '<div class="line" style="border:0"><b>Subtotal</b><b>' + peso(subtotal()) + '</b></div></div>' +
        '<div class="sect" id="sectDetails"><h3><span class="n">2</span>Pickup / delivery details</h3>' +
          '<label for="f_name">Full name *</label><input type="text" id="f_name" name="customer_name" value="' + esc(form.customer_name) + '" autocomplete="name">' +
          '<label for="f_mobile">Mobile number *</label><input type="tel" id="f_mobile" name="mobile" value="' + esc(form.mobile) + '" placeholder="09XX XXX XXXX" autocomplete="tel">' +
          '<label>Choose your preorder date *</label>' +
          '<input type="hidden" id="f_date" value="' + esc(state.date) + '">' +
          renderCalendarHtml('bookingCal') +
          '<label for="f_slot">Time slot *</label><select id="f_slot" name="time_slot"><option value="">Choose…</option>' + slots + '</select>' +
          '<p class="small muted">' + icon('clock') + ' Preorders require at least <b>' + esc(L.leadLabel(s.lead_time_hours)) + '</b> advance notice.</p>' +
          '<label>Pickup or delivery? *</label>' +
          '<div class="seg" id="ful"><button type="button" data-ful="pickup" class="' + (form.fulfilment === 'pickup' ? 'on' : '') + '"><span class="seg-ic">' + icon('store') + '</span>Pickup<small>Collect from our kitchen</small></button>' +
          '<button type="button" data-ful="delivery" class="' + (form.fulfilment === 'delivery' ? 'on' : '') + '"><span class="seg-ic">' + icon('truck') + '</span>Delivery<small>Lalamove / Grab rider</small></button></div>' +
          (form.fulfilment === 'pickup'
            ? (s.pickup_address ? '<p class="banner info">' + icon('pin') + ' Pickup at: ' + esc(s.pickup_address) + '</p>' : '')
            : '<label for="f_brgy">Barangay *</label><input type="text" id="f_brgy" name="barangay" value="' + esc(form.barangay) + '">' +
              '<label for="f_street">House no. / Street *</label><input type="text" id="f_street" name="street" value="' + esc(form.street) + '">' +
              '<label for="f_land">Landmark (for Lalamove / Grab rider)</label><input type="text" id="f_land" name="landmark" value="' + esc(form.landmark) + '" placeholder="e.g. beside 7-Eleven, blue gate">' +
              '<p class="small muted">' + esc(s.delivery_note || '') + (Number(s.delivery_fee) > 0 ? ' Delivery fee: ' + peso(s.delivery_fee) + '.' : '') + '</p>') +
          '<label for="f_notes">Special notes / allergies</label><textarea id="f_notes" name="notes" placeholder="e.g. no shrimp, extra sauce">' + esc(form.notes) + '</textarea></div>' +
        '<div class="line" style="margin-top:4px;border:0"><b>Total' + (fee ? ' (incl. delivery)' : '') + '</b><span class="total" id="grandTotal">' + peso(subtotal() + fee) + '</span></div>' +
        '<button class="btn primary big" id="toPay" style="margin-top:8px" ' + (state.cart.length ? '' : 'disabled') + '>Continue to payment ' + icon('wallet') + '</button>' +
        '<p class="small muted" style="text-align:center">Step 3: pay by GCash / QR Ph and upload your receipt.</p>';
      p.scrollTop = keepScroll;
      const det = $('#sectDetails');
      p.onscroll = () => { const r = det.getBoundingClientRect(); setStep(r.top < window.innerHeight * 0.55 ? 2 : 1); };
      det.addEventListener('focusin', () => setStep(2));
      $('#closeSheet').onclick = closeSheet;
      $$('[data-cdec]', p).forEach((b) => b.onclick = () => { saveForm(); changeQty(b.dataset.cdec, b.dataset.size, -1); if (!state.cart.length) closeSheet(); });
      $$('[data-cadd]', p).forEach((b) => b.onclick = () => { saveForm(); addToCart(b.dataset.cadd, b.dataset.size); renderCheckout(1); });
      $$('#ful button').forEach((b) => b.onclick = () => { saveForm(); form.fulfilment = b.dataset.ful; renderCheckout(1); });
      bindCalendar(p, (picked) => { saveForm(); if (picked) render(); renderCheckout(1); });
      $('#toPay').onclick = () => { saveForm(); const err = validate(); if (err) { toast(err, true); return; } placeOrder(); };
    }
  }

  function validate() {
    if (form.customer_name.trim().length < 2) return 'Please enter your full name.';
    if (form.mobile.replace(/\D/g, '').length < 10) return 'Please enter a valid mobile number.';
    if (!form.time_slot) return 'Please choose a time slot.';
    if (L.isBlocked(state.settings, state.date)) return 'Sorry, that date is fully booked or unavailable.';
    if (!slotOk(state.date, form.time_slot)) return 'Please choose a date at least ' + L.leadLabel(state.settings.lead_time_hours) + ' ahead.';
    if (form.fulfilment === 'delivery' && (!form.barangay.trim() || !form.street.trim())) return 'Please enter your Barangay and Street.';
    return '';
  }

  const ERR = { STORE_CLOSED: 'Sorry, we are not taking preorders right now.', DATE_BLOCKED: 'Sorry, that date is fully booked or unavailable.', LEAD_TIME: 'That time is too soon. Please choose a later date or time.', NOT_ENOUGH_STOCK: 'Sorry, not enough stock left for', SOLD_OUT: 'Sorry, this is sold out:', DISH_UNAVAILABLE: 'Sorry, this dish is no longer available:', SIZE_UNAVAILABLE: 'Sorry, that size is no longer available for', ADDRESS_REQUIRED: 'Please enter your Barangay and Street.', MOBILE_REQUIRED: 'Please enter a valid mobile number.' };

  async function placeOrder() {
    const btn = $('#toPay'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Sending order…';
    const payload = { ...form, delivery_date: state.date, items: state.cart.map((c) => ({ dish_id: c.dish_id, name: c.name, size: c.size, qty: c.qty })) };
    const { data, error } = await sb.rpc('lola_place_order', { p: payload });
    if (error) {
      const msg = error.message || '';
      const key = Object.keys(ERR).find((k) => msg.includes(k));
      toast(key ? ERR[key] + (msg.includes(':') && ['NOT_ENOUGH_STOCK', 'SOLD_OUT', 'DISH_UNAVAILABLE', 'SIZE_UNAVAILABLE'].includes(key) ? ' ' + msg.split(':').pop() : '') : 'Sorry, the order could not be sent. Please try again.', true);
      btn.disabled = false; btn.textContent = 'Continue to payment';
      refresh();
      return;
    }
    state.checkout = { ...data, mobile: form.mobile };
    state.cart = [];
    renderCart();
    renderPay();
    refresh();
  }

  function renderPay() {
    const p = $('#panel'); const s = state.settings; const o = state.checkout;
    p.innerHTML = '<div class="panel-head"><h2>Almost done! Pay to confirm</h2></div>' + stepsHtml(3) +
      '<p class="small muted" style="margin:0 0 6px">Your order code</p><div class="code" id="orderCode">' + esc(o.code) + '</div>' +
      '<div class="paycard"><div class="row between"><div><div class="small" style="opacity:.75">Amount to pay</div><div class="amt">' + peso(o.total) + '</div></div><div class="row">' + icon('wallet') + '<b>GCash · QR Ph</b></div></div>' +
        (s.qr_path ? '<img class="qr" src="' + esc(photoUrl(s.qr_path)) + '" alt="GCash / QR Ph QR code">' : '<div class="banner warn" style="margin:12px 0">QR code coming soon. Please use the GCash details below or message us.</div>') +
        '<div class="kv"><b>GCash name</b><span>' + esc(s.gcash_name || 'To be announced') + '</span><b>GCash number</b><span id="gcashNum">' + esc(s.gcash_number || 'To be announced') + '</span></div>' +
        '<div class="row" style="margin-top:12px">' + (s.gcash_number ? '<button class="btn sm" id="copyNum">' + icon('copy') + ' Copy GCash number</button>' : '') + '<button class="btn sm" id="copyAmt">' + icon('copy') + ' Copy amount</button></div></div>' +
      '<p class="small muted">Scan the QR with GCash, Maya, or any bank app that supports QR Ph. Then enter the reference number and upload your receipt screenshot.</p>' +
      '<div class="sect"><label for="p_ref">GCash / QR Ph reference number</label><input type="text" id="p_ref" inputmode="numeric" placeholder="13-digit reference no.">' +
      '<label>Receipt screenshot</label><label class="dropzone" id="dropZone" for="p_receipt">' + icon('upload') + '<span>Tap to upload or drag your receipt here</span><span class="dz-sub">JPG or PNG screenshot from GCash / your bank app</span><input type="file" id="p_receipt" accept="image/*" class="sr-only"></label>' +
      '<div id="receiptPrev"></div></div>' +
      '<button class="btn primary big" id="sendPay" style="margin-top:6px">' + icon('check') + ' Send payment proof</button>' +
      '<button class="btn ghost big" id="laterPay" style="margin-top:8px">I\'ll pay later</button>';
    const copy = (txt, msg) => navigator.clipboard?.writeText(txt).then(() => toast(msg)).catch(() => toast(msg));
    if ($('#copyNum')) $('#copyNum').onclick = () => copy(s.gcash_number, 'GCash number copied');
    $('#copyAmt').onclick = () => copy(String(o.total), 'Amount copied');
    const inp = $('#p_receipt'); const dz = $('#dropZone');
    const showPrev = () => {
      const f = inp.files[0]; if (!f) { $('#receiptPrev').innerHTML = ''; return; }
      const url = f.type.startsWith('image/') ? URL.createObjectURL(f) : '';
      $('#receiptPrev').innerHTML = '<div class="receipt-prev">' + (url ? '<img src="' + url + '" alt="Receipt preview">' : icon('file')) + '<div class="grow"><b>Receipt attached</b><div class="small muted">📎 ' + esc(f.name) + '</div></div>' + icon('check') + '</div>';
    };
    inp.onchange = showPrev;
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag'); }));
    dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files; if (f && f.length) { try { inp.files = f; } catch {} showPrev(); } });
    $('#sendPay').onclick = sendPayment;
    $('#laterPay').onclick = () => renderDone(false);
  }

  async function sendPayment() {
    const o = state.checkout; const ref = $('#p_ref').value.trim(); const f = $('#p_receipt').files[0];
    if (!ref && !f) { toast('Please enter the reference number or upload your receipt.', true); return; }
    const btn = $('#sendPay'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Sending…';
    try {
      let path = '';
      if (f) {
        let body = f, ext = 'jpg', type = f.type;
        if (f.type.startsWith('image/')) { body = L.dataUrlToBlob(await L.fileToJpeg(f, 1600, 0.8)); type = 'image/jpeg'; }
        else ext = 'pdf';
        path = 'receipts/' + o.id + '/' + Date.now() + '.' + ext;
        const { error } = await sb.storage.from('lola-receipts').upload(path, body, { contentType: type });
        if (error) throw error;
      }
      const { error } = await sb.rpc('lola_attach_payment', { p_id: o.id, p_code: o.code, p_ref: ref, p_receipt: path });
      if (error) throw error;
      renderDone(true);
    } catch (e) { console.error(e); toast('Could not send the payment proof. Please try again.', true); btn.disabled = false; btn.textContent = 'Send payment proof'; }
  }

  function renderDone(sent) {
    const o = state.checkout;
    $('#panel').innerHTML = stepsHtml(sent ? 4 : 3) + '<div class="done-hero"><svg class="checkmark" viewBox="0 0 90 90"><circle cx="45" cy="45" r="40"/><path d="M27 46l12 12 24-26"/></svg><div class="eyebrow">Salamat po!</div><h2>Thank you! Order received</h2></div>' +
      '<p style="text-align:center;margin:4px 0 8px">Your order code:</p><div class="code">' + esc(o.code) + '</div>' +
      '<div class="row" style="justify-content:center;margin-top:8px"><button class="btn sm ghost" id="copyCode">' + icon('copy') + ' Copy order code</button></div>' +
      '<div class="banner ' + (sent ? 'info' : 'warn') + '" style="margin-top:14px">' + (sent ? 'Payment proof sent. We will check it and confirm your order.' : 'Your order is saved as Pending Payment. Please pay via GCash / QR Ph and send us your receipt with this order code.') + '</div>' +
      '<p class="muted">Please screenshot this page or save your order code. Total: <b>' + peso(o.total) + '</b>.</p>' +
      '<button class="btn primary big" id="doneClose">Back to menu</button>';
    $('#copyCode').onclick = () => navigator.clipboard?.writeText(o.code).then(() => toast('Order code copied')).catch(() => {});
    $('#doneClose').onclick = () => { state.checkout = null; closeSheet(); };
    if (sent) L.confetti();
  }

  // live updates: menu, stock and settings
  sb.channel('boutique-live')
    .on('postgres_changes', { event: '*', schema: 'lola', table: 'dishes' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'lola', table: 'stock_usage' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'lola', table: 'settings' }, refresh)
    .subscribe();

  await refresh();
  window.LolaBoutique = { state, render, applyBrand: (b) => { L.applyBrand({ ...state.settings, brand: b }); } };
})();
