/* Meta World v0.1.0 — a little town of Autoprod businesses.
   READ-ONLY live data: WeightClass HQ via the wc-hub-feed aggregate function, Bypau orders via the
   Bypau project's row-level-secured REST API. Both use the Autoprod Hub owner session already in this
   browser (same site). No secret keys live here. Confirm only saves a queued request on this device. */
(function () {
  'use strict';
  const C = window.META_WORLD_CONFIG;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const fmt = (iso, opts) => { try { return new Intl.DateTimeFormat('en-AU', Object.assign({ timeZone: 'Australia/Sydney' }, opts)).format(new Date(iso)); } catch (e) { return ''; } };
  const when = (iso) => fmt(iso, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const sydDay = (iso) => fmt(iso, { year: 'numeric', month: '2-digit', day: '2-digit' });
  const money = (n) => '$' + (Math.round(n * 100) / 100).toLocaleString('en-AU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  /* ---------- the town ---------- */
  const BIZ = {
    wc: { name: 'WeightClass HQ', short: 'WC HQ', roof: 'linear-gradient(135deg,#f7931e,#e8d21d)', door: '#111', logo: 'assets/wc.png', bot: 'wcbot' },
    prep: { name: 'Prepline', short: 'Prepline', roof: 'linear-gradient(135deg,#2a2723,#4a3f2f)', door: '#a07c45', logo: 'assets/prepline.png', bot: 'prepbot' },
    bypau: { name: 'Bypau', short: 'Bypau', roof: 'linear-gradient(135deg,#f6a5c0,#d9547f)', door: '#8c2f52', tile: ['B', '#d9547f'], bot: 'bypaubot' },
    hub: { name: 'Autoprod Hub', short: 'Hub', roof: 'linear-gradient(135deg,#0f4a4f,#1d6d70)', door: '#f26a21', logo: 'assets/autoprod.png', bot: 'hubbot' },
  };
  const AGENTS = [
    { id: 'piper', name: 'PIPER', ini: 'P', color: '#f26a21', home: 'plaza', boss: true },
    { id: 'percy', name: 'Percy', ini: 'Pc', color: '#0f4a4f', home: 'plaza' },
    { id: 'wcbot', name: 'WC HQ bot', ini: 'WC', color: '#f0a01c', home: 'wc' },
    { id: 'prepbot', name: 'Prepline bot', ini: 'Pl', color: '#6b5532', home: 'prep' },
    { id: 'bypaubot', name: 'Bypau bot', ini: 'B', color: '#d9547f', home: 'bypau' },
    { id: 'hubbot', name: 'Hub bot', ini: 'H', color: '#1d6d70', home: 'hub' },
  ];
  const LAYOUT = {
    wide: { wc: [22, 27], prep: [78, 27], bypau: [22, 73], hub: [78, 73], plaza: [50, 50], door: 15, desk: [7, 6], trees: [[6, 8], [94, 8], [50, 10], [6, 92], [94, 92], [40, 90], [60, 90], [4, 50], [96, 50], [36, 8], [64, 8]] },
    tall: { wc: [27, 17], prep: [73, 17], bypau: [27, 71], hub: [73, 71], plaza: [50, 46], door: 12, desk: [10, 4], trees: [[8, 4], [92, 4], [50, 4], [8, 96], [92, 96], [50, 96], [6, 46], [94, 46], [50, 31], [50, 61]] },
  };
  let L = LAYOUT.wide;
  const world = $('#world');
  const avEls = {}, pos = {}, busy = {};
  const doorOf = (b) => b === 'plaza' ? [L.plaza[0], L.plaza[1] + 7] : [L[b][0], L[b][1] + L.door];

  function draw() {
    const tall = world.clientHeight > world.clientWidth;
    L = tall ? LAYOUT.tall : LAYOUT.wide;
    const p = L.plaza;
    let h = tall
      ? `<div class="road" style="left:46%;top:2%;width:8%;height:96%"></div><div class="road" style="left:4%;top:${p[1] - 3}%;width:92%;height:6%"></div>`
      : `<div class="road" style="left:47%;top:4%;width:6%;height:92%"></div><div class="road" style="left:3%;top:${p[1] - 4}%;width:94%;height:8%"></div>`;
    const pw = tall ? 34 : 22;
    h += `<div class="plaza" style="left:${p[0] - pw / 2}%;top:${p[1] - pw * (tall ? 0.7 : 1.43) / 2}%;width:${pw}%;height:${pw * (tall ? 0.7 : 1.43)}%"></div>`;
    h += `<div class="fountain" style="left:${p[0] - 3}%;top:${p[1] - (tall ? 2.1 : 4.3)}%;width:6%;aspect-ratio:1"></div>`;
    h += L.trees.map((t) => `<div class="tree" style="left:${t[0]}%;top:${t[1]}%"></div>`).join('');
    h += `<div class="desk" style="left:${p[0] + (tall ? 13 : 8)}%;top:${p[1] + (tall ? 7 : 8)}%">Percy's desk</div>`;
    Object.keys(BIZ).forEach((k) => {
      const b = BIZ[k], xy = L[k];
      const icon = b.logo ? `<img src="${b.logo}" alt="">` : `<span class="tile" style="background:${b.tile[1]}">${b.tile[0]}</span>`;
      h += `<div class="bld" id="b-${k}" data-b="${k}" tabindex="0" role="button" aria-label="${esc(b.name)}" style="left:${xy[0]}%;top:${xy[1]}%">
        <div class="roof" style="background:${b.roof}"></div>
        <div class="face"><span class="win"></span><span class="door" style="background:${b.door}"></span><span class="win"></span></div>
        <div class="sign">${icon}${esc(b.short)}</div><span class="badge">new</span><span class="ex" id="ex-${k}" hidden>EXAMPLE</span></div>`;
      const d = doorOf(k);
      h += `<div class="desk" style="left:${d[0] + L.desk[0]}%;top:${d[1] + L.desk[1]}%">desk</div>`;
    });
    world.innerHTML = h;
    AGENTS.forEach((a) => {
      const el = document.createElement('div');
      el.className = 'av'; el.id = 'av-' + a.id;
      el.innerHTML = `<div class="body" style="background:${a.color}">${a.boss ? '<span class="crown">★</span>' : ''}${esc(a.ini)}</div><div class="name">${esc(a.name)}</div>`;
      world.appendChild(el); avEls[a.id] = el;
      const start = pos[a.id] || jitter(doorOf(a.home), 6);
      place(a.id, start, 0);
    });
    world.querySelectorAll('.bld').forEach((el) => {
      el.addEventListener('click', () => showPanel(el.dataset.b));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showPanel(el.dataset.b); } });
    });
    markExamples();
  }
  function jitter(xy, r) { return [Math.max(4, Math.min(96, xy[0] + (Math.random() * 2 - 1) * r)), Math.max(6, Math.min(96, xy[1] + (Math.random() * 2 - 1) * r * 0.6))]; }
  function place(id, xy, ms) {
    const el = avEls[id]; if (!el) return Promise.resolve();
    const prev = pos[id] || xy;
    const dur = ms == null ? Math.min(4500, Math.hypot(xy[0] - prev[0], xy[1] - prev[1]) * 70) : ms;
    pos[id] = xy;
    el.style.transitionDuration = dur + 'ms';
    el.style.left = xy[0] + '%'; el.style.top = xy[1] + '%';
    el.style.zIndex = 5 + Math.round(xy[1]);
    if (dur > 0) el.classList.add('walk');
    return new Promise((r) => setTimeout(() => { el.classList.remove('walk'); r(); }, dur));
  }
  function say(id, text, ms, wait) {
    const el = avEls[id]; if (!el) return;
    const old = el.querySelector('.bubble'); if (old) old.remove();
    if (!text) return;
    const b = document.createElement('div'); b.className = 'bubble' + (wait ? ' wait' : ''); b.textContent = text;
    el.appendChild(b);
    if (ms) setTimeout(() => b.remove(), ms);
  }
  function idle() {
    AGENTS.forEach((a) => { if (!busy[a.id] && Math.random() < 0.45) place(a.id, jitter(doorOf(a.home), a.home === 'plaza' ? 9 : 7)); });
  }

  /* ---------- live data (read-only) ---------- */
  const S = { signedIn: false, wc: null, wcErr: '', bypau: null, bypauErr: '', checked: false };
  function session() { return LS.get(C.sessionKey, null); }
  async function token() {
    const s = session();
    if (!s || !s.access_token) return '';
    if (s.expires_at && Date.now() / 1000 > Number(s.expires_at) - 60) {
      if (!s.refresh_token) return '';
      try {
        const r = await fetch(C.bypau.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: C.bypau.publishableKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j || !j.access_token) return '';
        const next = Object.assign({}, s, { access_token: j.access_token, refresh_token: j.refresh_token || s.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600) });
        LS.set(C.sessionKey, next);
        return next.access_token;
      } catch (e) { return ''; }
    }
    return s.access_token;
  }
  async function loadWc(jwt) {
    try {
      const r = await fetch(C.wcFeedUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.bypau.publishableKey, Authorization: 'Bearer ' + jwt }, body: '{}' });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.ok === false) { S.wc = null; S.wcErr = r.status === 401 || r.status === 403 ? 'Sign in again on the Hub.' : 'Feed did not answer (HTTP ' + r.status + ').'; return; }
      const m = j.metrics || j, cl = m.clients || {};
      const sum = (o) => o && typeof o === 'object' ? Object.values(o).reduce((a, v) => a + (Number(v) || 0), 0) : null;
      S.wc = {
        coaches: m.coaches, clients: cl.active != null ? cl.active : cl.total,
        signups7: m.signups_7d_people != null ? m.signups_7d_people : sum(m.signups_7d_people_by_role),
        signups30: m.signups_30d_people != null ? m.signups_30d_people : sum(m.signups_30d_people_by_role),
        subs: m.active_subscriptions != null ? m.active_subscriptions : m.active_paying_subscriptions,
        activity: (Array.isArray(m.recent_activity) ? m.recent_activity : []).map((a) => ({ label: String(a.type || a.label || 'activity').replace(/_/g, ' '), at: a.at || a.ts || '' })),
      };
      S.wcErr = '';
    } catch (e) { S.wc = null; S.wcErr = 'Could not reach the WeightClass feed.'; }
  }
  async function loadBypau(jwt) {
    try {
      const u = C.bypau.url + '/rest/v1/orders?select=id,created_at,status,total_cents&order=created_at.desc&limit=30';
      const r = await fetch(u, { headers: { apikey: C.bypau.publishableKey, Authorization: 'Bearer ' + jwt } });
      const rows = await r.json().catch(() => null);
      if (!r.ok || !Array.isArray(rows)) { S.bypau = null; S.bypauErr = 'Orders did not load (HTTP ' + r.status + ').'; return; }
      const today = sydDay(new Date().toISOString()), wk = Date.now() - 7 * 864e5;
      const last7 = rows.filter((o) => new Date(o.created_at).getTime() >= wk);
      S.bypau = {
        today: rows.filter((o) => sydDay(o.created_at) === today).length,
        week: last7.length,
        weekTotal: last7.reduce((a, o) => a + (Number(o.total_cents) || 0), 0) / 100,
        last: rows[0] ? rows[0].created_at : '',
        orders: rows.slice(0, 6).map((o) => ({ id: o.id, at: o.created_at, label: 'Order · ' + (o.status || 'new') + (o.total_cents != null ? ' · ' + money(o.total_cents / 100) : '') })),
        ids: rows.map((o) => String(o.id)),
        rlsNote: rows.length === 0,
      };
      S.bypauErr = '';
    } catch (e) { S.bypau = null; S.bypauErr = 'Could not reach the Bypau project.'; }
  }
  /* EXAMPLE figures: shown only where there is no live feed (or you are signed out), always badged. */
  const EX = {
    wc: { coaches: 1, clients: 3, signups7: 1, signups30: 4, subs: 0, activity: [{ label: 'client logged a workout', at: '' }, { label: 'coach checked progress', at: '' }] },
    bypau: { today: 1, week: 5, weekTotal: 240, last: '', orders: [{ label: 'Order · paid · $48' }, { label: 'Order · pending · $36' }] },
    prep: { kitchens: 2, lists: 14, trials: 1 },
    hub: { programs: 22, posts: 6, bookings: 2 },
  };
  const isLive = (k) => (k === 'wc' && !!S.wc) || (k === 'bypau' && !!S.bypau);
  function markExamples() { Object.keys(BIZ).forEach((k) => { const e = $('#ex-' + k); if (e) e.hidden = isLive(k) || !S.checked; }); }

  const seen = LS.get('metaworld:seen', null);
  let seenSet = new Set(seen || []), firstEver = !seen;
  function diffEvents() {
    const out = [];
    if (S.wc) S.wc.activity.forEach((a) => { const key = 'wc|' + a.label + '|' + a.at; if (!seenSet.has(key)) { seenSet.add(key); out.push({ biz: 'wc', text: wcBubble(a.label), at: a.at }); } });
    if (S.bypau) S.bypau.ids.forEach((id, i) => { const key = 'by|' + id; if (!seenSet.has(key)) { seenSet.add(key); const o = S.bypau.orders[i]; out.push({ biz: 'bypau', text: 'New Bypau order!', at: o ? o.at : '' }); } });
    LS.set('metaworld:seen', Array.from(seenSet).slice(-400));
    if (firstEver) { firstEver = false; return []; } // first visit: learn what exists, don't replay history
    return out.sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-4); // newest few since your last visit
  }
  function wcBubble(label) {
    const l = label.toLowerCase();
    if (l.includes('trial')) return 'New WC trial!';
    if (l.includes('coach')) return 'Coach activity!';
    if (l.includes('sign')) return 'New WC sign-up!';
    if (l.includes('sub') || l.includes('pay')) return 'WC payment!';
    return 'WC: ' + label;
  }
  async function refresh() {
    const jwt = await token();
    S.signedIn = !!jwt;
    if (jwt) await Promise.all([loadWc(jwt), loadBypau(jwt)]);
    S.checked = true;
    const live = [S.wc && 'WC HQ', S.bypau && 'Bypau'].filter(Boolean);
    const pill = $('#live-pill');
    if (live.length) { pill.className = 'pill green'; pill.textContent = 'Live: ' + live.join(' + '); }
    else { pill.className = 'pill amber'; pill.textContent = 'Example data'; }
    const note = $('#signin-note');
    if (!S.signedIn) { note.hidden = false; note.innerHTML = `Showing <b>EXAMPLE</b> figures. To see live WC HQ and Bypau numbers, sign in once on the <a href="${C.hubUrl}" target="_blank" rel="noopener">Autoprod Hub</a> (Bypau → Integrations), then come back.`; }
    else if (S.wcErr || S.bypauErr) { note.hidden = false; note.textContent = [S.wcErr && 'WC HQ: ' + S.wcErr, S.bypauErr && 'Bypau: ' + S.bypauErr].filter(Boolean).join('  ·  ') + ' Showing EXAMPLE figures there.'; }
    else note.hidden = true;
    markExamples();
    diffEvents().forEach((e) => events.push(e));
    if (current) showPanel(current);
    pump();
  }

  /* ---------- events: a bot walks to its building with a bubble ---------- */
  const events = [];
  let pumping = false;
  async function pump() {
    if (pumping) return; pumping = true;
    while (events.length) {
      const ev = events.shift();
      const id = BIZ[ev.biz].bot;
      busy[id] = true;
      addFeed(ev.text + (ev.test ? ' (test)' : ''), ev.at);
      const bld = $('#b-' + ev.biz);
      await place(id, doorOf(ev.biz));
      say(id, ev.text + (ev.test ? ' (test)' : ''), 4200);
      if (bld) { bld.classList.add('ping'); setTimeout(() => bld.classList.remove('ping'), 6000); }
      if (!busy.piper) say('piper', ev.biz === 'bypau' ? 'Yum, nice one!' : 'Great work!', 2500);
      await new Promise((r) => setTimeout(r, 2600));
      busy[id] = false;
    }
    pumping = false;
  }
  const TESTS = [['bypau', 'New Bypau order!'], ['wc', 'New WC trial!'], ['wc', 'Coach activity!'], ['prep', 'Prep list sorted!'], ['hub', 'Social post went out!']];
  let ti = 0;
  $('#btn-test').addEventListener('click', () => { const t = TESTS[ti++ % TESTS.length]; events.push({ biz: t[0], text: t[1], at: new Date().toISOString(), test: true }); pump(); });
  function addFeed(text, at) {
    const li = document.createElement('li');
    li.innerHTML = `${esc(text)} <span class="muted small">· ${esc(when(at || new Date().toISOString()))}</span>`;
    const f = $('#feed'); f.prepend(li); while (f.children.length > 30) f.lastChild.remove();
  }

  /* ---------- building panel ---------- */
  let current = null;
  function stat(label, v) { return `<div class="stat"><span class="small muted">${esc(label)}</span><b>${v == null || v === '' ? '—' : esc(v)}</b></div>`; }
  function showPanel(k) {
    current = k;
    const b = BIZ[k], live = isLive(k);
    const icon = b.logo ? `<img src="${b.logo}" alt="">` : `<span class="tile" style="background:${b.tile[1]}">${b.tile[0]}</span>`;
    const tag = live ? '<span class="pill green">Live · read-only</span>' : '<span class="pill amber">EXAMPLE</span>';
    let stats = '', list = [], note = '';
    if (k === 'wc') {
      const d = S.wc || EX.wc;
      stats = stat('Coaches', d.coaches) + stat('Clients', d.clients) + stat('Sign-ups (7 days)', d.signups7) + stat('Sign-ups (30 days)', d.signups30) + stat('Active subscriptions', d.subs);
      list = d.activity.slice(0, 6);
      note = live ? 'Aggregate counts only, no names.' : (S.signedIn ? 'Live feed unavailable right now.' : 'Sign in on the Hub to load live figures.');
    } else if (k === 'bypau') {
      const d = S.bypau || EX.bypau;
      stats = stat('Orders today', d.today) + stat('Orders (7 days)', d.week) + stat('Order value (7 days)', money(d.weekTotal)) + stat('Last order', d.last ? when(d.last) : '—');
      list = d.orders;
      note = live ? (d.rlsNote ? 'No orders came back. Either none yet, or this sign-in is not on the Bypau owner list.' : 'Read from the Bypau project. Square is never written to.') : (S.signedIn ? 'Live orders unavailable right now.' : 'Sign in on the Hub to load live orders.');
    } else if (k === 'prep') {
      stats = stat('Kitchens using it', EX.prep.kitchens) + stat('Prep lists sorted (week)', EX.prep.lists) + stat('Trials running', EX.prep.trials);
      note = 'No safe live feed for Prepline yet, so these are example figures.';
    } else {
      stats = stat('Programs', EX.hub.programs) + stat('Social posts (week)', EX.hub.posts) + stat('Bookings (week)', EX.hub.bookings);
      note = 'Social posts and bookings have no safe live feed yet, so these are example figures.';
    }
    const bot = AGENTS.find((a) => a.id === b.bot);
    $('#panel').innerHTML = `<h2>${icon}${esc(b.name)} ${tag}</h2>
      <p class="small muted">${esc(note)}</p><div class="stats">${stats}</div>
      ${list.length ? `<div class="small strong">Recent</div><ul class="feed">${list.map((a) => `<li>${esc(a.label)}${a.at ? ` <span class="muted small">· ${esc(when(a.at))}</span>` : ''}</li>`).join('')}</ul>` : ''}
      <p class="small muted" style="margin-top:10px">Desk: <b>${esc(bot.name)}</b> · <a href="${C.hubUrl}" target="_blank" rel="noopener">Open the Hub</a></p>`;
    if (!busy[bot.id]) { place(bot.id, jitter(doorOf(k), 3)); say(bot.id, 'Hi boss!', 1800); }
    if (window.innerWidth <= 820) $('#panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- chat → walk to desk → pause → confirm card ---------- */
  function route(t) {
    const l = t.toLowerCase();
    if (/\b(wc|weightclass|weight class|coach|trial|client)/.test(l)) return 'wc';
    if (/\b(prep|prepline|kitchen|preplist)/.test(l)) return 'prep';
    if (/\b(bypau|cake|order|bake|square)/.test(l)) return 'bypau';
    if (/\b(hub|launchpad|autoprod|booking)/.test(l)) return 'hub';
    return null;
  }
  function plan(t, k) {
    const l = t.toLowerCase(), where = k ? BIZ[k].name : 'the team';
    if (/\b(post|caption|reel|ad|tweet|instagram|facebook|youtube|social)/.test(l)) return { kind: 'Draft post', what: `Write a draft social post for ${where}. It stays a draft until you approve it.` };
    if (/\b(email|message|reply|text|dm|chat)/.test(l)) return { kind: 'Draft message', what: `Write a draft message for ${where}. Nothing is sent.` };
    if (/\b(fix|bug|update|change|build|deploy|add)/.test(l)) return { kind: 'Change request', what: `Log a change request for ${where}, to be built and tested later with your OK.` };
    return { kind: 'Queued task', what: `Add this to ${where}'s to-do queue.` };
  }
  let pending = null;
  $('#chat').addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('#chat-in'), text = inp.value.trim();
    if (!text || pending) return;
    inp.value = '';
    const k = route(text), id = k ? BIZ[k].bot : 'percy', a = AGENTS.find((x) => x.id === id), p = plan(text, k);
    busy[id] = true;
    if (!k) say('percy', 'On it, boss', 1500);
    const target = k ? doorOf(k) : [L.plaza[0] + (L === LAYOUT.tall ? 13 : 8), L.plaza[1] + (L === LAYOUT.tall ? 4 : 4)];
    await place(id, [target[0] + (k ? L.desk[0] : 0), target[1] + (k ? L.desk[1] - 1 : 0)]);
    say(id, 'Waiting for your OK…', 0, true);
    pending = { id, k, text, p, bot: a.name };
    const c = $('#card');
    c.innerHTML = `<h3>${esc(a.name)} is at the ${esc(k ? BIZ[k].short : 'admin')} desk</h3>
      <dl><dt>Request</dt><dd>“${esc(text)}”</dd><dt>Type</dt><dd>${esc(p.kind)}</dd><dt>Would do</dt><dd>${esc(p.what)}</dd></dl>
      <div class="safe">Confirm only saves this to your queue on this device. Nothing is sent, posted, deployed or changed in any business system.</div>
      <div class="row"><button class="alt" id="c-no">Cancel</button><button id="c-yes">Confirm</button></div>`;
    c.hidden = false;
    $('#c-yes').onclick = () => finish(true);
    $('#c-no').onclick = () => finish(false);
  });
  function finish(ok) {
    if (!pending) return;
    const pd = pending; pending = null; $('#card').hidden = true;
    if (ok) {
      const q = LS.get('metaworld:queue', []);
      q.unshift({ at: new Date().toISOString(), bot: pd.bot, biz: pd.k ? BIZ[pd.k].name : 'General', kind: pd.p.kind, text: pd.text, status: 'Queued' });
      LS.set('metaworld:queue', q.slice(0, 100));
      say(pd.id, 'Queued ✓', 2200); addFeed(`${pd.bot} queued: ${pd.text}`); updQ();
    } else say(pd.id, 'No worries', 1500);
    setTimeout(() => { busy[pd.id] = false; }, 2200);
  }
  function updQ() { $('#q-count').textContent = LS.get('metaworld:queue', []).length; }
  $('#btn-queue').addEventListener('click', () => {
    const q = LS.get('metaworld:queue', []), el = $('#queue');
    el.innerHTML = `<h3>Queued requests (${q.length})</h3><p class="small muted">Saved on this device only. Copy them and send to PIPER to action.</p>
      <ul class="qlist">${q.map((x, i) => `<li><b>${esc(x.kind)}</b> · ${esc(x.biz)} <span class="muted small">· ${esc(when(x.at))}</span><br>${esc(x.text)} <a href="#" data-del="${i}" class="small">remove</a></li>`).join('') || '<li class="muted">Nothing queued yet.</li>'}</ul>
      <div class="row"><button class="alt" id="q-close">Close</button><button id="q-copy">Copy all</button></div>`;
    el.hidden = false;
    $('#q-close').onclick = () => { el.hidden = true; };
    $('#q-copy').onclick = async () => { const t = q.map((x) => `- [${x.biz}] ${x.kind}: ${x.text}`).join('\n'); try { await navigator.clipboard.writeText(t); $('#q-copy').textContent = 'Copied'; } catch (e) { $('#q-copy').textContent = 'Copy failed'; } };
    el.querySelectorAll('[data-del]').forEach((a) => a.onclick = (ev) => { ev.preventDefault(); q.splice(+a.dataset.del, 1); LS.set('metaworld:queue', q); updQ(); $('#btn-queue').click(); });
  });

  /* ---------- go ---------- */
  draw(); updQ();
  let rw; window.addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(() => { const t = world.clientHeight > world.clientWidth; if ((t ? LAYOUT.tall : LAYOUT.wide) !== L) { Object.keys(pos).forEach((k) => delete pos[k]); draw(); } }, 200); });
  setInterval(idle, 3500);
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, C.pollMs);
  window.MetaWorld = { version: C.version, simulate: (biz, text) => { events.push({ biz, text, at: new Date().toISOString(), test: true }); pump(); } };
})();
