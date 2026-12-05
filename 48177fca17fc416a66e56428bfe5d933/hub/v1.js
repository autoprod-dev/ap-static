/* Autoprod Hub v1.0.1 — "Calm" shell by Piper.
   Five areas instead of eighteen screens: Today · Orders · People · Plan · Insights (+ Settings behind the gear).
   Re-uses every existing module and data store (aphub:* keys, same formats), so v1.0 and v0.10 can read each
   other's data and rollback is safe. New screens: Today (all businesses), Orders pipeline (Bypau, one-tap stage
   moves), Nudges (drafts only), Pulse and Sales trends. Nothing here sends, posts or writes to Square. */
(function (root) {
  'use strict';
  const A = root.HubApp, HS = root.HubStore, C = root.HubCRM, W = root.HubWork, G = root.HubGrowth;
  if (!A || !HS || !C || !W) return;
  const VERSION = '1.0.1';
  const esc = A.esc;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const BYPAU = 'biz_bypau', WC = 'biz_wc', AP = 'biz_autoprod';
  const COLOUR = { biz_bypau: '#a21caf', biz_wc: '#0369a1', biz_autoprod: '#4f46e5' };
  const SHORT = { biz_bypau: 'Bypau', biz_wc: 'WC HQ', biz_autoprod: 'Autoprod' };
  const colourOf = (b) => COLOUR[b.id] || b.colour || '#4f46e5';
  const shortOf = (b) => SHORT[b.id] || b.name;
  const UIKEY = 'v1-ui';
  const GKEY = 'bypau-growth'; // shared with growth-ui: { stages: {saleId: stage}, approved: {} }
  const saved = HS.getJSON(UIKEY, {}) || {};
  const ui = { stage: 'new', ubeOnly: !!saved.ubeOnly, showAllToday: false, nudge: 'winback', trend: 'snapshot', pulse: '', addType: 'task', addBiz: '', addOpen: false };
  const saveUi = () => HS.setJSON(UIKEY, { bizId: A.state.bizId, ubeOnly: ui.ubeOnly });
  const bizById = (id) => A.BUSINESSES.find((b) => b.id === id);
  if (saved.bizId && bizById(saved.bizId)) A.state.bizId = saved.bizId;
  else if (bizById(BYPAU)) A.state.bizId = BYPAU;
  const bypau = () => bizById(BYPAU);
  const gState = () => Object.assign({ stages: {}, approved: {} }, HS.getJSON(GKEY, {}) || {});
  const signedIn = () => { try { const s = HS.getJSON('bypau-auth', null); return !!(s && s.access_token); } catch (e) { return false; } };
  const cloudMeta = () => HS.getJSON('bypau_cloud', {}) || {};
  const money0 = (n) => 'A$' + Math.round(Number(n) || 0).toLocaleString('en-AU');
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dayLabel = (ymd, today) => {
    if (!ymd) return 'No date';
    const d = G ? G.diffDays(ymd, today) : 0;
    if (d === 0) return 'Today';
    if (d === 1) return 'Tomorrow';
    if (d === -1) return 'Yesterday';
    return DOW[W.isoDow(ymd) - 1] + ' ' + C.fmtDate(ymd).slice(0, 5);
  };

  /* ---------- icons (original, 24px line icons) ---------- */
  const P = {
    today: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    orders: '<path d="M4 10h16l-1.4 9.2a2 2 0 0 1-2 1.8H7.4a2 2 0 0 1-2-1.8z"/><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10"/>',
    people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><path d="M15.5 5.6a3 3 0 0 1 0 5.8M18 14.8c1.6.6 2.7 2.2 3 4.7"/>',
    plan: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M8.5 14.5l2.2 2.2 4.6-4.6"/>',
    insights: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.6v.1"/>',
    gift: '<rect x="3.5" y="9" width="17" height="11.5" rx="2"/><path d="M2.5 9h19M12 9v11.5"/><path d="M12 9c-1.5-4-6-4-6-1.5S10 9 12 9zM12 9c1.5-4 6-4 6-1.5S14 9 12 9z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4z"/>',
    sync: '<path d="M20 12a8 8 0 0 1-14.3 4.9M4 12A8 8 0 0 1 18.3 7.1"/><path d="M18.5 3v4.3h-4.3M5.5 21v-4.3h4.3"/>',
  };
  const ic = (k, cls) => `<svg class="v1-ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[k] || ''}</svg>`;

  /* ---------- information architecture ---------- */
  const AREAS = [
    { id: 'today', label: 'Today', tabs: [['today', 'Today']] },
    { id: 'orders', label: 'Orders', tabs: [['orders', 'Pipeline'], ['sales', 'Sales'], ['products', 'Products']] },
    { id: 'people', label: 'People', tabs: [['leads', 'Leads'], ['followups', 'Follow-ups'], ['customers', 'Customers'], ['nudges', 'Nudges']] },
    { id: 'plan', label: 'Plan', tabs: [['mytasks', 'My tasks'], ['calendar', 'Calendar'], ['bookings', 'Bookings'], ['boards', 'Boards']] },
    { id: 'insights', label: 'Insights', tabs: [['pulse', 'Pulse'], ['trends', 'Sales trends'], ['social', 'Social'], ['reports', 'Reports']] },
  ];
  const SETTINGS = { id: 'settings', label: 'Settings', tabs: [['integrations', 'Integrations'], ['account', 'Settings'], ['website', 'Website']] };
  const ALL_AREAS = AREAS.concat([SETTINGS]);
  const TAB_AREA = {}; ALL_AREAS.forEach((a) => a.tabs.forEach(([t]) => { TAB_AREA[t] = a.id; }));
  TAB_AREA.marketing = 'people'; TAB_AREA.biz = 'today';
  const TAB_HIGHLIGHT = { marketing: 'nudges', biz: 'today' };
  const BYPAU_ONLY = new Set(['orders', 'nudges', 'trends']);
  const areaOf = (view) => TAB_AREA[view] || 'today';
  const areaById = (id) => ALL_AREAS.find((a) => a.id === id);
  // first tab remembered per area so a second tap on an area goes back to where you were
  const lastTab = { today: 'today', orders: 'orders', people: 'leads', plan: 'mytasks', insights: 'pulse', settings: 'integrations' };

  function scopeOf(view) {
    if (view === 'today') return 'all';
    if (BYPAU_ONLY.has(view)) return 'bypau';
    return 'biz';
  }

  function chrome(view, sub) {
    const area = areaById(areaOf(view));
    const on = TAB_HIGHLIGHT[view] || view;
    const scope = scopeOf(view);
    const b = A.biz();
    const who = scope === 'all' ? '' : scope === 'bypau' ? 'Bypau' : b.name;
    const tabs = area.tabs.length > 1 ? `<div class="v1-tabs" role="tablist" aria-label="${esc(area.label)}">${area.tabs.map(([t, l]) =>
      `<button type="button" role="tab" class="v1-tab ${t === on ? 'on' : ''}" aria-selected="${t === on}" data-nav="${t}">${esc(l)}</button>`).join('')}</div>` : '';
    return `<div class="v1-areahead"><div><h1 class="v1-h1">${esc(area.label)}</h1>${who ? `<p class="v1-scope"><span class="v1-dot" style="--c:${scope === 'bypau' ? COLOUR[BYPAU] : colourOf(b)}"></span>${esc(who)}${sub ? ' · ' + sub : ''}</p>` : ''}</div></div>${tabs}`;
  }

  /* Wrap the existing screens so they live inside an area, without their loud hero headers. */
  function wrap(id) {
    const orig = A.views[id];
    if (!orig || orig.__v1) return;
    const f = function () { return chrome(id) + `<div class="v1-body" data-v1-orig="${id}">${orig()}</div>`; };
    f.__v1 = true; A.views[id] = f;
  }
  ['sales', 'products', 'leads', 'followups', 'customers', 'marketing', 'mytasks', 'calendar', 'bookings', 'boards', 'social', 'reports', 'integrations', 'account', 'website'].forEach(wrap);

  /* ---------- Bypau order data (read-only Square mirror + local stage moves) ---------- */
  let memo = null;
  function bypauData() {
    const b = bypau();
    if (!b || !G) return null;
    const raw = HS.getRaw(GKEY) || '';
    if (memo && memo.sales === b.sales && memo.len === (b.sales || []).length && memo.raw === raw && Date.now() - memo.at < 1500) return memo.d;
    const d = computeBypau(b);
    memo = { sales: b.sales, len: (b.sales || []).length, raw, at: Date.now(), d };
    return d;
  }
  function computeBypau(b) {
    const st = gState();
    const today = G.sydneyToday();
    const n = G.normalise(b);
    const pipe = G.pipeline(n.orders, today, st.stages);
    const byId = {}; n.orders.forEach((o) => { byId[o.id] = o; });
    return { b, today, n, pipe, byId, st };
  }
  const STAGES = [['new', 'New'], ['baking', 'Baking'], ['ready', 'Ready'], ['collected', 'Collected']];
  const nextStage = (s) => { const i = STAGES.findIndex((x) => x[0] === s); return i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1] : null; };
  function setStage(id, stage) {
    const s = gState(); s.stages[id] = stage; HS.setJSON(GKEY, s);
  }

  function moneyIn(d) {
    if (!d) return null;
    const t = d.today, mon = G.mondayOf(t), len = G.diffDays(t, mon) + 1;
    const pMon = G.addDays(mon, -7), pTo = G.addDays(pMon, len - 1);
    let cur = 0, prev = 0, nCur = 0;
    d.n.orders.forEach((o) => {
      if (o.kind === 'cancelled' || o.kind === 'draft') return;
      if (o.created >= mon && o.created <= t) { cur += o.total || 0; nCur++; }
      else if (o.created >= pMon && o.created <= pTo) prev += o.total || 0;
    });
    return { cur, prev, nCur, from: mon };
  }

  /* ---------- the "Do next" list across every business ---------- */
  function collectActions() {
    const now = C.sydneyNow(), today = now.slice(0, 10), out = [];
    A.BUSINESSES.forEach((b) => {
      if (!b.crm || !b.work) return;
      const tl = C.taskLists(b.crm.tasks, now);
      const over = new Set(tl.overdue.map((t) => t.id));
      tl.overdue.forEach((t) => out.push({ b, kind: 'fu', id: t.id, title: t.title, meta: 'Follow-up · was due ' + C.fmtAt(t.due), rank: 1 }));
      tl.today.filter((t) => !over.has(t.id)).forEach((t) => out.push({ b, kind: 'fu', id: t.id, title: t.title, meta: 'Follow-up · due ' + C.fmtTime(C.dueOf(t).slice(11)), rank: 2 }));
      const mt = W.myTasks(b.work, b.work.me, now);
      mt.overdue.forEach((r) => out.push({ b, kind: 'task', id: r.item.id, board: r.board.id, title: r.item.name, meta: 'Task · ' + r.board.name + ' · overdue', rank: 1 }));
      mt.today.forEach((r) => out.push({ b, kind: 'task', id: r.item.id, board: r.board.id, title: r.item.name, meta: 'Task · ' + r.board.name + ' · today', rank: 2 }));
      W.bookingsOn(b.work, today).forEach((bk) => out.push({ b, kind: 'booking', id: bk.id, title: bk.name || 'Booking', meta: 'Booking · ' + bk.start.slice(11, 16), rank: 2 }));
      const openTask = new Set(b.crm.tasks.filter((t) => !t.done && t.leadId).map((t) => t.leadId));
      b.crm.leads.filter((l) => C.isOpen(b.crm, l) && !l.example && !openTask.has(l.id) && String(l.at || '').slice(0, 10) <= C.addDays(today, -2))
        .forEach((l) => out.push({ b, kind: 'lead', id: l.id, title: 'Chase ' + l.name, meta: 'Lead · ' + C.stageName(b.crm, l.stage) + (l.value ? ' · ' + money0(l.value) : '') + ' · no follow-up set', rank: 3 }));
    });
    const d = bypauData();
    if (d) {
      d.pipe.cards.filter((c) => c.pickup && c.stage !== 'collected' && G.diffDays(c.pickup, d.today) <= 1 && G.diffDays(c.pickup, d.today) >= -1).forEach((c) => {
        const nx = nextStage(c.stage);
        out.push({ b: d.b, kind: 'order', id: c.id, title: (c.pickup === d.today ? 'Pickup today · ' : c.pickup < d.today ? 'Pickup was ' + dayLabel(c.pickup, d.today).toLowerCase() + ' · ' : 'Pickup tomorrow · ') + c.firstName,
          meta: c.items.slice(0, 2).join(', ') + (c.items.length > 2 ? ' +' + (c.items.length - 2) : '') + ' · ' + STAGES.find((s) => s[0] === c.stage)[1], next: nx, rank: c.stage === 'ready' ? 2 : 1 });
      });
    }
    out.sort((x, y) => x.rank - y.rank);
    return out;
  }

  function alerts() {
    const out = [];
    const b = bypau();
    if (b && HS.live && !signedIn()) out.push({ kind: 'signin', title: 'Sign in to load Bypau orders', meta: 'One-time sign-in on Settings › Integrations. Orders and WC HQ figures stay hidden until then.', nav: 'integrations' });
    else if (b && HS.live) {
      const m = cloudMeta();
      const age = m.lastSyncAt ? (Date.now() - new Date(m.lastSyncAt).getTime()) / 36e5 : Infinity;
      if (age > 20) out.push({ kind: 'sync', title: m.lastSyncAt ? 'Bypau orders last pulled ' + (root.HubBypauCloud ? root.HubBypauCloud.sydneyStamp(m.lastSyncAt) : '') : 'Bypau orders not pulled into this phone yet', meta: 'Square is copied to the Bypau database each morning. Pull to see the latest here (read-only).', action: 'sync' });
    }
    return out;
  }

  /* ---------- Today ---------- */
  function greeting() {
    const h = Number(C.sydneyNow().slice(11, 13));
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }
  function actionRow(a, i) {
    const dot = `<span class="v1-dot" style="--c:${colourOf(a.b)}" title="${esc(a.b.name)}"></span>`;
    let btn;
    if (a.kind === 'fu' || a.kind === 'task') btn = `<button type="button" class="v1-tick" data-v1="done" data-i="${i}" aria-label="Mark “${esc(a.title)}” done">${ic('check')}</button>`;
    else if (a.kind === 'order' && a.next) btn = `<button type="button" class="v1-pill-btn" data-v1="advance" data-id="${esc(a.id)}" data-to="${a.next[0]}">${esc(a.next[1])} ${ic('arrow')}</button>`;
    else btn = `<button type="button" class="v1-go" data-v1="open" data-i="${i}" aria-label="Open">${ic('chev')}</button>`;
    return `<li class="v1-act" data-kind="${a.kind}" data-rank="${a.rank}">${btn}<div class="v1-act-txt"><strong>${esc(a.title)}</strong><span>${dot}${esc(shortOf(a.b))} · ${esc(a.meta)}</span></div></li>`;
  }
  let lastActions = [];
  function viewToday() {
    A.state.view = 'today';
    const today = C.sydneyToday();
    const acts = collectActions(); lastActions = acts;
    const al = alerts();
    const d = bypauData();
    const mi = moneyIn(d);
    const due7 = d ? d.pipe.cards.filter((c) => c.pickup && c.stage !== 'collected' && c.pickup >= d.today && G.diffDays(c.pickup, d.today) <= 13) : [];
    const ahead = d ? d.pipe.cards.filter((c) => c.pickup && c.stage !== 'collected' && c.pickup >= d.today) : [];
    const ube7 = due7.reduce((a, c) => ({ l: a.l + c.ube.leche, m: a.m + c.ube.maca }), { l: 0, m: 0 });
    let leads = 0; A.BUSINESSES.forEach((b) => { if (b.crm) leads += b.crm.leads.filter((l) => C.isOpen(b.crm, l) && !l.example).length; });
    const urgent = acts.filter((a) => a.rank <= 2).length;
    const brief = [
      due7.length ? plural(due7.length, 'pickup') + ' in the next 2 weeks' : '',
      ube7.l + ube7.m ? plural(ube7.l + ube7.m, 'ube cake') + ' to bake' : '',
      urgent ? plural(urgent, 'thing') + ' due today' : 'nothing overdue',
    ].filter(Boolean).join(' · ');
    const shown = ui.showAllToday ? acts : acts.slice(0, 5);
    const list = acts.length
      ? `<ul class="v1-acts">${shown.map((a) => actionRow(a, acts.indexOf(a))).join('')}</ul>${acts.length > 5 ? `<button type="button" class="v1-more" data-v1="all-today">${ui.showAllToday ? 'Show fewer' : 'Show all ' + acts.length}</button>` : ''}`
      : `<div class="v1-empty"><strong>All clear</strong><span>Nothing due across your businesses. Tap + to add something.</span></div>`;
    const alertHtml = al.map((x) => `<div class="v1-alert" data-alert="${x.kind}">${ic(x.kind === 'sync' ? 'sync' : 'alert')}<div><strong>${esc(x.title)}</strong><span>${esc(x.meta)}</span></div>${x.nav ? `<button type="button" class="v1-pill-btn" data-nav="${x.nav}">Open</button>` : `<button type="button" class="v1-pill-btn" data-v1="${x.action}">Pull now</button>`}</div>`).join('');
    // Christmas countdown (festive window only)
    let xmas = '';
    if (G && d) {
      const fw = G.festiveWindow(d.today), cut = G.cutoff(d.today);
      if (fw.active && cut.options.length) {
        const o = cut.options[0], left = G.diffDays(o.by, d.today);
        const pct = Math.max(4, Math.min(100, Math.round((1 - left / 40) * 100)));
        xmas = `<button type="button" class="v1-xmas" data-nav="orders" id="v1-xmas">
          <span class="v1-xmas-ic">${ic('gift')}</span>
          <span class="v1-xmas-txt"><strong>${left === 0 ? 'Last day' : plural(left, 'day')} to the ${esc(o.for)} pre-order cutoff</strong>
          <span>Order by ${esc(G.dmy(o.by))} for pickup ${esc(G.dmy(o.pickup))} · ube cakes due in the next 14 days: ${ube7.l} Leche Flan, ${ube7.m} Macapuno</span>
          <span class="v1-bar"><span style="width:${pct}%"></span></span></span>${ic('chev')}</button>`;
      }
    }
    const tile = (nav, label, value, hint, extra) => `<button type="button" class="v1-tile" data-nav="${nav}" ${extra || ''}><span class="v1-tile-l">${esc(label)}</span><span class="v1-tile-v">${value}</span><span class="v1-tile-h">${hint}</span></button>`;
    const dataReady = d && d.n.orders.length;
    const delta = mi && mi.prev ? Math.round((mi.cur - mi.prev) / mi.prev * 100) : null;
    const tiles = `<div class="v1-tiles">
      ${tile('trends', 'Money in this week', dataReady ? esc(money0(mi.cur)) : '—', dataReady ? (delta == null ? 'Bypau · ' + plural(mi.nCur, 'order') : `<span class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}%</span> vs same days last week`) : 'Bypau · sign in to load', 'id="v1-tile-money"')}
      ${tile('orders', 'Pickups ahead', dataReady ? String(ahead.length) : '—', dataReady ? (ahead.length ? 'next ' + esc(dayLabel(ahead[0].pickup, d.today)) : 'none booked') : 'Bypau · not loaded', 'id="v1-tile-orders"')}
      ${tile('leads', 'Open leads', String(leads), 'all businesses', 'id="v1-tile-leads"')}
    </div>`;
    // business cards
    const wcm = root.HubWcMetrics && root.HubWcMetrics.metrics ? root.HubWcMetrics.metrics() : null;
    const bizLine = (b) => {
      if (b.id === BYPAU) return dataReady ? `${money0(mi.cur)} this week · ${plural(ahead.length, 'pickup')} ahead` : 'Orders not loaded on this device';
      if (b.id === WC) return wcm ? `${wcm.signups7 == null ? '—' : wcm.signups7} sign-ups (7 days) · ${wcm.clientsNotRemoved == null ? '—' : wcm.clientsNotRemoved} clients · ${wcm.activeSubscriptions == null ? '—' : wcm.activeSubscriptions} paying` : (signedIn() ? 'Loading WC HQ figures…' : 'Sign in to load WC HQ figures');
      const open = b.work ? W.myTasks(b.work, b.work.me).overdue.length + W.myTasks(b.work, b.work.me).today.length + W.myTasks(b.work, b.work.me).upcoming.length : 0;
      const progs = root.HubStarter ? root.HubStarter.programs() : [];
      return `${plural(progs.length, 'program')} · ${plural(open, 'open task')}`;
    };
    const bizCards = `<div class="v1-bizlist">${A.BUSINESSES.map((b) => `<button type="button" class="v1-bizcard" data-v1="biz" data-id="${esc(b.id)}" style="--c:${colourOf(b)}"><span class="v1-biz-badge">${esc(shortOf(b).slice(0, 1))}</span><span class="v1-bizcard-t"><strong>${esc(b.name)}</strong><span>${esc(bizLine(b))}</span></span>${ic('chev')}</button>`).join('')}</div>`;
    return `<section class="v1-today">
      <div class="v1-hello"><p class="v1-date">${esc(DOW[W.isoDow(today) - 1])} ${esc(C.fmtDate(today))}</p><h1 class="v1-h1">${greeting()}</h1><p class="v1-brief" id="v1-brief">${esc(brief)}</p></div>
      ${alertHtml}
      <div class="v1-card"><div class="v1-card-h"><h2>Do next</h2><span class="v1-count">${acts.length}</span></div>${list}</div>
      ${xmas}
      ${tiles}
      <div class="v1-card v1-card-flat"><div class="v1-card-h"><h2>Your businesses</h2></div>${bizCards}</div>
      <p class="v1-foot">Autoprod Hub v${VERSION} · Sydney time · data stays on this device unless it comes from Bypau's read-only mirror</p>
    </section>`;
  }

  /* ---------- one business at a glance (from Today) ---------- */
  function viewBiz() {
    const b = A.biz();
    const SU = root.HubStarterUI || {};
    let body = '';
    if (b.id === WC && root.HubWcMetrics && root.HubWcMetrics.card) body += root.HubWcMetrics.card();
    if (b.id === BYPAU) {
      const d = bypauData(), mi = moneyIn(d);
      const due = d ? d.pipe.cards.filter((c) => c.pickup && c.stage !== 'collected' && c.pickup >= d.today).length : 0;
      body += `<div class="v1-tiles">
        <button type="button" class="v1-tile" data-nav="trends"><span class="v1-tile-l">This week</span><span class="v1-tile-v">${d && d.n.orders.length ? esc(money0(mi.cur)) : '—'}</span><span class="v1-tile-h">money in</span></button>
        <button type="button" class="v1-tile" data-nav="orders"><span class="v1-tile-l">Pickups ahead</span><span class="v1-tile-v">${d && d.n.orders.length ? due : '—'}</span><span class="v1-tile-h">open the pipeline</span></button>
        <button type="button" class="v1-tile" data-nav="nudges"><span class="v1-tile-l">Nudges</span><span class="v1-tile-v">${d && d.n.orders.length ? G.winback(d.n.orders, d.today).a.length : '—'}</span><span class="v1-tile-h">win-back drafts</span></button></div>`;
      const next = d ? d.pipe.cards.filter((c) => c.pickup && c.stage !== 'collected' && c.pickup >= d.today).slice(0, 3) : [];
      if (next.length) body += `<div class="v1-card"><div class="v1-card-h"><h2>Next pickups</h2></div><ul class="v1-acts">${next.map((c) => `<li class="v1-act"><button type="button" class="v1-go" data-nav="orders" aria-label="Open pipeline">${ic('chev')}</button><div class="v1-act-txt"><strong>${esc(dayLabel(c.pickup, d.today))} · ${esc(c.firstName)}${c.hasUbe ? ' <span class="v1-ube">ube</span>' : ''}</strong><span>${esc(c.items.slice(0, 2).join(', '))}</span></div></li>`).join('')}</ul></div>`;
    }
    if (b.id === AP && SU.programsPanel) body += `<details class="v1-details" open><summary>Programs</summary>${SU.programsPanel()}</details>`;
    if (SU.profileCard) body += `<details class="v1-details" ${b.id === AP ? '' : ''}><summary>Profile, links and socials</summary>${SU.profileCard(b)}${SU.orderCard ? SU.orderCard(b) : ''}${SU.websiteStatusCard ? SU.websiteStatusCard(b) : ''}</details>`;
    const back = `<button type="button" class="v1-back" data-nav="today">${ic('chev', 'flip')} Today</button>`;
    return `${back}<div class="v1-areahead"><div><h1 class="v1-h1">${esc(b.name)}</h1><p class="v1-scope"><span class="v1-dot" style="--c:${colourOf(b)}"></span>${esc(b.kind || 'Business')}</p></div></div><div class="v1-body">${body}</div>`;
  }

  /* ---------- Orders · pipeline (Bypau) ---------- */
  function notLoaded(what) {
    const si = signedIn();
    return `<div class="v1-empty big"><strong>${si ? 'Bypau orders not pulled yet' : 'Sign in to see Bypau ' + what}</strong>
      <span>${si ? 'Pull the read-only copy of Square orders onto this device.' : 'Orders come from Square through Bypau’s read-only mirror. Sign in once on Settings › Integrations.'}</span>
      ${si ? '<button type="button" class="v1-btn" data-v1="sync">Pull orders now</button>' : '<button type="button" class="v1-btn" data-nav="integrations">Go to sign-in</button>'}</div>`;
  }
  function viewOrders() {
    const d = bypauData();
    if (!d || !d.n.orders.length) return chrome('orders') + notLoaded('orders');
    const cards = d.pipe.cards.filter((c) => !ui.ubeOnly || c.hasUbe);
    const counts = {}; STAGES.forEach(([k]) => { counts[k] = cards.filter((c) => c.stage === k).length; });
    const list = cards.filter((c) => c.stage === ui.stage);
    const row = (c) => {
      const o = d.byId[c.id] || {};
      const nx = nextStage(c.stage);
      const late = c.pickup && c.pickup < d.today && c.stage !== 'collected';
      return `<li class="v1-order ${c.hasUbe ? 'ube' : ''} ${late ? 'late' : ''}" data-order="${esc(c.id)}">
        <div class="v1-order-day"><strong>${esc(dayLabel(c.pickup, d.today))}</strong><span>${c.pickup ? esc(G.dmy(c.pickup)) : 'pickup not set'}</span></div>
        <div class="v1-order-main"><strong>${esc(c.firstName)}${c.hasUbe ? ' <span class="v1-ube">ube</span>' : ''}</strong>
          <span>${esc(c.items.slice(0, 3).join(', '))}${c.items.length > 3 ? ' +' + (c.items.length - 3) + ' more' : ''}</span>
          <span class="v1-muted">${o.total ? esc(G.money(o.total)) + ' · ' : ''}Square: ${esc(c.status || '—')}${c.localStage ? ' · stage set here' : ''}</span></div>
        <div class="v1-order-act">${nx ? `<button type="button" class="v1-pill-btn" data-v1="advance" data-id="${esc(c.id)}" data-to="${nx[0]}">${esc(nx[1])} ${ic('arrow')}</button>` : '<span class="v1-done">Done</span>'}
          ${c.stage !== 'new' ? `<button type="button" class="v1-link" data-v1="advance" data-id="${esc(c.id)}" data-to="${STAGES[Math.max(0, STAGES.findIndex((s) => s[0] === c.stage) - 1)][0]}">Undo</button>` : ''}</div></li>`;
    };
    const stageBar = `<div class="v1-stages" role="tablist">${STAGES.map(([k, l]) => `<button type="button" role="tab" class="v1-stage ${ui.stage === k ? 'on' : ''}" aria-selected="${ui.stage === k}" data-v1="stage" data-stage="${k}"><span>${l}</span><b>${counts[k]}</b></button>`).join('')}</div>`;
    // bake sheet: next 7 days of ube cakes still to bake
    const days = []; for (let i = 0; i < 14; i++) { const day = G.addDays(d.today, i); const r = d.pipe.days.find((x) => x.day === day) || { day, leche: 0, maca: 0 }; days.push(r); }
    const max = Math.max(1, ...days.map((r) => r.leche + r.maca));
    const bake = `<details class="v1-details" id="v1-bake"><summary>Bake sheet · next 14 days <span class="v1-muted">${days.reduce((a, r) => a + r.leche, 0)} Leche Flan · ${days.reduce((a, r) => a + r.maca, 0)} Macapuno</span></summary>
      <div class="v1-bakegrid">${days.map((r) => `<div class="v1-bakeday"><span class="v1-bakebar" style="--h:${Math.round((r.leche + r.maca) / max * 100)}%"></span><b>${r.leche + r.maca || ''}</b><span>${esc(dayLabel(r.day, d.today).replace('Tomorrow', 'Tmrw').replace('Today', 'Today').split(' ')[0])}</span></div>`).join('')}</div>
      <p class="v1-muted">Ube cakes by pickup day, not yet collected. ${d.pipe.undated ? plural(d.pipe.undated, 'ube order') + ' have no pickup date. ' : ''}Pre-orders need 5+ days’ notice.</p></details>`;
    const m = cloudMeta();
    return chrome('orders', `${plural(cards.length, 'order')} in play`) + `
      <div class="v1-row"><label class="v1-switch"><input type="checkbox" data-v1="ube-only" ${ui.ubeOnly ? 'checked' : ''}> <span>Ube cakes only</span></label>
      <button type="button" class="v1-link" data-v1="sync">${ic('sync')} Pull latest</button></div>
      ${stageBar}
      ${list.length ? `<ul class="v1-orders">${list.map(row).join('')}</ul>` : `<div class="v1-empty"><strong>No ${esc(STAGES.find((s) => s[0] === ui.stage)[1].toLowerCase())} orders</strong><span>${ui.stage === 'new' ? 'New Square pre-orders land here after each pull.' : 'Move orders along with one tap.'}</span></div>`}
      ${bake}
      <p class="v1-foot">Stages are kept on this device only and are never written to Square. Last pulled ${esc(m.lastSyncAt && root.HubBypauCloud ? root.HubBypauCloud.sydneyStamp(m.lastSyncAt) : 'never')}.</p>`;
  }

  /* ---------- growth screens re-homed (drafts only) ---------- */
  const GUI = () => root.HubGrowthUI && root.HubGrowthUI.ui;
  function growthPanel(tab) {
    const g = GUI(); if (!g || !A.views.__growth) return '';
    g.tab = tab;
    return `<div class="v1-growth">${A.views.__growth()}</div>`;
  }
  function chips(name, list, cur) {
    return `<div class="v1-chips" role="tablist">${list.map(([k, l]) => `<button type="button" role="tab" class="v1-chip ${cur === k ? 'on' : ''}" aria-selected="${cur === k}" data-v1="${name}" data-k="${k}">${esc(l)}</button>`).join('')}</div>`;
  }
  function viewNudges() {
    const d = bypauData();
    const head = chrome('nudges', 'drafts only, nothing is sent');
    if (!d || !d.n.orders.length) return head + notLoaded('customers');
    return head + chips('nudge', [['winback', 'Win-back'], ['reminders', 'Occasions'], ['reviews', 'Thank-yous']], ui.nudge) + growthPanel(ui.nudge)
      + `<details class="v1-details"><summary>Campaign builder (segments, sequences)</summary><p class="v1-muted">For bigger campaigns across any business. Drafts only.</p><button type="button" class="v1-btn ghost" data-nav="marketing">Open campaign builder</button></details>`;
  }
  function viewTrends() {
    const d = bypauData();
    const head = chrome('trends');
    if (!d || !d.n.orders.length) return head + notLoaded('sales trends');
    return head + chips('trend', [['snapshot', 'This week'], ['stock', 'Bake plan'], ['posts', 'Post ideas']], ui.trend) + growthPanel(ui.trend);
  }

  /* ---------- Insights · Pulse ---------- */
  function viewPulse() {
    const b = A.biz();
    let html = chrome('pulse');
    if (b.id === WC && root.HubWcMetrics && root.HubWcMetrics.card) html += `<div class="v1-body">${root.HubWcMetrics.card()}</div>`;
    const soc = b.socialData && (b.socialData.daily.length || b.socialData.posts.length);
    let socHtml;
    if (soc && root.HubSocial) {
      const st = root.HubSocial.platformStats(b.socialData, null);
      const rows = Object.keys(st).map((p) => `<li><strong>${esc(p)}</strong><span>${st[p].rate != null ? (st[p].rate * 100).toFixed(1) + '% engagement' : '—'}</span></li>`).join('');
      socHtml = `<ul class="v1-kv">${rows}</ul><button type="button" class="v1-link" data-nav="social">Open Social ${ic('chev')}</button>`;
    } else {
      socHtml = `<p class="v1-muted" id="v1-social-honest">Not connected. ${b.id === WC ? 'WC HQ’s daily social stats (X, Instagram, YouTube, Facebook, Reddit) live in WeightClass HQ’s own database, and the read-only feed only carries clients and sign-ups so far.' : 'No social stats for ' + esc(b.name) + ' yet.'} You can import an export file under Social.</p><button type="button" class="v1-link" data-nav="social">Import social stats ${ic('chev')}</button>`;
    }
    const site = b.id === WC
      ? `<p class="v1-muted" id="v1-site-honest">Site visits: not connected. Visits are counted inside WeightClass HQ’s admin; the read-only feed does not include them yet. Sign-ups above are live.</p><a class="v1-link" href="https://www.weightclassonline.com.au" target="_blank" rel="noopener noreferrer">Open weightclassonline.com.au ↗</a>`
      : b.id === BYPAU ? `<p class="v1-muted">Bypau sells through the Square online store. Order numbers are under Orders and Sales trends.</p><a class="v1-link" href="https://bypau.square.site" target="_blank" rel="noopener noreferrer">Open the Square store ↗</a>`
        : `<p class="v1-muted">No website linked for ${esc(b.name)}.</p>`;
    html += `<div class="v1-card"><div class="v1-card-h"><h2>Social</h2></div>${socHtml}</div>
      <div class="v1-card"><div class="v1-card-h"><h2>Website</h2></div>${site}</div>`;
    if (b.id === AP && root.HubStarterUI && root.HubStarterUI.programsPanel) html += `<details class="v1-details"><summary>Programs</summary>${root.HubStarterUI.programsPanel()}</details>`;
    return html;
  }

  /* ---------- register views + redirects for removed / merged screens ---------- */
  if (A.views.growth && !A.views.__growth) A.views.__growth = A.views.growth;
  A.views.today = viewToday;
  A.views.biz = viewBiz;
  A.views.orders = viewOrders;
  A.views.nudges = viewNudges;
  A.views.trends = viewTrends;
  A.views.pulse = viewPulse;
  const redirect = (to) => () => { A.state.view = to; return A.views[to](); };
  A.views.dashboard = redirect('today');
  A.views.chat = redirect('today');   // removed: sample-only team chat
  A.views.ai = redirect('today');     // removed: placeholder
  A.views.payments = redirect('integrations'); // Stripe stays disconnected
  A.views.growth = () => {
    const g = GUI(); const t = g ? g.tab : 'snapshot';
    if (t === 'pipeline') return redirect('orders')();
    if (['winback', 'reminders', 'reviews'].includes(t)) { ui.nudge = t; return redirect('nudges')(); }
    ui.trend = ['stock', 'posts'].includes(t) ? t : 'snapshot'; return redirect('trends')();
  };
  if (!A.state.view || A.state.view === 'dashboard') A.state.view = 'today';

  /* ---------- navigation chrome ---------- */
  function navHtml(kind) {
    return AREAS.map((a) => `<button type="button" class="v1-nav" data-area="${a.id}" data-nav="${a.id === 'today' ? 'today' : (lastTab[a.id] || a.tabs[0][0])}">${ic(a.id)}<span>${esc(a.label)}</span></button>`).join('')
      + (kind === 'rail' ? `<div class="v1-rail-sp"></div><button type="button" class="v1-nav" data-area="settings" data-nav="${lastTab.settings}">${ic('gear')}<span>Settings</span></button><p class="v1-rail-meta">v${VERSION}</p>` : '');
  }
  function paintNav() {
    const view = A.state.view; const area = areaOf(view);
    if (view !== 'biz' && TAB_AREA[view] === area && areaById(area).tabs.some((t) => t[0] === view)) lastTab[area] = view;
    const rail = $('#v1-rail'), bar = $('#v1-tabbar');
    if (rail && !rail.childElementCount) rail.innerHTML = navHtml('rail');
    if (bar && !bar.childElementCount) bar.innerHTML = navHtml('bar');
    $$('.v1-nav').forEach((n) => {
      const a = n.dataset.area, on = a === area;
      n.classList.toggle('on', on);
      if (on) n.setAttribute('aria-current', 'page'); else n.removeAttribute('aria-current');
      n.dataset.nav = a === 'today' ? 'today' : (lastTab[a] || areaById(a).tabs[0][0]);
    });
    const scope = view === 'biz' ? 'biz' : scopeOf(view);
    document.documentElement.setAttribute('data-scope', scope);
    const fixed = $('#v1-biz-fixed');
    if (fixed) { fixed.hidden = scope === 'biz'; fixed.textContent = scope === 'all' ? 'All businesses' : 'Bypau'; }
    const sel = $('#biz-select'); if (sel) sel.hidden = scope !== 'biz';
    const b = A.biz(), dot = $('.v1-biz-dot');
    if (dot) dot.style.setProperty('--c', scope === 'all' ? 'conic-gradient(' + A.BUSINESSES.map((x, i, arr) => colourOf(x) + ' ' + Math.round(i / arr.length * 360) + 'deg ' + Math.round((i + 1) / arr.length * 360) + 'deg').join(',') + ')' : scope === 'bypau' ? COLOUR[BYPAU] : colourOf(b));
    document.title = (areaById(area) ? areaById(area).label + ' · ' : '') + 'Autoprod Hub';
  }
  function afterRender() {
    paintNav();
    saveUi();
    const main = $('#main'); if (main) main.setAttribute('data-area', areaOf(A.state.view));
  }
  new MutationObserver(afterRender).observe($('#main'), { childList: true });

  /* ---------- quick add (any business, from anywhere) ---------- */
  function sheetHtml() {
    const bizId = ui.addBiz || (A.state.view === 'today' ? BYPAU : A.state.bizId);
    const types = [['task', 'Task'], ['fu', 'Follow-up'], ['lead', 'Lead'], ['booking', 'Booking']];
    const ph = { task: 'What needs doing?', fu: 'Who to follow up, and why?', lead: 'Lead name', booking: '' }[ui.addType];
    return `<div class="v1-sheet-bg" data-v1="add-close"></div>
      <div class="v1-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="v1-add-title">
        <div class="v1-sheet-grab" aria-hidden="true"></div>
        <div class="v1-sheet-head"><h2 id="v1-add-title">Quick add</h2><button type="button" class="v1-icon plain" data-v1="add-close" aria-label="Close">✕</button></div>
        <div class="v1-seg" role="radiogroup" aria-label="Type">${types.map(([k, l]) => `<button type="button" role="radio" aria-checked="${ui.addType === k}" class="${ui.addType === k ? 'on' : ''}" data-v1="add-type" data-k="${k}">${l}</button>`).join('')}</div>
        <div class="v1-seg biz" role="radiogroup" aria-label="Business">${A.BUSINESSES.map((b) => `<button type="button" role="radio" aria-checked="${bizId === b.id}" class="${bizId === b.id ? 'on' : ''}" data-v1="add-biz" data-k="${esc(b.id)}" style="--c:${colourOf(b)}"><span class="v1-dot" style="--c:${colourOf(b)}"></span>${esc(shortOf(b))}</button>`).join('')}</div>
        ${ui.addType === 'booking'
          ? `<p class="v1-muted">Bookings need a time and type, so this opens the booking form for ${esc(shortOf(bizById(bizId)))}.</p><button type="button" class="v1-btn wide" data-v1="add-booking">Open booking form</button>`
          : `<form class="v1-add-form" data-v1-form="add"><input type="text" name="title" id="v1-add-input" autocomplete="off" placeholder="${esc(ph)}" aria-label="${esc(ph)}" required>
             ${ui.addType === 'lead' ? '<input type="text" name="value" inputmode="decimal" placeholder="Value A$ (optional)" aria-label="Value in dollars (optional)">' : ''}
             <button type="submit" class="v1-btn wide">Add ${esc(types.find((t) => t[0] === ui.addType)[1].toLowerCase())}</button>
             <p class="v1-muted">${ui.addType === 'task' ? 'Due today, assigned to you.' : ui.addType === 'fu' ? 'Due 5pm today (or 9am tomorrow if it’s later).' : 'Starts in New. Set a follow-up from People › Leads.'}</p></form>`}
      </div>`;
  }
  function openAdd() {
    let sh = $('#v1-add');
    if (!sh) { sh = document.createElement('div'); sh.id = 'v1-add'; sh.className = 'v1-sheet'; document.body.appendChild(sh); }
    ui.addOpen = true; sh.innerHTML = sheetHtml(); sh.hidden = false;
    requestAnimationFrame(() => sh.classList.add('open'));
    const fab = $('#v1-fab'); if (fab) fab.setAttribute('aria-expanded', 'true');
    const i = $('#v1-add-input'); if (i) i.focus();
  }
  function closeAdd() {
    const sh = $('#v1-add'); if (!sh) return; ui.addOpen = false; sh.classList.remove('open'); sh.hidden = true; ui.addBiz = '';
    const fab = $('#v1-fab'); if (fab) { fab.setAttribute('aria-expanded', 'false'); fab.focus(); }
  }
  function withBiz(id, fn) {
    const prev = A.state.bizId; A.state.bizId = id;
    try { return fn(); } finally { A.state.bizId = prev; }
  }
  function submitAdd(form) {
    const bizId = ui.addBiz || (A.state.view === 'today' ? BYPAU : A.state.bizId);
    const title = String(new FormData(form).get('title') || '').trim(); if (!title) return;
    const UX = root.HubUX;
    let r = null;
    if (ui.addType === 'task') r = withBiz(bizId, () => UX && UX.addTask(title));
    else if (ui.addType === 'fu') r = withBiz(bizId, () => UX && UX.addFollowUp(title));
    else if (ui.addType === 'lead') {
      const b = bizById(bizId); const v = parseFloat(String(new FormData(form).get('value') || '').replace(/[^\d.]/g, ''));
      r = C.addLead(b.crm, { name: title, value: isFinite(v) ? v : 0, owner: (b.work && b.work.me) || '' }); A.persistCrm(b); A.toast('Lead added to ' + shortOf(b) + ': ' + r.name);
    }
    if (r) { closeAdd(); A.render(); }
  }

  /* ---------- events ---------- */
  document.addEventListener('click', async (e) => {
    if (e.target.closest('#v1-fab')) { e.preventDefault(); ui.addOpen ? closeAdd() : openAdd(); return; }
    const t = e.target.closest('[data-v1]'); if (!t) return;
    const act = t.dataset.v1;
    if (act === 'add-close') { closeAdd(); return; }
    if (act === 'add-type') { ui.addType = t.dataset.k; openAdd(); return; }
    if (act === 'add-biz') { ui.addBiz = t.dataset.k; openAdd(); return; }
    if (act === 'add-booking') {
      const id = ui.addBiz || A.state.bizId; closeAdd();
      if (id !== A.state.bizId) { const s = $('#biz-select'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); }
      const q = document.querySelector('[data-ux="quick-booking"]') || null;
      if (root.HubUX) { A.state.view = 'bookings'; A.render(); const btn = document.querySelector('[data-wk="bk-new"]'); if (btn && !document.querySelector('#bk-form')) btn.click(); }
      return void q;
    }
    if (act === 'all-today') { ui.showAllToday = !ui.showAllToday; A.render(); return; }
    if (act === 'stage') { ui.stage = t.dataset.stage; A.render(); return; }
    if (act === 'nudge') { ui.nudge = t.dataset.k; A.render(); return; }
    if (act === 'trend') { ui.trend = t.dataset.k; A.render(); return; }
    if (act === 'advance') {
      setStage(t.dataset.id, t.dataset.to);
      A.toast(t.dataset.to === 'collected' ? 'Collected — nice work' : 'Moved to ' + STAGES.find((s) => s[0] === t.dataset.to)[1]);
      if (t.dataset.to === 'collected' && root.HubUX) root.HubUX.celebrate('task');
      A.render(); return;
    }
    if (act === 'done') {
      const a = lastActions[Number(t.dataset.i)]; if (!a) return;
      const row = t.closest('.v1-act'); if (row) row.classList.add('completing');
      setTimeout(() => {
        if (a.kind === 'fu') { C.toggleTask(a.b.crm, a.id); A.persistCrm(a.b); A.toast('Done: ' + a.title); if (root.HubUX) root.HubUX.celebrate('followup'); }
        else if (a.kind === 'task' && root.HubUX) { withBiz(a.b.id, () => root.HubUX.completeItem(a.board, a.id)); root.HubUX.celebrate('task'); }
        A.render();
      }, 220);
      return;
    }
    if (act === 'open') {
      const a = lastActions[Number(t.dataset.i)]; if (!a) return;
      if (a.b.id !== A.state.bizId) { A.state.bizId = a.b.id; (A.onBizChange || []).forEach((fn) => fn()); }
      A.state.view = a.kind === 'lead' ? 'leads' : a.kind === 'booking' ? 'bookings' : a.kind === 'order' ? 'orders' : 'mytasks';
      A.render(); return;
    }
    if (act === 'biz') {
      const id = t.dataset.id;
      if (id !== A.state.bizId) { A.state.bizId = id; (A.onBizChange || []).forEach((fn) => fn()); }
      A.state.view = 'biz'; A.render(); window.scrollTo(0, 0); return;
    }
    if (act === 'sync') {
      if (!root.HubBypauCloud) return;
      t.disabled = true; t.textContent = 'Pulling…';
      const r = await root.HubBypauCloud.syncNow();
      A.toast(r && r.ok ? 'Bypau orders pulled (read-only)' : 'Could not pull Bypau orders' + (r && r.error ? ': ' + r.error : ''));
      A.render();
    }
  });
  document.addEventListener('click', (e) => {
    const h = e.target.closest('.v1-growth .gr-person > h4'); if (!h) return;
    const p = h.parentElement; p.classList.toggle('open'); h.setAttribute('aria-expanded', p.classList.contains('open'));
  });
  document.addEventListener('change', (e) => {
    const t = e.target.closest('[data-v1="ube-only"]'); if (!t) return;
    ui.ubeOnly = !!t.checked; saveUi(); A.render();
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-v1-form="add"]'); if (!f) return;
    e.preventDefault(); submitAdd(f);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.addOpen) { e.preventDefault(); closeAdd(); }
  });
  // switching business from the header keeps you on the same screen; Bypau-only screens are unaffected
  const sel = $('#biz-select'); if (sel) sel.addEventListener('change', () => { saveUi(); });

  root.HubV1 = { VERSION, ui, collectActions, alerts, bypauData, moneyIn, areaOf, AREAS, onWc: () => { if (['today', 'biz', 'pulse'].includes(A.state.view)) A.render(); } };
  A.render();
})(window);
