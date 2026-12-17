/* Lola Jing's public Client Boutique: menu, cart, PH order form, GCash / QR Ph checkout */
(async function () {
  const { sb, $, $$, esc, peso, photoUrl, toast, CATEGORIES } = L;
  const state = { settings: null, dishes: [], usage: [], cart: [], cat: 'All', date: null, checkout: null };
  const preview = new URLSearchParams(location.search).has('preview');

  const EMOJI = { 'Pancit & Noodles': '🍜', 'Viands / Ulam': '🍲', 'Bilao & Party Trays': '🥘', 'Lumpia & Merienda': '🥟', 'Desserts & Kakanin': '🍮', 'Drinks': '🥤', 'Others': '🍽️' };

  async function refresh() {
    try {
      const [s, d, u] = await Promise.all([L.loadSettings(), L.loadDishes(false), L.loadUsage()]);
      state.settings = s; state.dishes = d; state.usage = u;
      if (!state.date) state.date = earliestDate();
      render();
    } catch (e) { $('#menu').innerHTML = `<div class="banner closed">Sorry, the menu could not load. Please check your internet and refresh.</div>`; console.error(e); }
  }

  function earliestDate() {
    // first date where at least one slot satisfies lead time
    const lead = (state.settings?.lead_time_hours ?? 24) * 3600e3;
    for (let i = 0; i < 60; i++) {
      const ds = L.manilaDateStr(new Date(Date.now() + i * 86400e3));
      if (L.SLOTS.some((sl) => L.slotStart(ds, sl).getTime() >= Date.now() + lead)) return ds;
    }
    return L.manilaDateStr();
  }
  function slotOk(ds, sl) {
    const lead = (state.settings?.lead_time_hours ?? 24) * 3600e3;
    return L.slotStart(ds, sl).getTime() >= Date.now() + lead;
  }

  function render() {
    const s = state.settings;
    const b = $('#storeBanner');
    b.innerHTML = '';
    if (preview) b.innerHTML += `<div class="banner info">👀 Staff preview of the Client Boutique</div>`;
    if (!s.store_open) b.innerHTML += `<div class="banner closed">${esc(s.closed_message)}</div>`;
    if (state.dishes.some((d) => d.is_sample)) b.innerHTML += `<div class="banner warn">Sample menu for testing. Real dishes coming soon.</div>`;
    b.innerHTML += `<p class="small muted" style="margin:6px 2px">Preorders need at least <b>${s.lead_time_hours} hours</b> notice. ${s.delivery_note ? esc(s.delivery_note) : ''}</p>`;

    const order = (Array.isArray(s.categories) && s.categories.length) ? s.categories : CATEGORIES;
    const present = [...new Set(state.dishes.map((d) => d.category))];
    const cats = ['All', ...order.filter((c) => present.includes(c)), ...present.filter((c) => !order.includes(c))];
    if (s.store_name) {
      const nm = s.store_name.trim(); const parts = nm.split(/\s+/);
      $('.hero .logo').innerHTML = parts.length > 1 ? `${esc(parts.slice(0, -1).join(' '))} <span>${esc(parts[parts.length - 1])}</span>` : esc(nm);
      $('.hero p').textContent = s.tagline || '';
      document.title = `${nm} · Filipino Home Catering Preorders`;
    }
    const fc = $('.foot div'); if (fc && s.contact_text) { let c = $('#footContact'); if (!c) { c = document.createElement('div'); c.id = 'footContact'; fc.after(c); } c.textContent = '📞 ' + s.contact_text; }
    $('#cats').innerHTML = cats.map((c) => `<button class="${c === state.cat ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    $$('#cats button').forEach((btn) => btn.onclick = () => { state.cat = btn.dataset.cat; render(); });

    const list = state.dishes.filter((d) => state.cat === 'All' || d.category === state.cat);
    const m = $('#menu');
    if (!state.dishes.length) { m.innerHTML = `<div class="card" style="text-align:center"><div style="font-size:3rem">🍲</div><h3>Our menu is being prepared</h3><p class="muted">Please check back soon, or message us on Facebook for today's availability.</p></div>`; renderCart(); return; }
    m.innerHTML = list.map(dishCard).join('');
    $$('[data-add]', m).forEach((btn) => btn.onclick = () => addToCart(btn.dataset.add, btn.dataset.size));
    $$('[data-dec]', m).forEach((btn) => btn.onclick = () => changeQty(btn.dataset.dec, btn.dataset.size, -1));
    renderCart();
  }

  function dishCard(d) {
    const left = L.remaining(d, state.usage, state.date);
    const inCart = state.cart.filter((c) => c.dish_id === d.id).reduce((a, c) => a + c.qty, 0);
    const out = d.sold_out || (left !== null && left - inCart <= 0);
    const low = !out && left !== null && left <= 2;
    const sizes = Array.isArray(d.sizes) ? d.sizes : [];
    return `<article class="dish ${out ? 'out' : ''}" data-dish="${d.id}">
      <div class="ph">${d.photo_path ? `<img src="${esc(photoUrl(d.photo_path))}" alt="${esc(d.name)}" loading="lazy">` : (EMOJI[d.category] || '🍽️')}
        ${out ? '<span class="badge soldout">Sold Out</span>' : low ? `<span class="badge low">Only ${left - inCart} left for ${esc(L.fmtDate(state.date))}</span>` : ''}</div>
      <div class="body">
        <div class="small muted">${esc(d.category)}</div>
        <h3>${esc(d.name)}</h3>
        <div class="desc">${esc(d.description)}</div>
        ${sizes.map((sz) => {
          const c = state.cart.find((x) => x.dish_id === d.id && x.size === sz.label);
          return `<div class="size"><div><div>${esc(sz.label)}</div><div class="price">${peso(sz.price)}</div></div>
            ${c ? `<div class="qty"><button data-dec="${d.id}" data-size="${esc(sz.label)}" aria-label="Less">−</button><span>${c.qty}</span><button class="add" data-add="${d.id}" data-size="${esc(sz.label)}" aria-label="More" ${out ? 'disabled' : ''}>+</button></div>`
              : `<button class="btn primary sm" data-add="${d.id}" data-size="${esc(sz.label)}" ${out || !state.settings.store_open ? 'disabled' : ''}>Add</button>`}</div>`;
        }).join('')}
      </div></article>`;
  }

  function addToCart(id, size) {
    const d = state.dishes.find((x) => x.id === id); if (!d) return;
    const left = L.remaining(d, state.usage, state.date);
    const inCart = state.cart.filter((c) => c.dish_id === id).reduce((a, c) => a + c.qty, 0);
    if (d.sold_out || (left !== null && inCart + 1 > left)) { toast('Sorry, no more left for this date.', true); return; }
    const c = state.cart.find((x) => x.dish_id === id && x.size === size);
    if (c) c.qty++; else { const sz = d.sizes.find((x) => x.label === size); state.cart.push({ dish_id: id, name: d.name, size, price: Number(sz.price), qty: 1 }); }
    render();
  }
  function changeQty(id, size, delta) {
    const c = state.cart.find((x) => x.dish_id === id && x.size === size); if (!c) return;
    c.qty += delta; if (c.qty <= 0) state.cart = state.cart.filter((x) => x !== c);
    render(); if ($('#checkoutPanel')) renderCheckout();
  }
  const subtotal = () => state.cart.reduce((a, c) => a + c.price * c.qty, 0);

  function renderCart() {
    const n = state.cart.reduce((a, c) => a + c.qty, 0);
    $('#cartbar').classList.toggle('hidden', n === 0);
    $('#cartCount').textContent = `${n} item${n === 1 ? '' : 's'}`;
    $('#cartTotal').textContent = peso(subtotal());
  }
  $('#viewCart').onclick = () => openCheckout();

  // ---------- checkout ----------
  const form = { customer_name: '', mobile: '', time_slot: '', fulfilment: 'pickup', barangay: '', street: '', landmark: '', notes: '', gcash_ref: '' };

  function openCheckout(step = 1) {
    $('#sheetHost').innerHTML = `<div class="sheet" id="checkoutPanel"><div class="panel" id="panel"></div></div>`;
    $('#checkoutPanel').addEventListener('click', (e) => { if (e.target.id === 'checkoutPanel' && !state.checkout) closeSheet(); });
    renderCheckout(step);
  }
  function closeSheet() { $('#sheetHost').innerHTML = ''; }

  function saveForm() {
    $$('#panel [name]').forEach((el) => { form[el.name] = el.value; });
  }

  function renderCheckout(step = 1) {
    const p = $('#panel'); if (!p) return;
    const s = state.settings;
    if (step === 1) {
      const slots = L.SLOTS.map((sl) => `<option value="${esc(sl)}" ${form.time_slot === sl ? 'selected' : ''} ${slotOk(state.date, sl) ? '' : 'disabled'}>${esc(sl)}${slotOk(state.date, sl) ? '' : ' (too soon)'}</option>`).join('');
      p.innerHTML = `<div class="row between"><h2>Your order</h2><button class="btn ghost sm" id="closeSheet">Close</button></div>
        <div id="cartLines">${state.cart.map((c) => `<div class="line"><div><b>${esc(c.name)}</b><div class="small muted">${esc(c.size)} · ${peso(c.price)}</div></div>
          <div class="qty"><button data-cdec="${c.dish_id}" data-size="${esc(c.size)}">−</button><span>${c.qty}</span><button class="add" data-cadd="${c.dish_id}" data-size="${esc(c.size)}">+</button></div></div>`).join('') || '<p>Your order is empty.</p>'}</div>
        <div class="line"><b>Subtotal</b><b>${peso(subtotal())}</b></div>
        <h3 style="margin-top:18px">Order details</h3>
        <label for="f_name">Full name *</label><input type="text" id="f_name" name="customer_name" value="${esc(form.customer_name)}" autocomplete="name">
        <label for="f_mobile">Mobile number *</label><input type="tel" id="f_mobile" name="mobile" value="${esc(form.mobile)}" placeholder="09XX XXX XXXX" autocomplete="tel">
        <div class="grid2">
          <div><label for="f_date">Delivery / pickup date *</label><input type="date" id="f_date" value="${state.date}" min="${L.manilaDateStr()}"></div>
          <div><label for="f_slot">Time slot *</label><select id="f_slot" name="time_slot"><option value="">Choose…</option>${slots}</select></div>
        </div>
        <p class="small muted">Please order at least ${s.lead_time_hours} hours ahead. Stock shown is for the chosen date.</p>
        <label>Pickup or delivery? *</label>
        <div class="seg" id="ful"><button type="button" data-ful="pickup" class="${form.fulfilment === 'pickup' ? 'on' : ''}">Pickup</button><button type="button" data-ful="delivery" class="${form.fulfilment === 'delivery' ? 'on' : ''}">Delivery</button></div>
        ${form.fulfilment === 'pickup'
          ? (s.pickup_address ? `<p class="banner info">📍 Pickup at: ${esc(s.pickup_address)}</p>` : '')
          : `<label for="f_brgy">Barangay *</label><input type="text" id="f_brgy" name="barangay" value="${esc(form.barangay)}">
             <label for="f_street">House no. / Street *</label><input type="text" id="f_street" name="street" value="${esc(form.street)}">
             <label for="f_land">Landmark (for Lalamove / Grab rider)</label><input type="text" id="f_land" name="landmark" value="${esc(form.landmark)}" placeholder="e.g. beside 7-Eleven, blue gate">
             <p class="small muted">${esc(s.delivery_note || '')}${Number(s.delivery_fee) > 0 ? ` Delivery fee: ${peso(s.delivery_fee)}.` : ''}</p>`}
        <label for="f_notes">Special notes / allergies</label><textarea id="f_notes" name="notes" placeholder="e.g. no shrimp, extra sauce">${esc(form.notes)}</textarea>
        <div class="line" style="margin-top:10px"><b>Total</b><span class="total" id="grandTotal">${peso(subtotal() + (form.fulfilment === 'delivery' ? Number(s.delivery_fee || 0) : 0))}</span></div>
        <button class="btn primary big" id="toPay" style="margin-top:12px" ${state.cart.length ? '' : 'disabled'}>Continue to payment</button>`;
      $('#closeSheet').onclick = closeSheet;
      $$('[data-cdec]', p).forEach((b) => b.onclick = () => { saveForm(); changeQty(b.dataset.cdec, b.dataset.size, -1); if (!state.cart.length) closeSheet(); });
      $$('[data-cadd]', p).forEach((b) => b.onclick = () => { saveForm(); addToCart(b.dataset.cadd, b.dataset.size); renderCheckout(1); });
      $$('#ful button').forEach((b) => b.onclick = () => { saveForm(); form.fulfilment = b.dataset.ful; renderCheckout(1); });
      $('#f_date').onchange = (e) => { saveForm(); state.date = e.target.value || earliestDate(); if (form.time_slot && !slotOk(state.date, form.time_slot)) form.time_slot = ''; render(); renderCheckout(1); };
      $('#toPay').onclick = () => {
        saveForm();
        const err = validate();
        if (err) { toast(err, true); return; }
        placeOrder();
      };
    }
  }

  function validate() {
    if (form.customer_name.trim().length < 2) return 'Please enter your full name.';
    if (form.mobile.replace(/\D/g, '').length < 10) return 'Please enter a valid mobile number.';
    if (!form.time_slot) return 'Please choose a time slot.';
    if (!slotOk(state.date, form.time_slot)) return `Please choose a time at least ${state.settings.lead_time_hours} hours from now.`;
    if (form.fulfilment === 'delivery' && (!form.barangay.trim() || !form.street.trim())) return 'Please enter your Barangay and Street.';
    return '';
  }

  const ERR = { STORE_CLOSED: 'Sorry, we are not taking preorders right now.', LEAD_TIME: 'That time is too soon. Please choose a later date or time.', NOT_ENOUGH_STOCK: 'Sorry, not enough stock left for', SOLD_OUT: 'Sorry, this is sold out:', DISH_UNAVAILABLE: 'Sorry, this dish is no longer available:', SIZE_UNAVAILABLE: 'Sorry, that size is no longer available for', ADDRESS_REQUIRED: 'Please enter your Barangay and Street.', MOBILE_REQUIRED: 'Please enter a valid mobile number.' };

  async function placeOrder() {
    const btn = $('#toPay'); btn.disabled = true; btn.textContent = 'Sending order…';
    const payload = { ...form, delivery_date: state.date, items: state.cart.map((c) => ({ dish_id: c.dish_id, name: c.name, size: c.size, qty: c.qty })) };
    const { data, error } = await sb.rpc('lola_place_order', { p: payload });
    if (error) {
      const msg = error.message || '';
      const key = Object.keys(ERR).find((k) => msg.includes(k));
      toast(key ? ERR[key] + (msg.includes(':') && key.includes('_') && ['NOT_ENOUGH_STOCK', 'SOLD_OUT', 'DISH_UNAVAILABLE', 'SIZE_UNAVAILABLE'].includes(key) ? ' ' + msg.split(':').pop() : '') : 'Sorry, the order could not be sent. Please try again.', true);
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
    p.innerHTML = `<h2>Almost done! Pay to confirm</h2>
      <p>Your order code:</p><div class="code" id="orderCode">${esc(o.code)}</div>
      <div class="line" style="margin-top:12px"><b>Amount to pay</b><span class="total">${peso(o.total)}</span></div>
      ${s.qr_path ? `<img class="qr" src="${esc(photoUrl(s.qr_path))}" alt="GCash / QR Ph QR code">` : `<div class="banner warn">QR code coming soon. Please use the GCash details below or message us.</div>`}
      <div class="card"><div class="kv"><b>GCash name</b><span>${esc(s.gcash_name || 'To be announced')}</span><b>GCash number</b><span id="gcashNum">${esc(s.gcash_number || 'To be announced')}</span><b>Amount</b><span>${peso(o.total)}</span></div>
      ${s.gcash_number ? `<button class="btn sm ghost" id="copyNum" style="margin-top:8px">Copy GCash number</button>` : ''}</div>
      <p class="small muted">Scan the QR with GCash, Maya, or any bank app that supports QR Ph. Then enter the reference number and upload your receipt screenshot.</p>
      <label for="p_ref">GCash / QR Ph reference number</label><input type="text" id="p_ref" inputmode="numeric">
      <label for="p_receipt">Receipt screenshot</label><input type="file" id="p_receipt" accept="image/*">
      <div id="receiptPrev"></div>
      <button class="btn primary big" id="sendPay" style="margin-top:14px">Send payment proof</button>
      <button class="btn ghost big" id="laterPay" style="margin-top:8px">I'll pay later</button>`;
    if ($('#copyNum')) $('#copyNum').onclick = () => navigator.clipboard?.writeText(s.gcash_number).then(() => toast('GCash number copied'));
    $('#p_receipt').onchange = async (e) => { const f = e.target.files[0]; if (f) $('#receiptPrev').innerHTML = `<p class="small">📎 ${esc(f.name)}</p>`; };
    $('#sendPay').onclick = sendPayment;
    $('#laterPay').onclick = () => renderDone(false);
  }

  async function sendPayment() {
    const o = state.checkout; const ref = $('#p_ref').value.trim(); const f = $('#p_receipt').files[0];
    if (!ref && !f) { toast('Please enter the reference number or upload your receipt.', true); return; }
    const btn = $('#sendPay'); btn.disabled = true; btn.textContent = 'Sending…';
    try {
      let path = '';
      if (f) {
        let body = f, ext = 'jpg', type = f.type;
        if (f.type.startsWith('image/')) { body = L.dataUrlToBlob(await L.fileToJpeg(f, 1600, 0.8)); type = 'image/jpeg'; }
        else ext = 'pdf';
        path = `receipts/${o.id}/${Date.now()}.${ext}`;
        const { error } = await sb.storage.from('lola-receipts').upload(path, body, { contentType: type });
        if (error) throw error;
      }
      const { data, error } = await sb.rpc('lola_attach_payment', { p_id: o.id, p_code: o.code, p_ref: ref, p_receipt: path });
      if (error) throw error;
      renderDone(true);
    } catch (e) { console.error(e); toast('Could not send the payment proof. Please try again.', true); btn.disabled = false; btn.textContent = 'Send payment proof'; }
  }

  function renderDone(sent) {
    const o = state.checkout;
    $('#panel').innerHTML = `<div style="text-align:center"><div style="font-size:3.4rem">🎉</div><h2>Thank you! Order received</h2></div>
      <p style="text-align:center">Your order code:</p><div class="code">${esc(o.code)}</div>
      <div class="banner ${sent ? 'info' : 'warn'}" style="margin-top:14px">${sent ? 'Payment proof sent. We will check it and confirm your order.' : 'Your order is saved as Pending Payment. Please pay via GCash / QR Ph and send us your receipt with this order code.'}</div>
      <p class="muted">Please screenshot this page or save your order code. Total: <b>${peso(o.total)}</b>.</p>
      <button class="btn primary big" id="doneClose">Back to menu</button>`;
    $('#doneClose').onclick = () => { state.checkout = null; closeSheet(); };
  }

  // live updates: menu, stock and settings
  sb.channel('boutique-live')
    .on('postgres_changes', { event: '*', schema: 'lola', table: 'dishes' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'lola', table: 'stock_usage' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'lola', table: 'settings' }, refresh)
    .subscribe();

  await refresh();
  window.LolaBoutique = { state };
})();
