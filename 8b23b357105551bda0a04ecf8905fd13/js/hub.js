/* Lola Jing's All-in-One Hub: Smart Listing & Stock, Orders & Kitchen Prep, Client Boutique, Socials Monitor */
(async function () {
  const { sb, $, $$, esc, peso, photoUrl, toast, STATUS, icon } = L;
  const CATEGORIES = new Proxy([], { get: (_, k) => { const arr = (S.settings && Array.isArray(S.settings.categories) && S.settings.categories.length) ? S.settings.categories : L.CATEGORIES; const v = arr[k]; return typeof v === 'function' ? v.bind(arr) : v; } });
  const S = { tab: 'listing', settings: null, dishes: [], usage: [], orders: [], posts: [], enquiries: [], drafts: [], draftPhotos: [], menuPhotos: [], stockDate: L.manilaDateStr(), calYM: L.parseYM(L.manilaDateStr()), calPick: null, user: null };

  // ---------------- auth ----------------
  async function boot() {
    const { data } = await sb.auth.getSession();
    if (data.session) {
      const { data: staff } = await sb.rpc('lola_is_staff');
      if (staff) { S.user = data.session.user; return showHub(); }
      await sb.auth.signOut();
    }
    showLogin();
  }
  function showLogin() { $('#loginView').classList.remove('hidden'); $('#hubView').classList.add('hidden'); }
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#loginErr'); err.classList.add('hidden');
    const { error } = await sb.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#password').value });
    if (error) { err.textContent = 'Wrong email or password. Please try again.'; err.classList.remove('hidden'); return; }
    const { data: staff } = await sb.rpc('lola_is_staff');
    if (!staff) { await sb.auth.signOut(); err.textContent = 'This account is not a Lola Jing\'s staff account.'; err.classList.remove('hidden'); return; }
    $('#loginView').classList.add('hidden'); showHub();
  };
  $('#signOut').onclick = async () => { await sb.auth.signOut(); location.reload(); };
  $('#pwShow').onclick = () => { const p = $('#password'); p.type = p.type === 'password' ? 'text' : 'password'; };
  $('#quickOpen').onchange = async (e) => { const v = e.target.checked; const { error } = await sb.from('lola_settings').update({ store_open: v }).eq('id', 1); if (error) { toast(error.message, true); e.target.checked = !v; return; } toast(v ? 'Store opened. Preorders are on.' : 'Store closed for preorders'); await loadAll(); renderTab(); };
  function syncTop() {
    if (!S.settings) return;
    const q = $('#quickOpen'); if (q) q.checked = !!S.settings.store_open;
    const l = $('#quickOpenLbl'); if (l) l.textContent = S.settings.store_open ? 'Open' : 'Closed';
    const lg = $('#hubLogo'); const src = L.logoSrc(S.settings); if (lg && lg.getAttribute('src') !== src) lg.src = src;
  }

  async function showHub() {
    $('#hubView').classList.remove('hidden');
    await loadAll();
    L.applyBrand(S.settings);
    const h = location.hash.replace('#', '');
    setTab(['listing', 'orders', 'boutique', 'socials'].includes(h) ? h : 'listing');
    subscribe();
  }

  async function loadAll() {
    const [settings, dishes, usage, orders, posts, enq] = await Promise.all([
      L.loadSettings(), L.loadDishes(true),
      sb.from('lola_stock_usage').select('*').then((r) => r.data || []),
      sb.from('lola_orders').select('*').order('created_at', { ascending: false }).then((r) => r.data || []),
      sb.from('lola_social_posts').select('*').order('created_at', { ascending: false }).then((r) => r.data || []),
      sb.from('lola_enquiries').select('*').order('created_at', { ascending: false }).then((r) => r.data || []),
    ]);
    Object.assign(S, { settings, dishes, usage, orders, posts, enquiries: enq });
  }

  let reloadT;
  function scheduleReload() { clearTimeout(reloadT); reloadT = setTimeout(async () => { await loadAll(); L.applyBrand(S.settings); syncTop(); renderKpis(); if (!editing()) renderTab(); }, 250); }
  function editing() {
    const a = document.activeElement;
    return (a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && $('#tabHost').contains(a)) || $('#sheetHost').children.length > 0;
  }
  function subscribe() {
    sb.channel('hub-live')
      .on('postgres_changes', { event: 'INSERT', schema: 'lola', table: 'orders' }, (payload) => { if (payload && payload.new) triggerNewOrderAlert(payload.new, false); })
      .on('postgres_changes', { event: '*', schema: 'lola' }, scheduleReload)
      .subscribe((st) => { const d = $('#liveDot'); if (!d) return; d.innerHTML = st === 'SUBSCRIBED' ? '<span class="ld">●</span> Live' : '○ Connecting'; d.classList.toggle('off', st !== 'SUBSCRIBED'); });
  }

  $$('#tabs button').forEach((b) => b.onclick = () => setTab(b.dataset.tab));
  function setTab(t) {
    S.tab = t; history.replaceState(null, '', '#' + t);
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    renderTab(); window.scrollTo(0, 0);
  }
  function renderTab() {
    renderKpis(); syncTop();
    ({ listing: renderListing, orders: renderOrders, boutique: renderBoutique, socials: renderSocials })[S.tab]();
  }

  const closeSheet = () => { $('#sheetHost').innerHTML = ''; };
  function sheet(html) {
    $('#sheetHost').innerHTML = `<div class="sheet drawer" id="hubSheet"><div class="panel">${html}</div></div>`;
    return $('#hubSheet .panel');
  }

  // ================= KPI summary =================
  function renderKpis() {
    const box = $('#kpis'); if (!box || !S.settings) return;
    const today = L.manilaDateStr();
    const todays = S.orders.filter((o) => L.manilaDateStr(new Date(o.created_at)) === today && o.status !== 'cancelled');
    const pending = S.orders.filter((o) => o.status === 'pending_payment');
    const toCheck = pending.filter((o) => o.receipt_path || o.gcash_ref);
    const live = S.dishes.filter((d) => d.published && !d.sold_out);
    const low = S.dishes.filter((d) => { if (!d.published) return false; if (d.sold_out) return true; const r = L.remaining(d, S.usage, today); return r !== null && r <= 2; });
    const active = S.orders.filter((o) => ['pending_payment', 'paid', 'preparing'].includes(o.status) && o.delivery_date >= today);
    const dates = [...new Set(active.map((o) => o.delivery_date))].sort();
    const cards = [
      ['t1', 'receipt', todays.length, "Today's Orders", todays.length ? peso(todays.reduce((a, o) => a + Number(o.total || 0), 0)) + ' total' : 'No new orders yet', 'orders', 'orderList', false],
      ['t2', 'wallet', toCheck.length, 'Receipts to Check', pending.length + ' pending payment', 'orders', 'orderList', toCheck.length > 0],
      ['t3', 'box', live.length, 'Dishes Live', low.length ? low.length + ' low / sold out' : 'Stock looks good', 'listing', 'dishList', low.length > 0],
      ['t4', 'chef', dates.length, 'Upcoming Prep Days', dates.length ? 'Next: ' + L.fmtDate(dates[0]) : 'Nothing to cook yet', 'orders', 'prep', false],
    ];
    box.innerHTML = cards.map(([t, ic, n, l, s, go, sc, al]) => '<button type="button" class="kpi ' + t + (al ? ' alert' : '') + '" data-kgo="' + go + '" data-ksc="' + sc + '"><span class="k-ic">' + icon(ic) + '</span><span class="k-n">' + n + '</span><span class="k-l">' + esc(l) + '</span><span class="k-s">' + esc(s) + '</span></button>').join('');
    $$('[data-kgo]', box).forEach((b) => b.onclick = () => { if (S.tab !== b.dataset.kgo) setTab(b.dataset.kgo); setTimeout(() => $('#' + b.dataset.ksc)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); });
    const setC = (id, v) => { const e = $('#' + id); if (e) e.textContent = v ? String(v) : ''; };
    setC('tc-orders', pending.length); setC('tc-listing', low.length);
  }
  function paidBurst() {
    const d = document.createElement('div'); d.className = 'paid-burst';
    d.innerHTML = '<div><svg class="checkmark" viewBox="0 0 90 90"><circle cx="45" cy="45" r="40"/><path d="M27 46l12 12 24-26"/></svg>Marked Paid!</div>';
    document.body.appendChild(d); L.confetti(50); setTimeout(() => d.remove(), 1400);
  }
  function dropify(el, onFiles) {
    ['dragenter', 'dragover'].forEach((ev) => el.addEventListener(ev, (e) => { e.preventDefault(); el.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach((ev) => el.addEventListener(ev, (e) => { e.preventDefault(); el.classList.remove('drag'); }));
    el.addEventListener('drop', (e) => { const f = [...(e.dataTransfer?.files || [])]; if (f.length) onFiles(f); });
  }

  // ================= TAB 1: Smart Listing & Stock =================
  function renderListing() {
    const host = $('#tabHost');
    const samples = S.dishes.filter((d) => d.is_sample).length;
    host.innerHTML = `
      <div class="tabhead"><div><div class="eyebrow">Smart Listing</div><h2>Add dishes in seconds</h2><p>Snap a dish photo or upload a whole menu. We fill in the details and price ideas, then you check and publish.</p></div></div>
      <div class="bigchoice">
        <button id="btnPhoto"><span class="ic">${icon('camera')}</span>Upload Dish Photo<small>Drag &amp; drop or tap · Smart Photo Studio included</small></button>
        <button id="btnMenu"><span class="ic">${icon('file')}</span>Upload Full Menu<small>Photo, PDF or screenshot · updates without duplicates</small></button>
      </div>
      <input type="file" id="photoInput" accept="image/*" multiple class="hidden">
      <input type="file" id="menuInput" accept="image/*,application/pdf" class="hidden">
      <details class="card" id="pasteBox"><summary>✍️ Or paste menu text</summary>
        <textarea id="menuText" placeholder="Pancit Malabon - 850 / 1500&#10;Lumpiang Shanghai Small 300 / Medium 500 / Large 900&#10;Leche Flan ₱350"></textarea>
        <button class="btn primary big" id="readText" style="margin-top:8px">${icon('sparkle')} Read menu text</button>
      </details>
      <div class="card small row" style="flex-wrap:nowrap;align-items:flex-start;gap:14px">
        <input type="checkbox" class="tgl" id="aiToggle" ${S.settings.ai_enabled ? 'checked' : ''} aria-label="Use smart AI reading">
        <div><b>Smart AI reading</b> <span class="muted">(small pay-as-you-go cost, pennies per photo)</span><div class="muted">When off, the free built-in menu reader is used (₱0). Photos without AI still make a listing you can fill in.</div></div>
      </div>
      <div id="drafts"></div>

      <div class="section-title"><div><div class="eyebrow">Stock</div><h2>Stock Monitoring</h2></div>
        ${samples ? `<button class="btn sm danger" id="clearSamples">Clear Sample Items (${samples})</button>` : `<button class="btn sm ghost" id="loadSamples">Load Sample Filipino Menu</button>`}</div>
      <div class="card row"><label for="stockDate" style="margin:0">${icon('calendar')} Stock for date:</label><input type="date" id="stockDate" value="${S.stockDate}" style="width:auto" class="grow"></div>
      <div id="dishList"></div>`;
    $('#btnPhoto').onclick = () => $('#photoInput').click();
    $('#btnMenu').onclick = () => $('#menuInput').click();
    dropify($('#btnPhoto'), (f) => onDishPhotos(f.filter((x) => x.type.startsWith('image/'))));
    dropify($('#btnMenu'), (f) => onMenuFile(f[0]));
    $('#photoInput').onchange = (e) => onDishPhotos([...e.target.files]);
    $('#menuInput').onchange = (e) => onMenuFile(e.target.files[0]);
    $('#readText').onclick = () => readMenu({ text: $('#menuText').value });
    $('#aiToggle').onchange = async (e) => { await sb.from('lola_settings').update({ ai_enabled: e.target.checked }).eq('id', 1); toast(e.target.checked ? 'Smart AI reading on' : 'Free built-in reader on'); };
    $('#stockDate').onchange = (e) => { S.stockDate = e.target.value || L.manilaDateStr(); renderDishList(); };
    if ($('#loadSamples')) $('#loadSamples').onclick = loadSamples;
    if ($('#clearSamples')) $('#clearSamples').onclick = clearSamples;
    renderDrafts();
    renderDishList();
  }

  // ---- AI call with fallback ----
  async function smartList({ mode, images = [], text = '', hint = '' }) {
    if (S.settings.ai_enabled && (images.length || text)) {
      try {
        const { data, error } = await sb.functions.invoke(L.C.FN_SMART_LIST, { body: { mode, images, text, hint } });
        if (!error && data && Array.isArray(data.dishes) && data.dishes.length) return { dishes: data.dishes, source: 'ai', provider: data.provider };
      } catch (e) { /* fall back */ }
    }
    if (text) return { dishes: LolaParser.parseMenuText(text), source: 'local' };
    return { dishes: [], source: 'none' };
  }

  const normName = (n) => String(n || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function matchOf(d) { const k = normName(d.name); if (!k) return null; return S.dishes.find((x) => normName(x.name) === k) || null; }
  function markMatches() { S.drafts.forEach((d) => { d.matchId = matchOf(d)?.id || null; }); }
  function photoThumb(d) {
    if (d.photo) return `<img class="thumb" src="${d.photo}" alt="" data-studio-photo>`;
    const ex = matchOf(d);
    if (ex && ex.photo_path) return `<img class="thumb" src="${esc(photoUrl(ex.photo_path))}" alt="">`;
    return '';
  }

  function blankDraft(extra = {}) {
    return { name: '', description: '', category: 'Viands / Ulam', sizes: [{ label: 'Medium Bilao (8-10 pax)', price: 0 }, { label: 'Large Bilao (15-20 pax)', price: 0 }], photo: null, notes: '', daily_limit: null, ...extra };
  }

  async function onDishPhotos(files) {
    if (!files.length) return;
    toast('Reading photo…');
    try {
      const studio = await LolaStudio.open(files[0]);
      if (!studio) { $('#photoInput').value = ''; return; }
      toast('Reading photo…');
      const imgs = [];
      for (const f of files.slice(0, 4)) imgs.push(await L.fileToJpeg(f, 1200, 0.8));
      S.draftPhotos = imgs;
      const res = await smartList({ mode: 'dish', images: imgs });
      const d = res.dishes[0];
      S.drafts = [d ? { ...blankDraft(), ...d, sizes: d.sizes?.length ? d.sizes : blankDraft().sizes, photo: studio } : blankDraft({ photo: studio, notes: 'Please type the dish name and price.' })];
      const ex0 = matchOf(S.drafts[0]);
      if (ex0) Object.assign(S.drafts[0], { name: ex0.name, description: ex0.description || S.drafts[0].description, category: ex0.category, sizes: (ex0.sizes || []).map((x) => ({ ...x })), daily_limit: ex0.daily_limit, notes: 'Matches your existing listing. Its sizes and prices are kept; only the photo changes unless you edit below.' });
      markMatches();
      renderDrafts();
      toast(res.source === 'ai' ? 'Smart listing ready. Check and publish.' : 'Photo added. Fill in the details and publish.');
      $('#drafts')?.scrollIntoView({ behavior: 'smooth' });
    } catch (e) { toast(e.message || 'Could not read the photo', true); }
    $('#photoInput').value = '';
  }

  async function pdfToTextAndImages(file) {
    if (!window.pdfjsLib) {
      await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/pdf.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.mjs';
    }
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    let text = ''; const images = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 6); i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      // group items into lines by y position
      const rows = {};
      tc.items.forEach((it) => { const y = Math.round(it.transform[5] / 4); (rows[y] ||= []).push(it); });
      text += Object.keys(rows).sort((a, b) => b - a).map((y) => rows[y].sort((a, b) => a.transform[4] - b.transform[4]).map((it) => it.str).join(' ')).join('\n') + '\n';
      if (i <= 3) {
        const vp0 = page.getViewport({ scale: 1 }); const scale = Math.min(2, 1400 / vp0.width);
        const vp = page.getViewport({ scale }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        images.push(c.toDataURL('image/jpeg', 0.8));
      }
    }
    return { text: text.trim(), images };
  }

  async function onMenuFile(file) {
    if (!file) return;
    toast('Reading menu…');
    try {
      if (file.type === 'application/pdf') {
        const { text, images } = await pdfToTextAndImages(file);
        await readMenu({ text, images: S.settings.ai_enabled ? images : [] });
      } else {
        const img = await L.fileToJpeg(file, 1600, 0.85);
        await readMenu({ images: [img] });
      }
    } catch (e) { console.error(e); toast('Could not read that file. Try a photo or paste the menu text.', true); }
    $('#menuInput').value = '';
  }

  async function readMenu({ text = '', images = [] }) {
    if (!text.trim() && !images.length) { toast('Please paste or upload a menu first.', true); return; }
    toast('Reading menu…');
    const res = await smartList({ mode: 'menu', text, images });
    let dishes = res.dishes;
    if (!dishes.length && text) dishes = LolaParser.parseMenuText(text);
    if (!dishes.length) {
      toast(images.length ? 'The photo could not be read automatically. Paste the menu text instead, or add dishes one by one.' : 'No dishes found in that text.', true);
      if (images.length) { S.drafts = [blankDraft({ photo: images[0] })]; renderDrafts(); }
      return;
    }
    S.drafts = dishes.map((d, i) => ({ ...blankDraft(), ...d, sizes: d.sizes?.length ? d.sizes : blankDraft().sizes, photo: null }));
    markMatches();
    renderDrafts();
    toast(`${S.drafts.length} dish${S.drafts.length === 1 ? '' : 'es'} found${res.source === 'local' ? ' (free reader)' : ''}. Check and Publish All.`);
    $('#drafts')?.scrollIntoView({ behavior: 'smooth' });
  }

  function sizeRow(prefix, i, j, sz) {
    return `<div class="row" style="margin:6px 0" data-sizerow>
      <input type="text" value="${esc(sz.label)}" data-${prefix}="label" data-i="${i}" data-j="${j}" style="flex:2;min-width:140px" aria-label="Size">
      <div class="stepper"><button type="button" data-price="-50" data-i="${i}" data-j="${j}" aria-label="Minus 50">−</button>
      <input type="number" inputmode="numeric" min="0" step="10" value="${Number(sz.price) || 0}" data-${prefix}="price" data-i="${i}" data-j="${j}" aria-label="Price in pesos">
      <button type="button" data-price="50" data-i="${i}" data-j="${j}" aria-label="Plus 50">+</button></div>
      <button type="button" class="btn sm danger" data-rmsize data-i="${i}" data-j="${j}">✕</button></div>`;
  }
  function catOptions(sel) { const list = [...CATEGORIES]; if (sel && !list.includes(sel)) list.push(sel); return list.map((c) => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join(''); }

  function renderDrafts() {
    const box = $('#drafts'); if (!box) return;
    if (!S.drafts.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="section-title"><h3>Check before publishing (${S.drafts.length})</h3></div>` +
      S.drafts.map((d, i) => `<div class="card" data-draft="${i}">
        <div class="row" style="margin-bottom:6px">${matchOf(d) ? `<span class="badge update" data-match>🔄 Update existing: “${esc(matchOf(d).name)}”</span>` : '<span class="badge newdish">🆕 New dish</span>'}</div>
        <div class="row">${photoThumb(d)}<div class="grow"><label style="margin-top:0">Dish name</label><input type="text" data-d="name" data-i="${i}" value="${esc(d.name)}"></div></div>
        ${d.notes ? `<p class="banner warn small">💡 ${esc(d.notes)}</p>` : ''}
        <label>Description</label><textarea data-d="description" data-i="${i}">${esc(d.description)}</textarea>
        <div class="grid2"><div><label>Category</label><select data-d="category" data-i="${i}">${catOptions(d.category)}</select></div>
          <div><label>Daily limit (optional)</label><input type="number" min="0" data-d="daily_limit" data-i="${i}" value="${d.daily_limit ?? ''}" placeholder="No limit"></div></div>
        <label>Sizes &amp; prices (₱) · tap − / + to change by ₱50</label>
        ${d.sizes.map((sz, j) => sizeRow('ds', i, j, sz)).join('')}
        <div class="row"><button class="btn sm" data-addsize data-i="${i}">+ Add size</button><label class="btn sm gold">📷 ${d.photo || (matchOf(d) && matchOf(d).photo_path) ? 'Replace' : 'Add'} Photo<input type="file" accept="image/*" class="hidden" data-dphoto data-i="${i}"></label></div>
        <div class="row" style="margin-top:12px"><button class="btn primary grow" data-publish data-i="${i}">${matchOf(d) ? 'Update listing' : 'Publish'}</button><button class="btn danger" data-rmdraft data-i="${i}">Remove</button></div>
      </div>`).join('') +
      (S.drafts.length > 1 ? `<button class="btn primary big" id="publishAll">Publish All (${S.drafts.length})</button>` : '') +
      (S.drafts.some((d) => matchOf(d)) ? `<p class="small muted">🔄 Dishes marked “Update existing” will update that listing (description, sizes, prices) instead of making a duplicate. Photos are only replaced if you add one.</p>` : '') +
      `<button class="btn ghost big" id="discardDrafts" style="margin-top:8px">Discard drafts</button>`;

    $$('[data-d]', box).forEach((el) => el.onchange = () => { const d = S.drafts[+el.dataset.i]; d[el.dataset.d] = el.dataset.d === 'daily_limit' ? (el.value === '' ? null : Math.max(0, +el.value)) : el.value; if (el.dataset.d === 'name') renderDrafts(); });
    $$('[data-ds]', box).forEach((el) => el.onchange = () => { const sz = S.drafts[+el.dataset.i].sizes[+el.dataset.j]; sz[el.dataset.ds] = el.dataset.ds === 'price' ? Math.max(0, +el.value || 0) : el.value; });
    $$('[data-price]', box).forEach((b) => b.onclick = () => {
      const i = +b.dataset.i, j = +b.dataset.j; const sz = S.drafts[i].sizes[j];
      sz.price = Math.max(0, (Number(sz.price) || 0) + Number(b.dataset.price));
      const inp = $(`[data-ds="price"][data-i="${i}"][data-j="${j}"]`, box); if (inp) inp.value = sz.price;
    });
    $$('[data-rmsize]', box).forEach((b) => b.onclick = () => { S.drafts[+b.dataset.i].sizes.splice(+b.dataset.j, 1); renderDrafts(); });
    $$('[data-addsize]', box).forEach((b) => b.onclick = () => { S.drafts[+b.dataset.i].sizes.push({ label: 'New size', price: 0 }); renderDrafts(); });
    $$('[data-dphoto]', box).forEach((inp) => inp.onchange = async () => { if (inp.files[0]) { const out = await LolaStudio.open(inp.files[0]); if (out) S.drafts[+inp.dataset.i].photo = out; renderDrafts(); } });
    $$('[data-rmdraft]', box).forEach((b) => b.onclick = () => { S.drafts.splice(+b.dataset.i, 1); renderDrafts(); });
    $$('[data-publish]', box).forEach((b) => b.onclick = () => publishDrafts([+b.dataset.i]));
    if ($('#publishAll')) $('#publishAll').onclick = () => publishDrafts(S.drafts.map((_, i) => i));
    $('#discardDrafts').onclick = () => { S.drafts = []; renderDrafts(); };
  }

  async function publishDrafts(idxs) {
    const list = idxs.map((i) => S.drafts[i]);
    if (list.some((d) => !d.name.trim())) { toast('Please give every dish a name.', true); return; }
    toast('Publishing…');
    try {
      let added = 0, updated = 0;
      for (const d of list) {
        let photo_path = null;
        if (d.photo && d.photo.startsWith('data:')) photo_path = await L.uploadPhoto(d.photo);
        const sizes = d.sizes.map((s) => ({ label: s.label, price: Number(s.price) || 0 }));
        const ex = matchOf(d);
        if (ex) {
          const patch = { description: d.description || ex.description || '', category: d.category || ex.category, sizes, is_sample: false };
          if (photo_path) patch.photo_path = photo_path;
          if (d.daily_limit !== null && d.daily_limit !== undefined) patch.daily_limit = d.daily_limit;
          const { error } = await sb.from('lola_dishes').update(patch).eq('id', ex.id);
          if (error) throw error;
          updated++;
        } else {
          const { error } = await sb.from('lola_dishes').insert({ name: d.name.trim(), description: d.description || '', category: d.category || 'Others', sizes, photo_path, daily_limit: d.daily_limit ?? null, published: true });
          if (error) throw error;
          added++;
        }
      }
      S.drafts = S.drafts.filter((_, i) => !idxs.includes(i));
      await loadAll(); renderListing();
      toast([added ? `${added} new dish${added === 1 ? '' : 'es'} published` : '', updated ? `${updated} existing listing${updated === 1 ? '' : 's'} updated` : ''].filter(Boolean).join(' · ') + '. Live on the Client Boutique.');
    } catch (e) { console.error(e); toast('Could not publish: ' + (e.message || e), true); }
  }

  // ---- stock list ----
  function renderDishList() {
    const box = $('#dishList'); if (!box) return;
    if (!S.dishes.length) { box.innerHTML = `<div class="card" style="text-align:center"><p class="muted">No dishes yet. Upload a photo or a menu above, or tap “Load Sample Filipino Menu” to try it out.</p></div>`; return; }
    const today = S.stockDate;
    const nSold = S.dishes.filter((d) => d.sold_out).length, nHidden = S.dishes.filter((d) => !d.published).length;
    const nLow = S.dishes.filter((d) => { const r = L.remaining(d, S.usage, today); return !d.sold_out && r !== null && r <= 2; }).length;
    box.innerHTML = '<div class="pill-list" style="margin:2px 0 4px"><span class="badge paid">' + (S.dishes.length - nSold - nHidden) + ' live</span>' + (nLow ? '<span class="badge low">' + nLow + ' low stock</span>' : '') + (nSold ? '<span class="badge soldout">' + nSold + ' sold out</span>' : '') + (nHidden ? '<span class="badge">' + nHidden + ' hidden</span>' : '') + '</div>' + S.dishes.map((d) => {
      const left = L.remaining(d, S.usage, S.stockDate);
      const low = left !== null && left <= 2;
      return `<div class="card dishcard ${d.sold_out ? 'is-out' : ''}" data-dish="${d.id}">
        <div class="row" style="align-items:flex-start;flex-wrap:nowrap;gap:14px">
          ${d.photo_path ? `<img class="thumb" src="${esc(photoUrl(d.photo_path))}" alt="">` : `<div class="thumb" title="No photo yet">${L.plateSvg(d)}</div>`}
          <div class="grow" style="min-width:0"><div class="pill-list"><span class="chip">${esc(d.category)}</span>${d.is_sample ? '<span class="badge sample">Sample</span>' : ''}${!d.published ? '<span class="badge">Hidden</span>' : ''}${d.sold_out ? '<span class="badge soldout">Sold Out</span>' : ''}${low && !d.sold_out ? `<span class="badge low">Low stock: ${left} left</span>` : ''}${!d.photo_path ? '<span class="badge">📷 Needs photo</span>' : ''}</div>
            <h3 style="margin:6px 0 0">${esc(d.name)}</h3>
            <div class="sizes-mini">${(d.sizes || []).map((s) => `<span>${esc(s.label)} <b>${peso(s.price)}</b></span>`).join('')}</div></div>
        </div>
        <div class="stockctl" style="margin-top:12px">
          <span class="small"><b>Daily limit:</b> ${d.daily_limit ?? 'No limit'}</span>
          <button class="btn sm ghost" data-lim="-1" data-id="${d.id}" aria-label="Lower daily limit">−</button><button class="btn sm ghost" data-lim="1" data-id="${d.id}" aria-label="Raise daily limit">+</button>
          <span class="grow"></span>
          <span class="small"><b>Left ${esc(L.fmtDate(S.stockDate))}:</b></span><span class="n">${left === null ? '∞' : left}</span>
        </div>
        <div class="actions">
          <button class="toggle-sold ${d.sold_out ? 'on' : ''}" data-sold="${d.id}" role="switch" aria-checked="${d.sold_out ? 'true' : 'false'}"><span class="knob"></span>${d.sold_out ? 'Sold Out ✓ (tap to reopen)' : 'One-Tap Sold Out'}</button>
          <button class="btn sm ghost" data-nolimit="${d.id}">${d.daily_limit === null ? 'Set daily limit' : 'No limit'}</button>
          <button class="btn sm ghost" data-reset="${d.id}" ${d.daily_limit === null ? 'disabled' : ''}>Reset Daily Stock</button>
        </div>
        <div class="actions"><button class="btn sm ghost" data-edit="${d.id}">${icon('edit')} Edit</button><button class="btn sm ghost" data-hide="${d.id}">${icon(d.published ? 'eyeoff' : 'eye')} ${d.published ? 'Hide from store' : 'Show in store'}</button><button class="btn sm danger" data-del="${d.id}">${icon('trash')} Delete</button></div>
      </div>`;
    }).join('');
    const upd = async (id, patch, msg) => { const { error } = await sb.from('lola_dishes').update(patch).eq('id', id); if (error) toast(error.message, true); else if (msg) toast(msg); await loadAll(); renderDishList(); };
    $$('[data-lim]', box).forEach((b) => b.onclick = () => { const d = S.dishes.find((x) => x.id === b.dataset.id); upd(d.id, { daily_limit: Math.max(0, (d.daily_limit ?? 0) + Number(b.dataset.lim)) }); });
    $$('[data-nolimit]', box).forEach((b) => b.onclick = () => { const d = S.dishes.find((x) => x.id === b.dataset.nolimit); upd(d.id, { daily_limit: d.daily_limit === null ? 10 : null }); });
    $$('[data-reset]', box).forEach((b) => b.onclick = async () => { const { error } = await sb.from('lola_stock_usage').delete().eq('dish_id', b.dataset.reset).eq('for_date', S.stockDate); if (error) toast(error.message, true); else toast('Daily stock reset'); await loadAll(); renderDishList(); });
    $$('[data-sold]', box).forEach((b) => b.onclick = () => { const d = S.dishes.find((x) => x.id === b.dataset.sold); upd(d.id, { sold_out: !d.sold_out }, d.sold_out ? 'Back on sale' : 'Marked Sold Out'); });
    $$('[data-hide]', box).forEach((b) => b.onclick = () => { const d = S.dishes.find((x) => x.id === b.dataset.hide); upd(d.id, { published: !d.published }); });
    $$('[data-del]', box).forEach((b) => b.onclick = async () => { const d = S.dishes.find((x) => x.id === b.dataset.del); if (!confirm(`Delete "${d.name}" from the menu?`)) return; const { error } = await sb.from('lola_dishes').delete().eq('id', d.id); if (error) toast(error.message, true); else toast('Deleted'); await loadAll(); renderDishList(); });
    $$('[data-edit]', box).forEach((b) => b.onclick = () => editDish(b.dataset.edit));
  }

  function editDish(id) {
    const d = S.dishes.find((x) => x.id === id); if (!d) return;
    const e = { ...d, sizes: (d.sizes || []).map((s) => ({ ...s })), newPhoto: null };
    const draw = () => {
      const p = sheet(`<div class="row between"><h2>Edit dish</h2><button class="btn ghost sm" id="eClose">Close</button></div>
        <div class="row">${e.newPhoto ? `<img class="thumb" src="${e.newPhoto}">` : d.photo_path ? `<img class="thumb" src="${esc(photoUrl(d.photo_path))}">` : `<div class="thumb">🍽️</div>`}<label class="btn sm gold">📷 ${d.photo_path || e.newPhoto ? 'Replace' : 'Add'} Photo<input type="file" id="ePhoto" accept="image/*" class="hidden"></label></div>
        <label>Dish name</label><input type="text" id="eName" value="${esc(e.name)}">
        <label>Description</label><textarea id="eDesc">${esc(e.description)}</textarea>
        <div class="grid2"><div><label>Category</label><select id="eCat">${catOptions(e.category)}</select></div><div><label>Daily limit</label><input type="number" min="0" id="eLim" value="${e.daily_limit ?? ''}" placeholder="No limit"></div></div>
        <label>Sizes &amp; prices (₱)</label>${e.sizes.map((sz, j) => sizeRow('es', 0, j, sz)).join('')}
        <button class="btn sm" id="eAddSize">+ Add size</button>
        <button class="btn primary big" id="eSave" style="margin-top:14px">Save changes</button>`);
      const keep = () => { e.name = $('#eName').value; e.description = $('#eDesc').value; e.category = $('#eCat').value; e.daily_limit = $('#eLim').value === '' ? null : Math.max(0, +$('#eLim').value); $$('[data-es]', p).forEach((el) => { e.sizes[+el.dataset.j][el.dataset.es] = el.dataset.es === 'price' ? Math.max(0, +el.value || 0) : el.value; }); };
      $('#eClose').onclick = closeSheet;
      $$('[data-price]', p).forEach((b) => b.onclick = () => { keep(); const j = +b.dataset.j; e.sizes[j].price = Math.max(0, e.sizes[j].price + Number(b.dataset.price)); draw(); });
      $$('[data-rmsize]', p).forEach((b) => b.onclick = () => { keep(); e.sizes.splice(+b.dataset.j, 1); draw(); });
      $('#eAddSize').onclick = () => { keep(); e.sizes.push({ label: 'New size', price: 0 }); draw(); };
      $('#ePhoto').onchange = async (ev) => { if (ev.target.files[0]) { keep(); const f = ev.target.files[0]; const out = await LolaStudio.open(f); if (out) e.newPhoto = out; draw(); } };
      $('#eSave').onclick = async () => {
        keep();
        const patch = { name: e.name.trim(), description: e.description, category: e.category, daily_limit: e.daily_limit, sizes: e.sizes };
        if (e.newPhoto) patch.photo_path = await L.uploadPhoto(e.newPhoto);
        const { error } = await sb.from('lola_dishes').update(patch).eq('id', id);
        if (error) { toast(error.message, true); return; }
        closeSheet(); await loadAll(); renderDishList(); toast('Saved');
      };
    };
    draw();
  }

  const SAMPLES = [
    { name: 'Pancit Malabon', category: 'Pancit & Noodles', description: 'Thick rice noodles in a rich, savoury orange sauce, topped with shrimp, squid, egg and chicharon. A fiesta favourite.', sizes: [{ label: 'Medium Bilao (8-10 pax)', price: 850 }, { label: 'Large Bilao (15-20 pax)', price: 1500 }], daily_limit: 6 },
    { name: 'Lumpiang Shanghai', category: 'Lumpia & Merienda', description: 'Crispy golden spring rolls filled with seasoned pork and vegetables. Served with sweet chilli sauce.', sizes: [{ label: 'Small Tray (30 pcs)', price: 450 }, { label: 'Large Tray (60 pcs)', price: 850 }], daily_limit: 8 },
    { name: 'Kare-Kare', category: 'Viands / Ulam', description: 'Tender beef and vegetables in a rich peanut sauce, served with bagoong. Home-cooked the traditional way.', sizes: [{ label: 'Medium Tray (8-10 pax)', price: 1200 }, { label: 'Large Tray (15-20 pax)', price: 2100 }], daily_limit: 2 },
    { name: 'Leche Flan', category: 'Desserts & Kakanin', description: 'Silky smooth caramel custard, a sweet classic to finish any celebration.', sizes: [{ label: 'Small (6 in)', price: 350 }, { label: 'Large (9 in)', price: 650 }], daily_limit: 5 },
  ];
  async function loadSamples() {
    const { error } = await sb.from('lola_dishes').insert(SAMPLES.map((s, i) => ({ ...s, is_sample: true, sort_order: i })));
    if (error) toast(error.message, true); else toast('Sample menu loaded');
    await loadAll(); renderListing();
  }
  async function clearSamples() {
    const { error } = await sb.from('lola_dishes').delete().eq('is_sample', true);
    if (error) toast(error.message, true); else toast('Sample items cleared');
    await loadAll(); renderListing();
  }


  // ================= Notifications, Chime, Smart Reminders & .ics Calendar Export =================
  function notifCfg() {
    return { sound_enabled: true, browser_alerts: true, prep_alarm_hours: 24, handoff_alarm_hours: 3, alert_email: '', viber_note: '', ...(S.settings?.notification_settings || {}) };
  }
  function playChime() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.type = 'triangle'; osc.frequency.setValueAtTime(freq, now + idx * 0.11);
        gain.gain.setValueAtTime(0.001, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.11 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.42);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now + idx * 0.11); osc.stop(now + idx * 0.11 + 0.45);
      });
      setTimeout(() => { try { ctx.close(); } catch {} }, 1200);
      return true;
    } catch { return false; }
  }
  function fireBrowserNotif(title, body) {
    try {
      if ('Notification' in window && Notification.permission === 'granted' && notifCfg().browser_alerts) {
        new Notification(title, { body, icon: 'assets/lola-jings-logo.png', badge: 'assets/lola-jings-logo.png' });
        return true;
      }
    } catch {}
    return false;
  }
  function triggerNewOrderAlert(o, isTest = false) {
    const cfg = notifCfg();
    if (cfg.sound_enabled) playChime();
    const title = (isTest ? '🔔 Test Alert · ' : '🎉 New Preorder · ') + (o.code || 'Lola Jing\'s');
    const body = (o.customer_name || 'Customer') + ' · ' + L.fmtDate(o.delivery_date) + ' · ' + peso(o.total || 0);
    fireBrowserNotif(title, body);
    const bar = $('#newOrderAlert'); if (!bar) return;
    bar.innerHTML = '<div class="oa-inner"><span class="oa-ic">' + icon('sparkle') + '</span><div class="grow"><b>' + esc(title) + '</b><div class="small">' + esc(body) + (o.time_slot ? ' · ' + esc(o.time_slot) : '') + '</div></div>' +
      '<button type="button" class="btn sm sun" id="oaView">View Order</button><button type="button" class="iconbtn oa-x" id="oaDismiss" aria-label="Dismiss">' + icon('x') + '</button></div>';
    bar.classList.remove('hidden');
    $('#oaDismiss').onclick = () => bar.classList.add('hidden');
    $('#oaView').onclick = () => {
      bar.classList.add('hidden');
      if (S.tab !== 'orders') setTab('orders');
      setTimeout(() => { const el = o.id ? $('[data-order="' + o.id + '"]') : $('#orderList'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
    };
  }
  function icsUtc(dateObj) {
    return dateObj.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  }
  function icsEsc(s) {
    return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  }
  function buildIcsEvent({ uid, start, end, summary, description, location }) {
    const cfg = notifCfg();
    const prepH = Math.max(1, Number(cfg.prep_alarm_hours) || 24);
    const handH = Math.max(1, Number(cfg.handoff_alarm_hours) || 3);
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lola Jings//Catering Hub v1.3.0//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:' + uid + '@lola-jings',
      'DTSTAMP:' + icsUtc(new Date()),
      'DTSTART:' + icsUtc(start),
      'DTEND:' + icsUtc(end),
      'SUMMARY:' + icsEsc(summary),
      'DESCRIPTION:' + icsEsc(description),
      location ? 'LOCATION:' + icsEsc(location) : '',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT' + prepH + 'H', 'DESCRIPTION:Ingredient & kitchen prep reminder (' + prepH + 'h before) - ' + icsEsc(summary), 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT' + handH + 'H', 'DESCRIPTION:Pickup/delivery handoff reminder (' + handH + 'h before) - ' + icsEsc(summary), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].filter(Boolean);
    return lines.join('\r\n') + '\r\n';
  }
  function buildOrderIcs(o) {
    const start = L.slotStart(o.delivery_date, o.time_slot || 'Morning (8am - 11am)');
    const end = new Date(start.getTime() + 3 * 3600e3);
    const items = (o.items || []).map((it) => '- ' + it.qty + 'x ' + it.name + ' (' + it.size + ')').join('\n');
    const loc = o.fulfilment === 'delivery'
      ? [o.street, o.barangay ? 'Brgy. ' + o.barangay : '', o.landmark ? 'Landmark: ' + o.landmark : ''].filter(Boolean).join(', ')
      : (S.settings?.pickup_address || 'Pickup at Lola Jing\'s');
    const desc = 'Order ' + o.code + ' (' + (STATUS[o.status] || o.status) + ')\nCustomer: ' + o.customer_name + ' (' + o.mobile + ')\nFulfilment: ' + o.fulfilment + '\nTotal: ' + peso(o.total) + '\n\nItems:\n' + items + (o.notes ? '\n\nNotes: ' + o.notes : '');
    return buildIcsEvent({ uid: 'order-' + (o.id || o.code), start, end, summary: 'Lola Jing\'s ' + o.code + ' · ' + o.customer_name, description: desc, location: loc });
  }
  function buildPrepDayIcs(dateStr, dayOrders) {
    const start = new Date(dateStr + 'T07:00:00+08:00');
    const end = new Date(dateStr + 'T11:00:00+08:00');
    const totals = {};
    dayOrders.forEach((o) => (o.items || []).forEach((it) => { const k = it.name + ' (' + it.size + ')'; totals[k] = (totals[k] || 0) + it.qty; }));
    const lines = Object.entries(totals).sort().map(([k, q]) => '- ' + q + 'x ' + k).join('\n');
    const customers = dayOrders.map((o) => '• ' + o.code + ' ' + o.customer_name + ' (' + o.time_slot + ', ' + o.fulfilment + ')').join('\n');
    return buildIcsEvent({ uid: 'prep-' + dateStr, start, end, summary: 'Lola Jing\'s Kitchen Prep · ' + dayOrders.length + ' order' + (dayOrders.length === 1 ? '' : 's'), description: 'Total dishes to cook:\n' + lines + '\n\nOrders:\n' + customers, location: S.settings?.pickup_address || 'Lola Jing\'s Kitchen' });
  }
  function downloadIcs(filename, icsText) {
    const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Calendar reminder downloaded (' + filename + ')');
  }
  function remindersHtml() {
    const today = L.manilaDateStr();
    const diffDays = (ds) => Math.round((new Date(ds + 'T12:00:00+08:00') - new Date(today + 'T12:00:00+08:00')) / 86400e3);
    const pending = S.orders.filter((o) => o.status === 'pending_payment');
    const active = S.orders.filter((o) => ['pending_payment', 'paid', 'preparing'].includes(o.status));
    const urgent = active.filter((o) => { const d = diffDays(o.delivery_date); return d >= 0 && d <= 1; });
    const upcoming = active.filter((o) => { const d = diffDays(o.delivery_date); return d >= 2 && d <= 5; });
    return '<div class="reminders-panel" id="remindersPanel">' +
      '<div class="rem-box rem-action"><div class="rem-h"><span>🔴 Action Needed</span><b>' + pending.length + '</b></div>' +
        (pending.length ? '<div class="rem-list">' + pending.slice(0, 3).map((o) => '<div><b>' + esc(o.code) + '</b> ' + esc(o.customer_name) + ' · ' + (o.receipt_path ? 'Receipt ready' : 'Awaiting receipt') + '</div>').join('') + '</div>' : '<div class="small muted">All receipts checked!</div>') + '</div>' +
      '<div class="rem-box rem-urgent"><div class="rem-h"><span>🟠 Due Today / Tomorrow</span><b>' + urgent.length + '</b></div>' +
        (urgent.length ? '<div class="rem-list">' + urgent.slice(0, 3).map((o) => '<div><b>' + esc(L.fmtDate(o.delivery_date)) + '</b> ' + esc(o.customer_name) + ' · ' + (o.items || []).reduce((a, x) => a + x.qty, 0) + ' items</div>').join('') + '</div>' : '<div class="small muted">No urgent orders in the next 48h.</div>') + '</div>' +
      '<div class="rem-box rem-soon"><div class="rem-h"><span>🔵 Coming Up (Next 5 Days)</span><b>' + upcoming.length + '</b></div>' +
        (upcoming.length ? '<div class="rem-list">' + upcoming.slice(0, 3).map((o) => '<div><b>' + esc(L.fmtDate(o.delivery_date)) + '</b> ' + esc(o.customer_name) + ' · ' + peso(o.total) + '</div>').join('') + '</div>' : '<div class="small muted">No upcoming preorders in the next 5 days.</div>') + '</div>' +
    '</div>';
  }
  function notifSettingsHtml() {
    const cfg = notifCfg();
    const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    const permLabel = perm === 'granted' ? 'Device alerts ON ✓' : perm === 'denied' ? 'Blocked in browser settings' : perm === 'unsupported' ? 'Not supported on this browser' : 'Enable Device Alerts';
    return '<div class="card" id="notifSettingsCard"><h3>🔔 Order Alerts &amp; Phone Reminders (₱0)</h3>' +
      '<p class="small muted" style="margin-top:0">Get an instant chime &amp; device alert whenever a new order arrives while the Hub is open, or tap <b>Add Reminder</b> on any order to save it to your phone calendar with automatic alarms.</p>' +
      '<div class="row" style="margin:10px 0"><button type="button" class="btn sm primary" id="enableAlerts" ' + (perm === 'granted' || perm === 'unsupported' ? 'disabled' : '') + '>' + esc(permLabel) + '</button><button type="button" class="btn sm sun" id="testAlert">🔔 Test Alert</button></div>' +
      '<div class="row" style="margin:10px 0;gap:18px"><label class="switch"><input type="checkbox" class="tgl" id="nfBrowser" ' + (cfg.browser_alerts ? 'checked' : '') + '> Browser alerts</label><label class="switch"><input type="checkbox" class="tgl" id="nfSound" ' + (cfg.sound_enabled ? 'checked' : '') + '> Alert sound chime</label></div>' +
      '<div class="grid2"><div><label for="nfPrepHrs">Prep reminder (hours before)</label><input type="number" id="nfPrepHrs" min="1" max="168" value="' + (Number(cfg.prep_alarm_hours) || 24) + '"></div><div><label for="nfHandoffHrs">Pickup/delivery alarm (hours before)</label><input type="number" id="nfHandoffHrs" min="1" max="48" value="' + (Number(cfg.handoff_alarm_hours) || 3) + '"></div></div>' +
      '<label for="nfEmail">Alert email(s) (optional, for future email forwarding)</label><input type="text" id="nfEmail" value="' + esc(cfg.alert_email || '') + '" placeholder="e.g. lolajings@example.com">' +
      '<label for="nfViber">Viber / Messenger reminder contact note (optional)</label><input type="text" id="nfViber" value="' + esc(cfg.viber_note || '') + '" placeholder="e.g. Forward new orders to Family Viber group">' +
      '<button type="button" class="btn primary big" id="saveNotif" style="margin-top:14px">Save notification settings</button></div>';
  }
  function bindNotifSettings(host) {
    const eb = $('#enableAlerts', host);
    if (eb) eb.onclick = async () => {
      if (!('Notification' in window)) { toast('This browser does not support device notifications.', true); return; }
      const p = await Notification.requestPermission();
      toast(p === 'granted' ? 'Device alerts enabled!' : 'Permission was not granted.');
      renderOrders();
    };
    const tb = $('#testAlert', host);
    if (tb) tb.onclick = () => {
      triggerNewOrderAlert({ code: 'LJ-TEST-001', customer_name: 'Maria Santos (Sample)', delivery_date: L.earliestAvailableDate(S.settings), time_slot: 'Midday (11am - 2pm)', total: 485 }, true);
      toast('Test alert triggered!');
    };
    const sbBtn = $('#saveNotif', host);
    if (sbBtn) sbBtn.onclick = async () => {
      const next = {
        browser_alerts: $('#nfBrowser').checked,
        sound_enabled: $('#nfSound').checked,
        prep_alarm_hours: Math.max(1, Number($('#nfPrepHrs').value) || 24),
        handoff_alarm_hours: Math.max(1, Number($('#nfHandoffHrs').value) || 3),
        alert_email: $('#nfEmail').value.trim(),
        viber_note: $('#nfViber').value.trim(),
      };
      const { error } = await sb.from('lola_settings').update({ notification_settings: next }).eq('id', 1);
      if (error) toast(error.message, true); else { S.settings.notification_settings = next; toast('Notification settings saved'); }
    };
  }

  // ================= TAB 2: Orders & Kitchen Prep =================
  S.orderFilter = 'active';
  function renderOrders() {
    const host = $('#tabHost');
    const counts = {}; S.orders.forEach((o) => counts[o.status] = (counts[o.status] || 0) + 1);
    const filters = [['active', 'Active'], ['pending_payment', 'Pending Payment'], ['paid', 'Paid'], ['preparing', 'Preparing'], ['ready', 'Ready / Delivered'], ['cancelled', 'Cancelled'], ['all', 'All']];
    const shown = S.orders.filter((o) => S.orderFilter === 'all' ? true : S.orderFilter === 'active' ? !['ready', 'cancelled'].includes(o.status) : o.status === S.orderFilter);
    host.innerHTML = `<div class="tabhead"><div><div class="eyebrow">Orders</div><h2>Orders &amp; Kitchen Prep</h2><p>New preorders appear instantly. Check the receipt, tap Mark Paid, then cook from the prep list.</p></div></div>
      ${remindersHtml()}
      <div class="cats noind">${filters.map(([k, l]) => `<button class="${S.orderFilter === k ? 'on' : ''}" data-of="${k}">${l}${k !== 'active' && k !== 'all' && counts[k] ? ` (${counts[k]})` : ''}</button>`).join('')}</div>
      <div id="orderList">${shown.length ? shown.map(orderCard).join('') : `<div class="card" style="text-align:center"><div class="thumb" style="margin:0 auto 8px">${icon('receipt')}</div><p class="muted">No orders here yet. New preorders appear here instantly.</p></div>`}</div>
      <div class="section-title"><div><div class="eyebrow">Kitchen</div><h2>Auto Kitchen Prep List</h2></div><div class="row"><button class="btn sm ghost" id="goBlockDates">${icon('calendar')} Block Dates</button><button class="btn sm ghost" id="printPrep">${icon('print')} Print</button></div></div>
      <div id="prep">${prepHtml()}</div>
      <div class="section-title"><div><div class="eyebrow">Payments</div><h2>Payment Settings</h2></div></div>
      ${paymentSettingsHtml()}
      <div class="section-title"><div><div class="eyebrow">Alerts</div><h2>Notifications &amp; Reminders</h2></div></div>
      ${notifSettingsHtml()}`;
    $$('[data-of]', host).forEach((b) => b.onclick = () => { S.orderFilter = b.dataset.of; renderOrders(); });
    bindOrderButtons(host);
    bindPaymentSettings(host);
    bindNotifSettings(host);
    $('#goBlockDates').onclick = () => { setTab('boutique'); setTimeout(() => $('#bookingCalCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); };
    $('#printPrep').onclick = () => { document.body.classList.add('print-prep'); window.print(); setTimeout(() => document.body.classList.remove('print-prep'), 500); };
    $$('[data-prep]', host).forEach((cb) => cb.onchange = () => {
      const st = prepState(); if (cb.checked) st[cb.dataset.prep] = 1; else delete st[cb.dataset.prep];
      localStorage.setItem('lola-prep', JSON.stringify(st)); cb.closest('li').classList.toggle('done', cb.checked);
      const day = cb.closest('.prep-day'); const all = $$('[data-prep]', day); const n = all.filter((x) => x.checked).length;
      day.querySelector('.prog i').style.width = Math.round(100 * n / all.length) + '%'; day.querySelector('[data-progtxt]').textContent = n + '/' + all.length + ' done';
      if (n === all.length) toast('Prep done for ' + day.querySelector('h3').textContent.trim() + '!');
      cb.blur();
    });
  }

  function orderCard(o) {
    const ini = esc(((o.customer_name || '?').trim()[0] || '?').toUpperCase());
    return `<div class="card ordercard st-${o.status}" data-order="${o.id}">
      <div class="oc-head"><div class="row" style="flex-wrap:nowrap"><span class="av">${ini}</span><div><b style="font-family:ui-monospace,monospace">${esc(o.code)}</b><div class="small muted">Placed ${esc(L.fmtDateTime(o.created_at))}</div></div></div><div class="pill-list" style="justify-content:flex-end"><span class="badge ${o.status}">${STATUS[o.status]}</span>${o.is_test ? '<span class="badge sample">Test</span>' : ''}</div></div>
      <div class="oc-body">
      <div class="kv">
        <b>Customer</b><span>${esc(o.customer_name)} · <a href="tel:${esc(o.mobile)}">${esc(o.mobile)}</a></span>
        <b>When</b><span>${esc(L.fmtDate(o.delivery_date))} · ${esc(o.time_slot)}</span>
        <b>${o.fulfilment === 'delivery' ? '🛵 Delivery' : '🏠 Pickup'}</b><span>${o.fulfilment === 'delivery' ? `${esc(o.street)}, Brgy. ${esc(o.barangay)}${o.landmark ? ` · Landmark: ${esc(o.landmark)}` : ''}` : 'Customer picks up'}</span>
        ${o.notes ? `<b>Notes</b><span>${esc(o.notes)}</span>` : ''}
        <b>Payment</b><span>${o.gcash_ref ? `Ref: ${esc(o.gcash_ref)}` : '<span class="muted">No reference yet</span>'}${o.receipt_path ? ' · <button class="btn xs ghost" data-receipt="' + o.id + '">🖼️ View receipt</button>' : ' · <span class="muted">No receipt yet</span>'}</span>
      </div>
      <div style="margin-top:6px">${(o.items || []).map((it) => `<div class="line"><span>${it.qty}× ${esc(it.name)} <span class="muted small">(${esc(it.size)})</span></span><span>${peso(it.price * it.qty)}</span></div>`).join('')}
        <div class="line" style="border:0"><b>Total${Number(o.delivery_fee) ? ' (incl. delivery)' : ''}</b><span class="total" style="font-size:1.25rem">${peso(o.total)}</span></div></div>
      <div class="row" style="margin-top:6px">
        ${o.status === 'pending_payment' ? `<button class="btn primary big" data-st="paid" data-id="${o.id}">✅ Mark Paid</button>` : ''}
        ${o.status === 'paid' ? `<button class="btn primary" data-st="preparing" data-id="${o.id}">👩‍🍳 Start Preparing</button>` : ''}
        ${o.status === 'preparing' ? `<button class="btn primary" data-st="ready" data-id="${o.id}">📦 Ready / Delivered</button>` : ''}
        <button type="button" class="btn sm ghost" data-ics-order="${o.id}">📅 Add Reminder</button>
      </div>
      <details style="margin-top:6px"><summary class="small">More</summary><div class="row">
        <select data-setst="${o.id}" style="width:auto">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        ${!['cancelled', 'ready'].includes(o.status) ? `<button class="btn sm danger" data-st="cancelled" data-id="${o.id}">Cancel order</button>` : ''}
        <button class="btn sm danger" data-delorder="${o.id}">Delete</button></div></details>
      </div>
    </div>`;
  }

  function bindOrderButtons(host) {
    const setStatus = async (id, st) => { const { error } = await sb.from('lola_orders').update({ status: st }).eq('id', id); if (error) toast(error.message, true); else { if (st === 'paid') paidBurst(); toast('Order: ' + STATUS[st]); } await loadAll(); renderOrders(); };
    $$('[data-st]', host).forEach((b) => b.onclick = () => { if (b.dataset.st === 'cancelled' && !confirm('Cancel this order? Its stock will be returned.')) return; setStatus(b.dataset.id, b.dataset.st); });
    $$('[data-setst]', host).forEach((s) => s.onchange = () => setStatus(s.dataset.setst, s.value));
    $$('[data-delorder]', host).forEach((b) => b.onclick = async () => { if (!confirm('Delete this order permanently?')) return; const o = S.orders.find((x) => x.id === b.dataset.delorder); const { error } = await sb.from('lola_orders').delete().eq('id', b.dataset.delorder); if (error) toast(error.message, true); else { if (o?.receipt_path) await sb.storage.from('lola-receipts').remove([o.receipt_path]); toast('Order deleted'); } await loadAll(); renderOrders(); });
    $$('[data-ics-order]', host).forEach((b) => b.onclick = () => { const o = S.orders.find((x) => x.id === b.dataset.icsOrder); if (o) downloadIcs('lola-order-' + o.code + '.ics', buildOrderIcs(o)); });
    $$('[data-ics-day]', host).forEach((b) => b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const ds = b.dataset.icsDay; const dayOrders = S.orders.filter((o) => o.delivery_date === ds && ['pending_payment', 'paid', 'preparing'].includes(o.status)); downloadIcs('lola-prep-' + ds + '.ics', buildPrepDayIcs(ds, dayOrders)); });
    $$('[data-receipt]', host).forEach((b) => b.onclick = async () => {
      const o = S.orders.find((x) => x.id === b.dataset.receipt);
      const { data, error } = await sb.storage.from('lola-receipts').createSignedUrl(o.receipt_path, 600);
      if (error) { toast('Could not open receipt', true); return; }
      const p = sheet(`<div class="row between"><h2>Receipt · ${esc(o.code)}</h2><button class="btn ghost sm" id="rClose">Close</button></div>
        ${/\.pdf$/i.test(o.receipt_path) ? `<a class="btn" href="${esc(data.signedUrl)}" target="_blank" rel="noopener">Open PDF receipt</a>` : `<div class="lightbox"><img id="rImg" src="${esc(data.signedUrl)}" alt="Receipt" title="Tap to zoom"></div>`}
        <p>Reference: <b>${esc(o.gcash_ref || '—')}</b> · Amount: <b>${peso(o.total)}</b></p>
        ${o.status === 'pending_payment' ? `<button class="btn primary big" id="rPaid">✅ Mark Paid</button>` : ''}`);
      $('#rClose').onclick = closeSheet;
      if ($('#rImg')) $('#rImg').onclick = (e) => e.target.classList.toggle('zoom');
      if ($('#rPaid')) $('#rPaid').onclick = async () => { closeSheet(); paidBurst(); await sb.from('lola_orders').update({ status: 'paid' }).eq('id', o.id); await loadAll(); renderOrders(); toast('Order: Paid'); };
    });
  }

  function prepState() { try { return JSON.parse(localStorage.getItem('lola-prep') || '{}'); } catch { return {}; } }
  function prepHtml() {
    const active = S.orders.filter((o) => ['pending_payment', 'paid', 'preparing'].includes(o.status));
    if (!active.length) return '<div class="card" style="text-align:center"><div class="thumb" style="margin:0 auto 8px">' + icon('chef') + '</div><p class="muted">Nothing to cook yet. Active preorders are grouped here by delivery date.</p></div>';
    const days = {}; const st = prepState();
    active.forEach((o) => { const d = (days[o.delivery_date] ||= { totals: {}, orders: 0, pickup: 0, delivery: 0 }); d.orders++; d[o.fulfilment]++; (o.items || []).forEach((it) => { const k = it.name + '||' + it.size; d.totals[k] = (d.totals[k] || 0) + it.qty; }); });
    return Object.keys(days).sort().map((date) => {
      const d = days[date]; const entries = Object.entries(d.totals).sort();
      const key = (k) => date + '::' + k;
      const done = entries.filter(([k]) => st[key(k)]).length; const pct = Math.round(100 * done / entries.length);
      return `<details class="card prep-day" open data-prepday="${date}"><summary><div class="grow"><h3>📅 ${esc(L.fmtDate(date))}</h3><div class="small muted">${d.orders} order${d.orders === 1 ? '' : 's'} · ${d.pickup} pickup · ${d.delivery} delivery · <span data-progtxt>${done}/${entries.length} done</span></div><div class="prog"><i style="width:${pct}%"></i></div></div><button type="button" class="btn xs ghost" data-ics-day="${date}">📅 Calendar</button><span class="chev">${icon('chevron')}</span></summary>
        <ul>${entries.map(([k, q]) => { const [n, s] = k.split('||'); const ok = !!st[key(k)]; return `<li class="${ok ? 'done' : ''}"><input type="checkbox" data-prep="${esc(key(k))}" ${ok ? 'checked' : ''} aria-label="Mark prepared"><span><b>${q}×</b> ${esc(s)} ${esc(n)}</span></li>`; }).join('')}</ul></details>`;
    }).join('');
  }

  function paymentSettingsHtml() {
    const s = S.settings;
    return `<div class="card">
      <h3>${icon('qr')} GCash / QR Ph (direct, ₱0 fees)</h3>
      ${s.qr_path ? `<img class="qr" src="${esc(photoUrl(s.qr_path))}" alt="QR code">` : '<p class="muted">No QR code uploaded yet.</p>'}
      <label class="btn ghost">${icon('upload')} Upload GCash / QR Ph QR code<input type="file" id="qrInput" accept="image/*" class="hidden"></label>
      <label for="gcName">Account name</label><input type="text" id="gcName" value="${esc(s.gcash_name)}">
      <label for="gcNum">GCash mobile number</label><input type="tel" id="gcNum" value="${esc(s.gcash_number)}">
      <button class="btn primary big" id="savePay" style="margin-top:12px">Save payment details</button>
    </div>
    <div class="card">
      <h3>PayMongo (optional, switch on later)</h3>
      <label class="switch"><input type="checkbox" class="tgl" id="pmToggle" ${s.paymongo_enabled ? 'checked' : ''}> Accept online payments through PayMongo</label>
      <p class="small muted">₱0 monthly fee. Pay per successful payment only (GCash, QR Ph, Maya, GrabPay, cards). Needs a PayMongo account with DTI certificate and BIR Form 2303.</p>
      <label for="pmKey">PayMongo public key (pk_live_… or pk_test_…)</label><input type="text" id="pmKey" value="${esc(s.paymongo_public_key)}" placeholder="pk_...">
      <button class="btn" id="savePm" style="margin-top:10px">Save PayMongo settings</button>
      <details class="small"><summary>Setup notes</summary><p>The secret key (sk_…) must never be typed here. It is stored server-side as a Supabase secret when PayMongo is switched on, together with a small checkout function and webhook that marks orders Paid automatically. Until then, clients pay by direct GCash / QR Ph and staff tap Mark Paid.</p></details>
    </div>`;
  }
  function bindPaymentSettings(host) {
    $('#qrInput').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const path = await L.uploadPhoto(await L.fileToJpeg(f, 1200, 0.9), 'qr'); const { error } = await sb.from('lola_settings').update({ qr_path: path }).eq('id', 1); if (error) throw error; toast('QR code saved. It is live on checkout.'); await loadAll(); renderOrders(); }
      catch (err) { toast('Upload failed: ' + err.message, true); }
    };
    $('#savePay').onclick = async () => { const { error } = await sb.from('lola_settings').update({ gcash_name: $('#gcName').value.trim(), gcash_number: $('#gcNum').value.trim() }).eq('id', 1); if (error) toast(error.message, true); else toast('Payment details saved'); await loadAll(); };
    $('#savePm').onclick = async () => { const { error } = await sb.from('lola_settings').update({ paymongo_enabled: $('#pmToggle').checked, paymongo_public_key: $('#pmKey').value.trim() }).eq('id', 1); if (error) toast(error.message, true); else toast('PayMongo settings saved'); await loadAll(); };
  }

  // ================= TAB 3: Client Boutique (inside Hub) =================
  function storeUrl() { return new URL('index.html', location.href).href.split('?')[0]; }
  const SWATCHES = [['Lola Poster', '#C61F26', '#FFC21A', '#FFFBF2'], ['Lola Navy', '#1E2460', '#FFC21A', '#FFFBF2'], ['Emerald Fiesta', '#0E6B38', '#FFC21A', '#FFFBF2'], ['Warm Mango', '#F27D16', '#FFC21A', '#FFF9EE'], ['Terracotta', '#B84A27', '#D49A3A', '#FBF7F0'], ['Ube', '#6B3FA0', '#E8A33D', '#FAF6FB']];
  function renderBoutique() {
    const host = $('#tabHost'); const s = S.settings; const url = storeUrl();
    const msg = encodeURIComponent("Order from Lola Jing's here: " + url);
    const brand = { ...(s.brand || {}) };
    const def = { primary: '#C61F26', accent: '#FFC21A', background: '#FFFBF2' };
    host.innerHTML = `<div class="tabhead"><div><div class="eyebrow">Client Boutique</div><h2>Your online store</h2><p>Open or close preorders, share your link, and make the store look exactly how you like. No code needed.</p></div></div>
      <div class="storestate ${s.store_open ? '' : 'closed'}"><span class="ss-ic">${icon('store')}</span><div><b>Store is ${s.store_open ? 'OPEN' : 'CLOSED'}</b><span class="small" style="opacity:.85">${s.store_open ? 'Customers can preorder now' : 'Customers see your closed message'}</span></div><input type="checkbox" class="tgl" id="storeOpen" ${s.store_open ? 'checked' : ''} aria-label="Open for preorders"></div>
      <div class="card"><h3>${icon('link')} Shareable storefront link</h3>
        <div class="row" style="flex-wrap:nowrap"><input type="text" readonly value="${esc(url)}" id="storeLink"><button class="btn primary" id="copyLink" style="white-space:nowrap">${icon('copy')} Copy link</button></div>
        <div class="row" style="margin-top:10px">
          <a class="btn sm ghost" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}">Facebook</a>
          <a class="btn sm ghost" target="_blank" rel="noopener" href="viber://forward?text=${msg}">Viber</a>
          <button class="btn sm ghost" id="shareNative">${icon('share')} Messenger / Share…</button>
          <a class="btn sm ghost" target="_blank" rel="noopener" href="${esc(url)}">${icon('external')} Open store</a>
        </div>
      </div>
      <div class="card" id="bookingCalCard">
        <div class="row between"><h3 style="margin:0">${icon('calendar')} Booking Calendar &amp; Blocked Dates</h3><span class="chip">${esc(L.leadBadge(s.lead_time_hours))}</span></div>
        <p class="small muted" style="margin:6px 0 10px">Tap any upcoming date to block or unblock it. Dates with active preorders show an order count so you can block them once full.</p>
        <div id="staffCalHost"></div>
      </div>
      <div class="card"><h3>${icon('store')} Store details</h3>
        <label for="sname">Store name</label><input type="text" id="sname" value="${esc(s.store_name || '')}">
        <label for="stag">Tagline (under the headline)</label><input type="text" id="stag" value="${esc(s.tagline || '')}">
        <label for="scontact">Contact details (shown at the bottom of the store)</label><input type="text" id="scontact" value="${esc(s.contact_text || '')}" placeholder="e.g. Viber / call 09XX XXX XXXX">
      </div>
      <div class="card"><h3>${icon('palette')} Look &amp; feel</h3>
        <label>Logo</label>
        <div class="row"><img id="logoPrev" src="${esc(L.logoSrc(s))}" alt="Logo" style="height:46px;max-width:220px;object-fit:contain"><label class="btn sm ghost">${icon('upload')} Upload logo<input type="file" id="logoInput" accept="image/*" class="hidden"></label><button type="button" class="btn sm ghost" id="logoReset">Use official logo</button></div>
        <label for="bTitle">Hero headline</label><input type="text" id="bTitle" value="${esc(brand.hero_title || '')}" placeholder="Lutong bahay, made with love for every handaan">
        <label for="bText">Hero welcome text</label><textarea id="bText" placeholder="Crispy favourites, merienda and ready-to-cook packs, freshly prepared to order.">${esc(brand.hero_text || '')}</textarea>
        <label>Colour themes</label>
        <div class="swatches">${SWATCHES.map(([n, p, a, bg]) => `<button type="button" class="swatch" data-sw="${p},${a},${bg}"><i style="background:linear-gradient(135deg,${p} 50%,${a} 50%)"></i>${n}</button>`).join('')}</div>
        <div class="colorrow">
          <div><label for="bPrimary">Main</label><div class="cp"><input type="color" id="bPrimary" value="${brand.primary || def.primary}"></div></div>
          <div><label for="bAccent">Accent</label><div class="cp"><input type="color" id="bAccent" value="${brand.accent || def.accent}"></div></div>
          <div><label for="bBg">Background</label><div class="cp"><input type="color" id="bBg" value="${brand.background || def.background}"></div></div>
        </div>
        <p class="small muted">Colours preview live below. Tap Save to publish them to the Client Boutique.</p>
      </div>
      <div class="card"><h3>${icon('truck')} Ordering &amp; delivery rules</h3>
        <label for="leadDays">Preorder advance notice (days)</label>
        <div class="row" style="flex-wrap:nowrap"><input type="number" id="leadDays" min="0" max="30" step="1" value="${Math.round((s.lead_time_hours ?? 120) / 24)}" style="max-width:130px"><span class="small muted" id="leadHoursNote">Shown to clients: <b>Order ${esc(L.formatLeadTime(s.lead_time_hours ?? 120))} ahead</b></span></div>
        <label for="pickup">Pickup address</label><input type="text" id="pickup" value="${esc(s.pickup_address)}">
        <label for="dfee">Delivery fee (₱, 0 = to be arranged)</label><input type="number" id="dfee" min="0" value="${Number(s.delivery_fee) || 0}">
        <label for="dnote">Delivery / Lalamove-Grab note</label><textarea id="dnote">${esc(s.delivery_note)}</textarea>
        <label for="cmsg">Message when store is closed</label><input type="text" id="cmsg" value="${esc(s.closed_message)}">
      </div>
      <div class="card"><h3>${icon('list')} Menu categories</h3>
        <label for="catsEdit">One per line, in display order</label><textarea id="catsEdit">${esc((s.categories || L.CATEGORIES).join('\n'))}</textarea>
        <p class="small muted">Renaming a category here does not move dishes by itself; change a dish's category with its Edit button.</p>
      </div>
      <div class="savebar"><span class="small muted grow">Edits preview live below.</span><button class="btn primary" id="saveStore">${icon('check')} Save store settings</button></div>
      <div class="section-title"><div><div class="eyebrow">Live</div><h3>Live preview</h3></div><a class="btn sm ghost" target="_blank" rel="noopener" href="${esc(url)}">${icon('external')} Open</a></div>
      <div class="preview-wrap" style="margin-top:10px"><div class="pv-bar"><i></i><i></i><i></i><span style="margin-left:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(url)}</span></div><iframe class="preview-frame" src="index.html?preview=1" title="Client Boutique preview"></iframe></div>`;
    const collect = () => ({ ...brand, hero_title: $('#bTitle').value.trim(), hero_text: $('#bText').value.trim(), primary: $('#bPrimary').value, accent: $('#bAccent').value, background: $('#bBg').value });
    const pv = () => {
      if (!$('#bTitle') || !host.contains($('#bTitle'))) return;
      const b = collect(); L.applyBrand({ brand: b });
      $('#logoPrev').src = L.logoSrc({ brand: b });
      $$('.swatch', host).forEach((x) => x.classList.toggle('on', x.dataset.sw.toLowerCase() === [b.primary, b.accent, b.background].join(',').toLowerCase()));
      const w = $('.preview-frame')?.contentWindow;
      try { if (w && w.LolaBoutique) { const st = w.LolaBoutique.state; st.settings = { ...st.settings, brand: b, store_name: $('#sname').value.trim() || "Lola Jing's", tagline: $('#stag').value.trim() }; w.LolaBoutique.render(); } } catch (e) { /* preview not ready */ }
    };
    ['#sname', '#stag', '#bTitle', '#bText', '#bPrimary', '#bAccent', '#bBg'].forEach((id) => $(id).addEventListener('input', pv));
    $$('.swatch', host).forEach((b) => b.onclick = () => { const [p, a, bg] = b.dataset.sw.split(','); $('#bPrimary').value = p; $('#bAccent').value = a; $('#bBg').value = bg; pv(); });
    $('#logoInput').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const ext = (f.type.split('/')[1] || 'png').replace('svg+xml', 'svg').replace('jpeg', 'jpg');
        const path = 'brand/' + Date.now() + '.' + ext;
        const { error } = await sb.storage.from('lola-photos').upload(path, f, { contentType: f.type, upsert: false });
        if (error) throw error;
        brand.logo_url = path; pv(); toast('Logo uploaded. Tap Save to publish it.');
      } catch (err) { toast('Logo upload failed: ' + (err.message || err), true); }
    };
    $('#logoReset').onclick = () => { brand.logo_url = L.DEFAULT_LOGO; pv(); toast('Official Lola Jing\'s logo selected. Tap Save to publish.'); };
    pv();
    $('.preview-frame').addEventListener('load', () => setTimeout(pv, 800));
    $('#leadDays').addEventListener('input', () => {
      const d = Math.max(0, Math.round(Number($('#leadDays').value) || 0));
      $('#leadHoursNote').innerHTML = 'Shown to clients: <b>Order ' + esc(L.formatLeadTime(d * 24)) + ' ahead</b>';
    });
    function renderStaffCal() {
      const box = $('#staffCalHost'); if (!box) return;
      const today = L.manilaDateStr();
      const bmap = L.blockedMap(S.settings.blocked_dates);
      const orderCounts = {};
      S.orders.filter((o) => ['pending_payment', 'paid', 'preparing'].includes(o.status)).forEach((o) => { orderCounts[o.delivery_date] = (orderCounts[o.delivery_date] || 0) + 1; });
      const ym = S.calYM || L.parseYM(today);
      const curYM = L.parseYM(today);
      const grid = L.monthGrid(ym.year, ym.month);
      const canPrev = ym.year > curYM.year || (ym.year === curYM.year && ym.month > curYM.month);
      const cells = grid.cells.map((cell) => {
        if (!cell) return '<span aria-hidden="true"></span>';
        const { dateStr, day } = cell;
        const past = dateStr < today;
        const blocked = Object.prototype.hasOwnProperty.call(bmap, dateStr);
        const cnt = orderCounts[dateStr] || 0;
        const sel = S.calPick === dateStr;
        const cls = ['cal-cell', 'staff-day', past ? 'past' : blocked ? 'blocked' : 'avail', sel ? 'sel' : '', dateStr === today ? 'today' : ''].filter(Boolean).join(' ');
        const title = blocked ? ('Blocked' + (bmap[dateStr] ? ': ' + bmap[dateStr] : '')) : (cnt ? (cnt + ' active preorder' + (cnt === 1 ? '' : 's')) : 'Tap to block date');
        return '<button type="button" class="' + cls + '" data-scaldate="' + dateStr + '" title="' + esc(title) + '" ' + (past ? 'disabled' : '') + '><span class="cal-d">' + day + '</span>' + (cnt ? '<span class="ord-dot">' + cnt + '</span>' : '') + '</button>';
      }).join('');
      const picked = S.calPick;
      const pickedBlocked = picked && Object.prototype.hasOwnProperty.call(bmap, picked);
      const editor = picked ? ('<div class="block-editor" id="blockEditor"><div class="row between"><b>' + esc(L.fmtDate(picked)) + (pickedBlocked ? ' · Blocked' : ' · Available') + '</b><button type="button" class="btn xs ghost" id="closeBlockEd">Close</button></div>' +
        (orderCounts[picked] ? '<div class="small muted" style="margin-top:4px">📦 ' + orderCounts[picked] + ' active preorder' + (orderCounts[picked] === 1 ? '' : 's') + ' already booked on this date.</div>' : '') +
        '<label for="blockReason" style="margin-top:8px">Optional reason (shown to customers)</label>' +
        '<input type="text" id="blockReason" value="' + esc(pickedBlocked ? (bmap[picked] || '') : '') + '" placeholder="e.g. Fully booked, Family holiday">' +
        '<div class="pill-list" style="margin-top:8px">' + ['Fully booked', 'Family holiday', 'Kitchen closed'].map((r) => '<button type="button" class="btn xs ghost" data-qreason="' + esc(r) + '">' + esc(r) + '</button>').join('') + '</div>' +
        '<div class="row" style="margin-top:10px">' +
          (pickedBlocked
            ? '<button type="button" class="btn sm primary" id="unblockPicked">Unblock date</button><button type="button" class="btn sm ghost" id="confirmBlock">Update reason</button>'
            : '<button type="button" class="btn sm danger" id="confirmBlock">Block this date</button>') +
        '</div></div>') : '';
      const upcoming = Object.keys(bmap).filter((d) => d >= today).sort();
      const listHtml = '<div class="blocked-list" id="blockedList">' + (upcoming.length
        ? upcoming.map((d) => '<div class="blocked-item" data-bitem="' + d + '"><div><b>' + esc(L.fmtDate(d)) + '</b><small>' + esc(bmap[d] || 'Unavailable / Blocked') + '</small></div><button type="button" class="btn xs ghost" data-unblock="' + d + '">Unblock</button></div>').join('')
        : '<div class="small muted">No upcoming dates blocked.</div>') + '</div>';
      box.innerHTML = '<div class="cal"><div class="cal-head"><button type="button" class="cal-nav" data-scalnav="-1" aria-label="Previous month" ' + (canPrev ? '' : 'disabled') + '>‹</button><b>' + esc(grid.label) + '</b><button type="button" class="cal-nav" data-scalnav="1" aria-label="Next month">›</button></div>' +
        '<div class="cal-dow"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>' +
        '<div class="cal-grid">' + cells + '</div>' +
        '<div class="cal-legend"><span><i class="lg-av"></i>Available</span><span><i class="lg-bl"></i>Blocked</span><span><i class="lg-or"></i>Has preorders</span></div></div>' +
        editor +
        '<h4 style="margin:14px 0 4px;font-size:.95rem">Upcoming blocked dates (' + upcoming.length + ')</h4>' + listHtml;

      const saveBlocked = async (nextMap, msg) => {
        const { error } = await sb.from('lola_settings').update({ blocked_dates: nextMap }).eq('id', 1);
        if (error) { toast(error.message, true); return; }
        S.settings.blocked_dates = nextMap;
        toast(msg);
        renderStaffCal();
        try { const w = $('.preview-frame')?.contentWindow; if (w && w.LolaBoutique) { w.LolaBoutique.state.settings.blocked_dates = nextMap; w.LolaBoutique.render(); } } catch {}
      };
      $$('[data-scalnav]', box).forEach((b) => b.onclick = () => { S.calYM = L.addMonths(S.calYM || L.parseYM(today), Number(b.dataset.scalnav)); renderStaffCal(); });
      $$('[data-scaldate]', box).forEach((b) => b.onclick = () => { if (b.disabled) return; S.calPick = (S.calPick === b.dataset.scaldate) ? null : b.dataset.scaldate; renderStaffCal(); });
      $$('[data-qreason]', box).forEach((b) => b.onclick = () => { const inp = $('#blockReason'); if (inp) inp.value = b.dataset.qreason; });
      if ($('#closeBlockEd')) $('#closeBlockEd').onclick = () => { S.calPick = null; renderStaffCal(); };
      if ($('#confirmBlock')) $('#confirmBlock').onclick = () => {
        const next = { ...bmap, [picked]: ($('#blockReason')?.value || '').trim() };
        S.calPick = null;
        saveBlocked(next, 'Date blocked: ' + L.fmtDate(picked));
      };
      if ($('#unblockPicked')) $('#unblockPicked').onclick = () => {
        const next = { ...bmap }; delete next[picked];
        S.calPick = null;
        saveBlocked(next, 'Date unblocked: ' + L.fmtDate(picked));
      };
      $$('[data-unblock]', box).forEach((b) => b.onclick = () => {
        const ds = b.dataset.unblock;
        const next = { ...bmap }; delete next[ds];
        if (S.calPick === ds) S.calPick = null;
        saveBlocked(next, 'Date unblocked: ' + L.fmtDate(ds));
      });
    }
    renderStaffCal();

    $('#copyLink').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Storefront link copied'); } catch { $('#storeLink').select(); document.execCommand('copy'); toast('Storefront link copied'); } };
    $('#shareNative').onclick = async () => { if (navigator.share) { try { await navigator.share({ title: "Lola Jing's", text: "Order from Lola Jing's here:", url }); } catch {} } else { window.open('fb-messenger://share?link=' + encodeURIComponent(url), '_blank'); } };
    $('#storeOpen').onchange = async (e) => { await sb.from('lola_settings').update({ store_open: e.target.checked }).eq('id', 1); toast(e.target.checked ? 'Store opened' : 'Store closed'); await loadAll(); renderBoutique(); syncTop(); };
    $('#saveStore').onclick = async () => {
      const daysVal = Math.max(0, Math.round(Number($('#leadDays').value) || 0));
      const { error } = await sb.from('lola_settings').update({ lead_time_hours: daysVal * 24, pickup_address: $('#pickup').value.trim(), delivery_fee: Math.max(0, +$('#dfee').value || 0), delivery_note: $('#dnote').value.trim(), closed_message: $('#cmsg').value.trim(),
        store_name: $('#sname').value.trim() || "Lola Jing's", tagline: $('#stag').value.trim(), contact_text: $('#scontact').value.trim(), brand: collect(),
        categories: $('#catsEdit').value.split('\n').map((c) => c.trim()).filter(Boolean) }).eq('id', 1);
      if (error) toast(error.message, true); else toast('Store settings saved. Live on the Client Boutique.'); await loadAll(); L.applyBrand(S.settings); syncTop();
    };
  }

  // ================= TAB 4: Socials Monitor =================
  const PLATFORMS = ['Facebook', 'Instagram', 'TikTok', 'Viber', 'Messenger'];
  const PICON = { Facebook: 'f', Instagram: '◎', TikTok: '♪', Viber: '✆', Messenger: '⚡' };
  const platBadge = (p) => `<span class="plat ${esc(p)}"><i>${PICON[p] || '•'}</i>${esc(p)}</span>`;
  function renderSocials() {
    const host = $('#tabHost'); const links = S.settings.social_links || {};
    const linkFields = [['facebook', 'Facebook Page'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['messenger', 'Messenger'], ['viber', 'Viber']];
    S.qpPlat = S.qpPlat || 'Facebook';
    const cnt = (st) => S.posts.filter((p) => p.status === st).length;
    host.innerHTML = `<div class="tabhead"><div><div class="eyebrow">Socials</div><h2>Socials Monitor</h2><p>Plan posts and promos, and keep track of enquiries from Facebook, Instagram, TikTok, Viber and Messenger.</p></div></div>
      <div class="socstats"><div><b>${cnt('idea') + cnt('scheduled')}</b><span>Planned posts</span></div><div><b>${cnt('posted')}</b><span>Posted</span></div><div><b>${S.enquiries.filter((q) => q.status === 'new').length}</b><span>New enquiries</span></div></div>
      <div class="composer"><b>${icon('sparkle')} Quick post idea</b>
        <div class="platpick">${PLATFORMS.map((p) => `<button type="button" data-pp="${p}" class="${S.qpPlat === p ? 'on' : ''}">${p}</button>`).join('')}</div>
        <div class="row" style="flex-wrap:nowrap"><input type="text" id="qpCap" placeholder="e.g. Weekend promo: Crunchy Beef Taco 2 pcs ₱180"><button class="btn primary" id="qpAdd">Add</button></div>
      </div>
      <div class="card"><h3>${icon('link')} Quick links</h3>
        <div class="row">${linkFields.map(([k, l]) => links[k] ? `<a class="btn sm ghost" href="${esc(links[k])}" target="_blank" rel="noopener">${l} ↗</a>` : '').join('') || '<span class="muted small">Add links below.</span>'}</div>
        <details><summary class="small">Edit links</summary>${linkFields.map(([k, l]) => `<label>${l}</label><input type="url" data-link="${k}" value="${esc(links[k] || '')}" placeholder="https://">`).join('')}<button class="btn primary" id="saveLinks" style="margin-top:10px">Save links</button></details>
      </div>
      <div class="section-title"><h3>${icon('calendar')} Post &amp; Promo Tracker</h3><button class="btn sm primary" id="addPost">${icon('plus')} Add post</button></div>
      <div id="posts">${S.posts.length ? S.posts.map(postCard).join('') : '<div class="card"><p class="muted">No posts tracked yet.</p></div>'}</div>
      <div class="section-title"><h3>${icon('chat')} Customer Enquiries / Leads</h3><button class="btn sm primary" id="addEnq">${icon('plus')} Add enquiry</button></div>
      <div id="enqs">${S.enquiries.length ? S.enquiries.map(enqCard).join('') : '<div class="card"><p class="muted">No enquiries logged yet.</p></div>'}</div>`;
    $$('[data-pp]', host).forEach((b) => b.onclick = () => { S.qpPlat = b.dataset.pp; $$('[data-pp]', host).forEach((x) => x.classList.toggle('on', x === b)); });
    $('#qpAdd').onclick = async () => { const cap = $('#qpCap').value.trim(); if (!cap) { toast('Type a quick caption first.', true); return; } const { error } = await sb.from('lola_social_posts').insert({ platform: S.qpPlat, caption: cap, status: 'idea', dish: '', url: '', notes: '', post_date: null }); if (error) { toast(error.message, true); return; } toast('Post idea added'); await loadAll(); renderSocials(); };
    $('#saveLinks').onclick = async () => { const nl = { ...links }; $$('[data-link]').forEach((i) => nl[i.dataset.link] = i.value.trim()); await sb.from('lola_settings').update({ social_links: nl }).eq('id', 1); toast('Links saved'); await loadAll(); renderSocials(); };
    $('#addPost').onclick = () => editPost(null);
    $('#addEnq').onclick = () => editEnq(null);
    $$('[data-editpost]').forEach((b) => b.onclick = () => editPost(b.dataset.editpost));
    $$('[data-delpost]').forEach((b) => b.onclick = async () => { if (confirm('Delete this post entry?')) { await sb.from('lola_social_posts').delete().eq('id', b.dataset.delpost); await loadAll(); renderSocials(); } });
    $$('[data-editenq]').forEach((b) => b.onclick = () => editEnq(b.dataset.editenq));
    $$('[data-delenq]').forEach((b) => b.onclick = async () => { if (confirm('Delete this enquiry?')) { await sb.from('lola_enquiries').delete().eq('id', b.dataset.delenq); await loadAll(); renderSocials(); } });
  }
  const POST_ST = { idea: 'Idea', scheduled: 'Scheduled', posted: 'Posted' };
  const ENQ_ST = { new: 'New', replied: 'Replied', ordered: 'Ordered' };
  function postCard(p) {
    return `<div class="card"><div class="row between">${platBadge(p.platform)}<span class="badge ${p.status === 'posted' ? 'paid' : p.status === 'scheduled' ? 'preparing' : ''}">${POST_ST[p.status]}</span></div>
      <div class="small muted" style="margin-top:6px">${p.post_date ? esc(L.fmtDate(p.post_date)) : 'No date'} ${p.dish ? '· ' + esc(p.dish) : ''}</div>
      ${p.caption ? `<p style="margin:6px 0">${esc(p.caption)}</p>` : ''}${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Open post ↗</a>` : ''}${p.notes ? `<div class="small muted">📝 ${esc(p.notes)}</div>` : ''}
      <div class="actions"><button class="btn sm ghost" data-editpost="${p.id}">${icon('edit')} Edit</button><button class="btn sm danger" data-delpost="${p.id}">${icon('trash')} Delete</button></div></div>`;
  }
  function enqCard(q) {
    return `<div class="card"><div class="row between"><div class="row"><span class="av" style="width:36px;height:36px;border-radius:50%;background:var(--gold-l);display:inline-flex;align-items:center;justify-content:center;font-weight:800">${esc(((q.customer_name || 'C').trim()[0] || 'C').toUpperCase())}</span><b>${esc(q.customer_name || 'Customer')}</b></div><span class="badge ${q.status === 'ordered' ? 'paid' : q.status === 'new' ? 'pending_payment' : 'preparing'}">${ENQ_ST[q.status]}</span></div>
      <div class="small muted" style="margin-top:6px">${platBadge(q.platform)} ${q.dish ? ' · asked about ' + esc(q.dish) : ''}${q.target_date ? ' · for ' + esc(L.fmtDate(q.target_date)) : ''}</div>
      ${q.notes ? `<div class="small">📝 ${esc(q.notes)}</div>` : ''}
      <div class="actions"><button class="btn sm ghost" data-editenq="${q.id}">${icon('edit')} Edit</button><button class="btn sm danger" data-delenq="${q.id}">${icon('trash')} Delete</button></div></div>`;
  }
  function editPost(id) {
    const p0 = S.posts.find((x) => x.id === id) || { platform: 'Facebook', post_date: '', dish: '', caption: '', url: '', status: 'idea', notes: '' };
    sheet(`<div class="row between"><h2>${id ? 'Edit' : 'Add'} post</h2><button class="btn ghost sm" id="xClose">Close</button></div>
      <div class="grid2"><div><label>Platform</label><select id="xPlat">${PLATFORMS.map((p) => `<option ${p === p0.platform ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      <div><label>Date</label><input type="date" id="xDate" value="${esc(p0.post_date || '')}"></div></div>
      <label>Featured dish</label><input type="text" id="xDish" value="${esc(p0.dish)}">
      <label>Caption</label><textarea id="xCap">${esc(p0.caption)}</textarea>
      <label>Post link</label><input type="url" id="xUrl" value="${esc(p0.url)}">
      <label>Status</label><select id="xSt">${Object.entries(POST_ST).map(([k, l]) => `<option value="${k}" ${p0.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label>Notes</label><input type="text" id="xNotes" value="${esc(p0.notes)}">
      <button class="btn primary big" id="xSave" style="margin-top:12px">Save</button>`);
    $('#xClose').onclick = closeSheet;
    $('#xSave').onclick = async () => {
      const row = { platform: $('#xPlat').value, post_date: $('#xDate').value || null, dish: $('#xDish').value.trim(), caption: $('#xCap').value.trim(), url: $('#xUrl').value.trim(), status: $('#xSt').value, notes: $('#xNotes').value.trim() };
      const { error } = id ? await sb.from('lola_social_posts').update(row).eq('id', id) : await sb.from('lola_social_posts').insert(row);
      if (error) { toast(error.message, true); return; }
      closeSheet(); await loadAll(); renderSocials(); toast('Saved');
    };
  }
  function editEnq(id) {
    const q0 = S.enquiries.find((x) => x.id === id) || { platform: 'Facebook', customer_name: '', dish: '', target_date: '', status: 'new', notes: '' };
    sheet(`<div class="row between"><h2>${id ? 'Edit' : 'Add'} enquiry</h2><button class="btn ghost sm" id="yClose">Close</button></div>
      <div class="grid2"><div><label>Platform</label><select id="yPlat">${PLATFORMS.map((p) => `<option ${p === q0.platform ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      <div><label>Target date</label><input type="date" id="yDate" value="${esc(q0.target_date || '')}"></div></div>
      <label>Customer name</label><input type="text" id="yName" value="${esc(q0.customer_name)}">
      <label>Dish asked about</label><input type="text" id="yDish" value="${esc(q0.dish)}">
      <label>Status</label><select id="ySt">${Object.entries(ENQ_ST).map(([k, l]) => `<option value="${k}" ${q0.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label>Notes</label><input type="text" id="yNotes" value="${esc(q0.notes)}">
      <button class="btn primary big" id="ySave" style="margin-top:12px">Save</button>`);
    $('#yClose').onclick = closeSheet;
    $('#ySave').onclick = async () => {
      const row = { platform: $('#yPlat').value, target_date: $('#yDate').value || null, customer_name: $('#yName').value.trim(), dish: $('#yDish').value.trim(), status: $('#ySt').value, notes: $('#yNotes').value.trim() };
      const { error } = id ? await sb.from('lola_enquiries').update(row).eq('id', id) : await sb.from('lola_enquiries').insert(row);
      if (error) { toast(error.message, true); return; }
      closeSheet(); await loadAll(); renderSocials(); toast('Saved');
    };
  }

  window.LolaHub = { S, buildOrderIcs, buildPrepDayIcs, reload: async () => { await loadAll(); renderTab(); } };
  await boot();
})();
