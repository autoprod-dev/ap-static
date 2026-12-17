/* Lola Jing's All-in-One Hub: Smart Listing & Stock, Orders & Kitchen Prep, Client Boutique, Socials Monitor */
(async function () {
  const { sb, $, $$, esc, peso, photoUrl, toast, STATUS } = L;
  const CATEGORIES = new Proxy([], { get: (_, k) => { const arr = (S.settings && Array.isArray(S.settings.categories) && S.settings.categories.length) ? S.settings.categories : L.CATEGORIES; const v = arr[k]; return typeof v === 'function' ? v.bind(arr) : v; } });
  const S = { tab: 'listing', settings: null, dishes: [], usage: [], orders: [], posts: [], enquiries: [], drafts: [], draftPhotos: [], menuPhotos: [], stockDate: L.manilaDateStr(), user: null };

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

  async function showHub() {
    $('#hubView').classList.remove('hidden');
    await loadAll();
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
  function scheduleReload() { clearTimeout(reloadT); reloadT = setTimeout(async () => { await loadAll(); if (!editing()) renderTab(); }, 250); }
  function editing() {
    const a = document.activeElement;
    return (a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && $('#tabHost').contains(a)) || $('#sheetHost').children.length > 0;
  }
  function subscribe() {
    sb.channel('hub-live')
      .on('postgres_changes', { event: '*', schema: 'lola' }, scheduleReload)
      .subscribe((st) => { const d = $('#liveDot'); if (!d) return; d.textContent = st === 'SUBSCRIBED' ? '● Live' : '○ Connecting'; d.classList.toggle('off', st !== 'SUBSCRIBED'); });
  }

  $$('#tabs button').forEach((b) => b.onclick = () => setTab(b.dataset.tab));
  function setTab(t) {
    S.tab = t; history.replaceState(null, '', '#' + t);
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    renderTab(); window.scrollTo(0, 0);
  }
  function renderTab() {
    ({ listing: renderListing, orders: renderOrders, boutique: renderBoutique, socials: renderSocials })[S.tab]();
  }

  const closeSheet = () => { $('#sheetHost').innerHTML = ''; };
  function sheet(html) {
    $('#sheetHost').innerHTML = `<div class="sheet" id="hubSheet"><div class="panel">${html}</div></div>`;
    return $('#hubSheet .panel');
  }

  // ================= TAB 1: Smart Listing & Stock =================
  function renderListing() {
    const host = $('#tabHost');
    const samples = S.dishes.filter((d) => d.is_sample).length;
    host.innerHTML = `
      <h2>📸 Smart Listing</h2>
      <p class="muted">Add a dish from a photo, or upload a whole menu. We fill in the details for you, then you check and publish.</p>
      <div class="bigchoice">
        <button id="btnPhoto"><span class="ic">📷</span>Upload Dish Photo</button>
        <button id="btnMenu"><span class="ic">📋</span>Upload Full Menu</button>
      </div>
      <input type="file" id="photoInput" accept="image/*" multiple class="hidden">
      <input type="file" id="menuInput" accept="image/*,application/pdf" class="hidden">
      <details class="card" id="pasteBox"><summary>✍️ Or paste menu text</summary>
        <textarea id="menuText" placeholder="Pancit Malabon - 850 / 1500&#10;Lumpiang Shanghai Small 300 / Medium 500 / Large 900&#10;Leche Flan ₱350"></textarea>
        <button class="btn primary big" id="readText" style="margin-top:8px">Read menu text</button>
      </details>
      <div class="card small">
        <label class="switch"><input type="checkbox" id="aiToggle" ${S.settings.ai_enabled ? 'checked' : ''}> Use smart AI reading (small pay-as-you-go cost, pennies per photo)</label>
        <div class="muted">When off, the free built-in menu reader is used (₱0). Photos without AI still make a listing you can fill in.</div>
      </div>
      <div id="drafts"></div>

      <div class="section-title"><h2>📦 Stock Monitoring</h2></div>
      <div class="card row"><label for="stockDate" style="margin:0">Stock for date:</label><input type="date" id="stockDate" value="${S.stockDate}" style="width:auto" class="grow"></div>
      <div class="row" style="margin:8px 0">
        ${samples ? `<button class="btn danger" id="clearSamples">Clear Sample Items (${samples})</button>` : `<button class="btn gold" id="loadSamples">Load Sample Filipino Menu</button>`}
      </div>
      <div id="dishList"></div>`;
    $('#btnPhoto').onclick = () => $('#photoInput').click();
    $('#btnMenu').onclick = () => $('#menuInput').click();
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
    box.innerHTML = S.dishes.map((d) => {
      const left = L.remaining(d, S.usage, S.stockDate);
      const low = left !== null && left <= 2;
      return `<div class="card" data-dish="${d.id}">
        <div class="row" style="align-items:flex-start">
          ${d.photo_path ? `<img class="thumb" src="${esc(photoUrl(d.photo_path))}" alt="">` : `<div class="thumb">🍽️</div>`}
          <div class="grow"><h3 style="margin:0">${esc(d.name)} ${d.is_sample ? '<span class="badge sample">Sample</span>' : ''} ${!d.published ? '<span class="badge">Hidden</span>' : ''}</h3>
            <div class="small muted">${esc(d.category)}</div>
            <div class="small">${(d.sizes || []).map((s) => `${esc(s.label)} <b>${peso(s.price)}</b>`).join(' · ')}</div>
            <div class="pill-list" style="margin-top:4px">${d.sold_out ? '<span class="badge soldout">Sold Out</span>' : ''}${low && !d.sold_out ? `<span class="badge low">Low stock: ${left} left</span>` : ''}</div></div>
        </div>
        <div class="stockctl" style="margin-top:10px">
          <span class="small"><b>Daily limit:</b> ${d.daily_limit ?? 'No limit'}</span>
          <button class="btn sm" data-lim="-1" data-id="${d.id}">−</button><button class="btn sm" data-lim="1" data-id="${d.id}">+</button>
          <span class="grow"></span>
          <span class="small"><b>Left ${esc(L.fmtDate(S.stockDate))}:</b></span><span class="n">${left === null ? '∞' : left}</span>
        </div>
        <div class="row" style="margin-top:8px">
          <button class="btn sm" data-reset="${d.id}" ${d.daily_limit === null ? 'disabled' : ''}>Reset Daily Stock</button>
          <button class="btn sm" data-nolimit="${d.id}">${d.daily_limit === null ? 'Set daily limit' : 'No limit'}</button>
          <button class="btn sm toggle-sold ${d.sold_out ? 'on' : ''}" data-sold="${d.id}">${d.sold_out ? 'Sold Out ✓ (tap to reopen)' : 'One-Tap Sold Out'}</button>
        </div>
        <div class="row" style="margin-top:8px"><button class="btn sm ghost" data-edit="${d.id}">✏️ Edit</button><button class="btn sm ghost" data-hide="${d.id}">${d.published ? 'Hide from store' : 'Show in store'}</button><button class="btn sm danger" data-del="${d.id}">Delete</button></div>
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

  // ================= TAB 2: Orders & Kitchen Prep =================
  S.orderFilter = 'active';
  function renderOrders() {
    const host = $('#tabHost');
    const counts = {}; S.orders.forEach((o) => counts[o.status] = (counts[o.status] || 0) + 1);
    const filters = [['active', 'Active'], ['pending_payment', 'Pending Payment'], ['paid', 'Paid'], ['preparing', 'Preparing'], ['ready', 'Ready / Delivered'], ['cancelled', 'Cancelled'], ['all', 'All']];
    const shown = S.orders.filter((o) => S.orderFilter === 'all' ? true : S.orderFilter === 'active' ? !['ready', 'cancelled'].includes(o.status) : o.status === S.orderFilter);
    host.innerHTML = `<h2>🧾 Orders &amp; Kitchen Prep</h2>
      <div class="cats">${filters.map(([k, l]) => `<button class="${S.orderFilter === k ? 'on' : ''}" data-of="${k}">${l}${k !== 'active' && k !== 'all' && counts[k] ? ` (${counts[k]})` : ''}</button>`).join('')}</div>
      <div id="orderList">${shown.length ? shown.map(orderCard).join('') : '<div class="card"><p class="muted">No orders here yet. New preorders appear here instantly.</p></div>'}</div>
      <div class="section-title"><h2>👩‍🍳 Auto Kitchen Prep List</h2><button class="btn sm" id="printPrep">🖨️ Print</button></div>
      <div id="prep">${prepHtml()}</div>
      <div class="section-title"><h2>💳 Payment Settings</h2></div>
      ${paymentSettingsHtml()}`;
    $$('[data-of]', host).forEach((b) => b.onclick = () => { S.orderFilter = b.dataset.of; renderOrders(); });
    bindOrderButtons(host);
    bindPaymentSettings(host);
    $('#printPrep').onclick = () => window.print();
  }

  function orderCard(o) {
    return `<div class="card" data-order="${o.id}">
      <div class="row between"><div><b style="font-family:ui-monospace,monospace">${esc(o.code)}</b> ${o.is_test ? '<span class="badge sample">Test</span>' : ''}<div class="small muted">Placed ${esc(L.fmtDateTime(o.created_at))}</div></div><span class="badge ${o.status}">${STATUS[o.status]}</span></div>
      <div class="kv" style="margin-top:8px">
        <b>Customer</b><span>${esc(o.customer_name)} · <a href="tel:${esc(o.mobile)}">${esc(o.mobile)}</a></span>
        <b>When</b><span>${esc(L.fmtDate(o.delivery_date))} · ${esc(o.time_slot)}</span>
        <b>${o.fulfilment === 'delivery' ? 'Delivery' : 'Pickup'}</b><span>${o.fulfilment === 'delivery' ? `${esc(o.street)}, Brgy. ${esc(o.barangay)}${o.landmark ? ` · Landmark: ${esc(o.landmark)}` : ''}` : 'Customer picks up'}</span>
        ${o.notes ? `<b>Notes</b><span>${esc(o.notes)}</span>` : ''}
        <b>Payment</b><span>${o.gcash_ref ? `Ref: ${esc(o.gcash_ref)}` : '<span class="muted">No reference yet</span>'}${o.receipt_path ? ' · <button class="btn sm ghost" data-receipt="' + o.id + '">🖼️ View receipt</button>' : ' · <span class="muted">No receipt yet</span>'}</span>
      </div>
      <div style="margin-top:6px">${(o.items || []).map((it) => `<div class="line"><span>${it.qty}× ${esc(it.name)} <span class="muted small">(${esc(it.size)})</span></span><span>${peso(it.price * it.qty)}</span></div>`).join('')}
        <div class="line"><b>Total${Number(o.delivery_fee) ? ' (incl. delivery)' : ''}</b><b>${peso(o.total)}</b></div></div>
      <div class="row" style="margin-top:10px">
        ${o.status === 'pending_payment' ? `<button class="btn primary big" data-st="paid" data-id="${o.id}">✅ Mark Paid</button>` : ''}
        ${o.status === 'paid' ? `<button class="btn primary" data-st="preparing" data-id="${o.id}">👩‍🍳 Start Preparing</button>` : ''}
        ${o.status === 'preparing' ? `<button class="btn primary" data-st="ready" data-id="${o.id}">📦 Ready / Delivered</button>` : ''}
      </div>
      <details style="margin-top:6px"><summary class="small">More</summary><div class="row">
        <select data-setst="${o.id}" style="width:auto">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        ${!['cancelled', 'ready'].includes(o.status) ? `<button class="btn sm danger" data-st="cancelled" data-id="${o.id}">Cancel order</button>` : ''}
        <button class="btn sm danger" data-delorder="${o.id}">Delete</button></div></details>
    </div>`;
  }

  function bindOrderButtons(host) {
    const setStatus = async (id, st) => { const { error } = await sb.from('lola_orders').update({ status: st }).eq('id', id); if (error) toast(error.message, true); else toast('Order: ' + STATUS[st]); await loadAll(); renderOrders(); };
    $$('[data-st]', host).forEach((b) => b.onclick = () => { if (b.dataset.st === 'cancelled' && !confirm('Cancel this order? Its stock will be returned.')) return; setStatus(b.dataset.id, b.dataset.st); });
    $$('[data-setst]', host).forEach((s) => s.onchange = () => setStatus(s.dataset.setst, s.value));
    $$('[data-delorder]', host).forEach((b) => b.onclick = async () => { if (!confirm('Delete this order permanently?')) return; const o = S.orders.find((x) => x.id === b.dataset.delorder); const { error } = await sb.from('lola_orders').delete().eq('id', b.dataset.delorder); if (error) toast(error.message, true); else { if (o?.receipt_path) await sb.storage.from('lola-receipts').remove([o.receipt_path]); toast('Order deleted'); } await loadAll(); renderOrders(); });
    $$('[data-receipt]', host).forEach((b) => b.onclick = async () => {
      const o = S.orders.find((x) => x.id === b.dataset.receipt);
      const { data, error } = await sb.storage.from('lola-receipts').createSignedUrl(o.receipt_path, 600);
      if (error) { toast('Could not open receipt', true); return; }
      const p = sheet(`<div class="row between"><h2>Receipt · ${esc(o.code)}</h2><button class="btn ghost sm" id="rClose">Close</button></div>
        ${/\.pdf$/i.test(o.receipt_path) ? `<a class="btn" href="${esc(data.signedUrl)}" target="_blank" rel="noopener">Open PDF receipt</a>` : `<img src="${esc(data.signedUrl)}" alt="Receipt" style="width:100%;border-radius:14px">`}
        <p>Reference: <b>${esc(o.gcash_ref || '—')}</b> · Amount: <b>${peso(o.total)}</b></p>
        ${o.status === 'pending_payment' ? `<button class="btn primary big" id="rPaid">✅ Mark Paid</button>` : ''}`);
      $('#rClose').onclick = closeSheet;
      if ($('#rPaid')) $('#rPaid').onclick = async () => { closeSheet(); await sb.from('lola_orders').update({ status: 'paid' }).eq('id', o.id); await loadAll(); renderOrders(); toast('Order: Paid'); };
    });
  }

  function prepHtml() {
    const active = S.orders.filter((o) => ['pending_payment', 'paid', 'preparing'].includes(o.status));
    if (!active.length) return '<div class="card"><p class="muted">Nothing to cook yet. Active preorders are grouped here by delivery date.</p></div>';
    const days = {};
    active.forEach((o) => { const d = (days[o.delivery_date] ||= { totals: {}, orders: 0, pickup: 0, delivery: 0 }); d.orders++; d[o.fulfilment]++; (o.items || []).forEach((it) => { const k = `${it.name}||${it.size}`; d.totals[k] = (d.totals[k] || 0) + it.qty; }); });
    return Object.keys(days).sort().map((date) => {
      const d = days[date];
      return `<div class="card prep-day"><h3>📅 ${esc(L.fmtDate(date))}</h3><div class="small muted">${d.orders} order${d.orders === 1 ? '' : 's'} · ${d.pickup} pickup · ${d.delivery} delivery</div>
        <ul style="font-size:1.15rem;padding-left:22px">${Object.entries(d.totals).sort().map(([k, q]) => { const [n, s] = k.split('||'); return `<li><b>${q}×</b> ${esc(s)} ${esc(n)}</li>`; }).join('')}</ul></div>`;
    }).join('');
  }

  function paymentSettingsHtml() {
    const s = S.settings;
    return `<div class="card">
      <h3>GCash / QR Ph (direct, ₱0 fees)</h3>
      ${s.qr_path ? `<img class="qr" src="${esc(photoUrl(s.qr_path))}" alt="QR code">` : '<p class="muted">No QR code uploaded yet.</p>'}
      <label class="btn">📷 Upload GCash / QR Ph QR code<input type="file" id="qrInput" accept="image/*" class="hidden"></label>
      <label for="gcName">Account name</label><input type="text" id="gcName" value="${esc(s.gcash_name)}">
      <label for="gcNum">GCash mobile number</label><input type="tel" id="gcNum" value="${esc(s.gcash_number)}">
      <button class="btn primary big" id="savePay" style="margin-top:12px">Save payment details</button>
    </div>
    <div class="card">
      <h3>PayMongo (optional, switch on later)</h3>
      <label class="switch"><input type="checkbox" id="pmToggle" ${s.paymongo_enabled ? 'checked' : ''}> Accept online payments through PayMongo</label>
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
  function renderBoutique() {
    const host = $('#tabHost'); const s = S.settings; const url = storeUrl();
    const msg = encodeURIComponent(`Order from Lola Jing's here: ${url}`);
    host.innerHTML = `<h2>🛍️ Client Boutique</h2>
      <div class="card">
        <div class="row between"><b>Store is ${s.store_open ? 'OPEN 🟢' : 'CLOSED 🔴'}</b><label class="switch"><input type="checkbox" id="storeOpen" ${s.store_open ? 'checked' : ''}> Open for preorders</label></div>
        <label>Shareable storefront link</label><input type="text" readonly value="${esc(url)}" id="storeLink">
        <div class="row" style="margin-top:10px">
          <button class="btn primary" id="copyLink">🔗 Copy Storefront Link</button>
          <a class="btn" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}">Facebook</a>
          <a class="btn" target="_blank" rel="noopener" href="viber://forward?text=${msg}">Viber</a>
          <button class="btn" id="shareNative">Messenger / Share…</button>
          <a class="btn ghost" target="_blank" rel="noopener" href="${esc(url)}">Open store ↗</a>
        </div>
      </div>
      <div class="card">
        <h3>Store details &amp; branding</h3>
        <label for="sname">Store name</label><input type="text" id="sname" value="${esc(s.store_name || '')}">
        <label for="stag">Tagline (under the store name)</label><input type="text" id="stag" value="${esc(s.tagline || '')}">
        <label for="scontact">Contact details (shown at the bottom of the store)</label><input type="text" id="scontact" value="${esc(s.contact_text || '')}" placeholder="e.g. Viber / call 09XX XXX XXXX">
        <label for="lead">Minimum lead time (hours before the time slot)</label>
        <input type="number" id="lead" min="0" max="336" step="1" value="${s.lead_time_hours}">
        <label for="pickup">Pickup address</label><input type="text" id="pickup" value="${esc(s.pickup_address)}">
        <label for="dfee">Delivery fee (₱, 0 = to be arranged)</label><input type="number" id="dfee" min="0" value="${Number(s.delivery_fee) || 0}">
        <label for="dnote">Delivery / Lalamove-Grab note</label><textarea id="dnote">${esc(s.delivery_note)}</textarea>
        <label for="cmsg">Message when store is closed</label><input type="text" id="cmsg" value="${esc(s.closed_message)}">
        <label for="catsEdit">Menu categories (one per line, in display order)</label><textarea id="catsEdit">${esc((s.categories || L.CATEGORIES).join('\n'))}</textarea>
        <p class="small muted">Renaming a category here does not move dishes by itself; change a dish's category with its ✏️ Edit button.</p>
        <button class="btn primary big" id="saveStore" style="margin-top:12px">Save store settings</button>
      </div>
      <h3>Live preview</h3>
      <iframe class="preview-frame" src="index.html?preview=1" title="Client Boutique preview"></iframe>`;
    $('#copyLink').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Storefront link copied'); } catch { $('#storeLink').select(); document.execCommand('copy'); toast('Storefront link copied'); } };
    $('#shareNative').onclick = async () => { if (navigator.share) { try { await navigator.share({ title: "Lola Jing's", text: "Order from Lola Jing's here:", url }); } catch {} } else { window.open(`fb-messenger://share?link=${encodeURIComponent(url)}`, '_blank'); } };
    $('#storeOpen').onchange = async (e) => { await sb.from('lola_settings').update({ store_open: e.target.checked }).eq('id', 1); toast(e.target.checked ? 'Store opened' : 'Store closed'); await loadAll(); renderBoutique(); };
    $('#saveStore').onclick = async () => {
      const { error } = await sb.from('lola_settings').update({ lead_time_hours: +$('#lead').value, pickup_address: $('#pickup').value.trim(), delivery_fee: Math.max(0, +$('#dfee').value || 0), delivery_note: $('#dnote').value.trim(), closed_message: $('#cmsg').value.trim(),
        store_name: $('#sname').value.trim() || "Lola Jing's", tagline: $('#stag').value.trim(), contact_text: $('#scontact').value.trim(),
        categories: $('#catsEdit').value.split('\n').map((c) => c.trim()).filter(Boolean) }).eq('id', 1);
      if (error) toast(error.message, true); else toast('Store settings saved'); await loadAll();
    };
  }

  // ================= TAB 4: Socials Monitor =================
  const PLATFORMS = ['Facebook', 'Instagram', 'TikTok', 'Viber', 'Messenger'];
  function renderSocials() {
    const host = $('#tabHost'); const links = S.settings.social_links || {};
    const linkFields = [['facebook', 'Facebook Page'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['messenger', 'Messenger'], ['viber', 'Viber']];
    host.innerHTML = `<h2>📣 Socials Monitor</h2>
      <div class="card"><h3>Quick links</h3>
        <div class="row">${linkFields.map(([k, l]) => links[k] ? `<a class="btn sm" href="${esc(links[k])}" target="_blank" rel="noopener">${l} ↗</a>` : '').join('') || '<span class="muted small">Add links below.</span>'}</div>
        <details><summary class="small">Edit links</summary>${linkFields.map(([k, l]) => `<label>${l}</label><input type="url" data-link="${k}" value="${esc(links[k] || '')}" placeholder="https://">`).join('')}<button class="btn primary" id="saveLinks" style="margin-top:10px">Save links</button></details>
      </div>
      <div class="section-title"><h3>🗓️ Post &amp; Promo Tracker</h3><button class="btn sm primary" id="addPost">+ Add post</button></div>
      <div id="posts">${S.posts.length ? S.posts.map(postCard).join('') : '<div class="card"><p class="muted">No posts tracked yet.</p></div>'}</div>
      <div class="section-title"><h3>💬 Customer Enquiries / Leads</h3><button class="btn sm primary" id="addEnq">+ Add enquiry</button></div>
      <div id="enqs">${S.enquiries.length ? S.enquiries.map(enqCard).join('') : '<div class="card"><p class="muted">No enquiries logged yet.</p></div>'}</div>`;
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
    return `<div class="card"><div class="row between"><b>${esc(p.platform)}</b><span class="badge ${p.status === 'posted' ? 'paid' : p.status === 'scheduled' ? 'preparing' : ''}">${POST_ST[p.status]}</span></div>
      <div class="small muted">${p.post_date ? esc(L.fmtDate(p.post_date)) : 'No date'} ${p.dish ? '· ' + esc(p.dish) : ''}</div>
      ${p.caption ? `<p style="margin:6px 0">${esc(p.caption)}</p>` : ''}${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Open post ↗</a>` : ''}${p.notes ? `<div class="small muted">📝 ${esc(p.notes)}</div>` : ''}
      <div class="row" style="margin-top:8px"><button class="btn sm ghost" data-editpost="${p.id}">✏️ Edit</button><button class="btn sm danger" data-delpost="${p.id}">Delete</button></div></div>`;
  }
  function enqCard(q) {
    return `<div class="card"><div class="row between"><b>${esc(q.customer_name || 'Customer')}</b><span class="badge ${q.status === 'ordered' ? 'paid' : q.status === 'new' ? 'pending_payment' : 'preparing'}">${ENQ_ST[q.status]}</span></div>
      <div class="small muted">${esc(q.platform)}${q.dish ? ' · asked about ' + esc(q.dish) : ''}${q.target_date ? ' · for ' + esc(L.fmtDate(q.target_date)) : ''}</div>
      ${q.notes ? `<div class="small">📝 ${esc(q.notes)}</div>` : ''}
      <div class="row" style="margin-top:8px"><button class="btn sm ghost" data-editenq="${q.id}">✏️ Edit</button><button class="btn sm danger" data-delenq="${q.id}">Delete</button></div></div>`;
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

  window.LolaHub = { S, reload: async () => { await loadAll(); renderTab(); } };
  await boot();
})();
