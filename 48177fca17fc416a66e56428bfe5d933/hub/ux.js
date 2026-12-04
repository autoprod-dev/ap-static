/* Autoprod Hub v0.6.0 (restyled v0.7.0) — UX layer: theme toggle, colourful inline SVG icons, home dashboard (today's focus, progress,
   streak, at a glance, quick-add), celebrations, animated counters, view-enter animation, swipe-to-complete.
   Everything is local to this browser. The command bar and keyboard shortcuts are in ux-command.js. */
(function () {
  'use strict';
  const A = window.HubApp, C = window.HubCRM, W = window.HubWork, U = window.HubWorkUI;
  const { esc, aud } = A;
  const $ = (s, el = document) => el.querySelector(s);
  const doc = document.documentElement;
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- theme ---------- */
  
  const saved = () => { try { const t = HS.getRaw('theme'); return t === 'dark' || t === 'light' ? t : ''; } catch (e) { return ''; } };
  const system = () => (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  function applyTheme(t) {
    doc.setAttribute('data-theme', t);
    const btn = $('#btn-theme');
    if (btn) {
      btn.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false');
      btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      btn.innerHTML = t === 'dark' ? ICON.sun : ICON.moon;
    }
    const m = $('meta[name=theme-color]'); if (m) m.setAttribute('content', t === 'dark' ? '#0f0a3a' : '#34199e');
  }
  function setTheme(t) { try { HS.setRaw('theme', t); } catch (e) { /* private mode */ } applyTheme(t); }
  function toggleTheme() { const t = doc.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; setTheme(t); A.toast(t === 'dark' ? 'Dark mode on' : 'Light mode on'); }
  if (window.matchMedia) {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onSys = () => { if (!saved()) applyTheme(system()); };
    if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
  }

  /* ---------- icons (original line icons, drawn here; no icon font, no CDN) ---------- */
  const sv = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
  const ICON = {
    dashboard: sv('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
    social: sv('<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>'),
    chat: sv('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>'),
    calendar: sv('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    boards: sv('<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M9.5 4v16M15 4v16"/><path d="M5.5 8h2M11.5 8h2M17 8h1.5M11.5 12h2"/>'),
    mytasks: sv('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M8.5 12.2l2.4 2.4 4.8-5"/>'),
    bookings: sv('<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.8 1.8M9 2.8h6"/>'),
    leads: sv('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1"/>'),
    followups: sv('<path d="M4 7l2 2 3.5-4"/><path d="M12 7h8M4 14l2 2 3.5-4M12 14h8M12 20h8"/>'),
    customers: sv('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.8 14.2c2.4.2 4.1 1.8 4.7 4.8"/>'),
    marketing: sv('<path d="M4 10v4l3 .5L9.5 19h2l-1-4.2L20 17V7L7 9.5z"/>'),
    reports: sv('<path d="M4 20V4M4 20h16"/><rect x="7" y="11" width="3" height="6" rx="1"/><rect x="12" y="7" width="3" height="10" rx="1"/><rect x="17" y="13" width="3" height="4" rx="1"/>'),
    products: sv('<path d="M3.5 8L12 4l8.5 4-8.5 4z"/><path d="M3.5 8v8.5L12 21l8.5-4.5V8M12 12v9"/>'),
    sales: sv('<path d="M3 17l5.5-5.5 4 4L21 7"/><path d="M15 7h6v6"/>'),
    website: sv('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/>'),
    ai: sv('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>'),
    integrations: sv('<path d="M9 7V3M15 7V3"/><rect x="6" y="7" width="12" height="6" rx="2"/><path d="M12 13v3a4 4 0 01-4 4"/>'),
    account: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
    moon: sv('<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>'),
    sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M5.2 18.8l1.4-1.4M17.4 6.6l1.4-1.4"/>'),
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    plus: sv('<path d="M12 5v14M5 12h14"/>'),
    keyboard: sv('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h1M9.5 10h1M13 10h1M16.5 10h1M7 14h10"/>'),
    switch: sv('<path d="M4 8h13l-3-3M20 16H7l3 3"/>'),
  };
  /* colour per destination — mid-dark tones so the line icon keeps 3:1 against its tint in light mode */
  const IC = { dashboard: '#4f46e5', social: '#c026d3', chat: '#0e7490', calendar: '#0369a1', boards: '#7c3aed', mytasks: '#047857', bookings: '#c2410c',
    leads: '#be123c', followups: '#15803d', customers: '#b45309', marketing: '#db2777', reports: '#1d4ed8', products: '#a16207', sales: '#059669',
    website: '#0284c7', ai: '#9333ea', integrations: '#475569', account: '#64748b' };
  const icon = (k, extra) => `<span class="nav-ico ux-ico${extra ? ' ' + extra : ''}" style="--ic:${IC[k] || '#4f46e5'}" aria-hidden="true">${ICON[k] || ICON.dashboard}</span>`;
  function decorateNav() {
    document.querySelectorAll('.nav-btn[data-nav]').forEach((b) => {
      const k = b.getAttribute('data-nav'), sp = b.querySelector('.nav-ico');
      if (sp && !sp.classList.contains('ux-ico')) sp.outerHTML = icon(k);
    });
    const cmd = $('#btn-cmd'); if (cmd && !cmd.querySelector('svg')) cmd.innerHTML = ICON.search + ' <span class="ux-kbd-hint">' + (isMac() ? '⌘K' : 'Ctrl K') + '</span>';
  }
  const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || '');

  /* ---------- streak / completions (per business, this browser) ---------- */
  const HS = window.HubStore;
  let ux = {}; try { ux = JSON.parse(HS.getRaw('ux')) || {}; } catch (e) { ux = {}; }
  const uxBiz = (id) => (ux[id] = ux[id] || { days: {} });
  function bump(n) {
    const b = A.biz(), d = C.sydneyToday(), r = uxBiz(b.id);
    r.days[d] = Math.max(0, (r.days[d] || 0) + n);
    try { HS.setRaw('ux', JSON.stringify(ux)); } catch (e) { /* ignore */ }
  }
  function streak(bizId, today) {
    const days = uxBiz(bizId).days; today = today || C.sydneyToday();
    let d = days[today] ? today : C.addDays(today, -1), n = 0;
    while (days[d] > 0) { n++; d = C.addDays(d, -1); }
    const week = []; for (let i = 6; i >= 0; i--) { const k = C.addDays(today, -i); week.push({ d: k, n: days[k] || 0 }); }
    return { days: n, today: days[today] || 0, week, weekTotal: week.reduce((a, x) => a + x.n, 0) };
  }

  /* ---------- celebrations ---------- */
  const H = { last: null, count: 0 };
  function celebrate(kind) {
    const mode = reduced() ? 'reduced' : 'confetti';
    H.last = { kind, mode, at: Date.now() }; H.count++;
    doc.setAttribute('data-celebrated', kind + ':' + mode);
    if (mode === 'confetti') confetti();
  }
  function confetti() {
    let cv = document.getElementById('ux-confetti');
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'ux-confetti'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv); }
    const ctx = cv.getContext && cv.getContext('2d'); if (!ctx) return;
    const w = (cv.width = innerWidth), h = (cv.height = innerHeight);
    const cols = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#d946ef', '#84cc16'];
    const ps = Array.from({ length: 90 }, () => ({ x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: h * 0.35, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 11 - 4, r: Math.random() * 6 + 4, c: cols[(Math.random() * cols.length) | 0], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4 }));
    const t0 = performance.now();
    (function frame(t) {
      const el = t - t0; ctx.clearRect(0, 0, w, h);
      ps.forEach((p) => { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - el / 1400); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); });
      if (el < 1400) requestAnimationFrame(frame); else ctx.clearRect(0, 0, w, h);
    })(t0);
  }
  /* wrap the data operations so every path (board cell, Kanban drag, My tasks, drawer, follow-ups, pipeline drag or Move) celebrates */
  const origSet = W.setValue;
  W.setValue = function (w, b, itemId, colId, raw) {
    const it = b && b.items.find((i) => i.id === itemId), was = it ? W.isDone(b, it) : false;
    const r = origSet.apply(this, arguments);
    if (r && r.changed && it) { const now = W.isDone(b, it); if (now && !was) { bump(1); celebrate('task'); } else if (was && !now) bump(-1); }
    return r;
  };
  const origToggle = C.toggleTask;
  C.toggleTask = function () { const t = origToggle.apply(this, arguments); if (t) { if (t.done) { bump(1); celebrate('followup'); } else bump(-1); } return t; };
  const origMove = C.moveLead;
  C.moveLead = function (crm, leadId, stageId) { const ok = origMove.apply(this, arguments); if (ok) { const s = C.stageById(crm, stageId); if (s && s.kind === 'won') { bump(1); celebrate('won'); } } return ok; };

  /* ---------- home dashboard ---------- */
  const LIVE = !(window.HubStore && window.HubStore.samples);
  const ring = (id, pct, label, sub, col) => {
    const r = 40, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0));
    return `<div class="ux-ring" id="${id}"><svg viewBox="0 0 100 100" role="img" aria-label="${esc(label)}: ${Math.round(p * 100)}%"><circle class="trk" cx="50" cy="50" r="${r}" fill="none" stroke-width="10"/><circle class="val" cx="50" cy="50" r="${r}" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" transform="rotate(-90 50 50)" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-off="${(c * (1 - p)).toFixed(1)}"/><text class="num" x="50" y="57" text-anchor="middle"><tspan data-count-to="${Math.round(p * 100)}" data-fmt="int">0</tspan>%</text></svg><p>${esc(label)}</p><p class="small muted">${sub}</p></div>`;
  };
  const empty = (art, title, text, cta) => (window.HubArt ? window.HubArt.empty(art, title, text, cta) : `<div class="ux-empty"><div class="art" aria-hidden="true">${art}</div><strong>${title}</strong><span class="small">${text}</span></div>`);
  const ctaBtn = (act, label) => `<button type="button" class="btn sm ghost" data-ux="${act}">${label}</button>`;
  function greeting() { const h = +C.sydneyNow().slice(11, 13); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  function home(b) {
    const w = b.work, now = C.sydneyNow(), today = now.slice(0, 10);
    const M = w ? W.myTasks(w, w.me, now) : { overdue: [], today: [], upcoming: [], none: [], done: [] };
    const tl = C.taskLists(b.crm.tasks, now), bks = w ? W.bookingsOn(w, today) : [];
    const st = streak(b.id, today), r = C.report(b.crm);
    const myFocus = M.overdue.concat(M.today), fuFocus = tl.overdue.concat(tl.today.filter((t) => !tl.overdue.includes(t)));
    const staffName = (id) => ((w.staff || []).find((s) => s.id === id) || {}).name || '';
    const typeName = (id) => ((w.bookingTypes || []).find((s) => s.id === id) || {}).name || 'Booking';
    const itemLi = (x) => `<li class="ux-item${W.dueBucket(x.due, now) === 'overdue' ? ' od' : ''}" data-swipe="item" data-board="${esc(x.board.id)}" data-id="${esc(x.item.id)}">
        <button type="button" class="ux-check" data-ux="done-item" data-board="${esc(x.board.id)}" data-id="${esc(x.item.id)}" aria-label="Mark “${esc(x.item.name)}” done">${ICON.check}</button>
        <button type="button" class="link-btn t" data-wk="open-item" data-board="${esc(x.board.id)}" data-id="${esc(x.item.id)}">${esc(x.item.name)}</button><span class="s">${x.due ? esc(C.fmtAt(x.due)) : ''}</span></li>`;
    const fuLi = (t) => `<li class="ux-item${C.dueOf(t) < now ? ' od' : ''}" data-swipe="followup" data-id="${esc(t.id)}">
        <button type="button" class="ux-check" data-ux="done-fu" data-id="${esc(t.id)}" aria-label="Mark follow-up “${esc(t.title)}” done">${ICON.check}</button>
        <span class="t">${esc(t.title)}</span><span class="s">${esc(C.fmtAt(C.dueOf(t)))}</span></li>`;
    const bkLi = (x) => `<li class="ux-item"><span class="ux-check done" aria-hidden="true">${ICON.bookings}</span>
        <button type="button" class="link-btn t" data-wk="open-booking" data-id="${esc(x.id)}">${esc(x.start.slice(11))} ${esc(x.name || 'Client')}</button><span class="s">${esc(typeName(x.typeId))}${staffName(x.staffId) ? ' · ' + esc(staffName(x.staffId)) : ''}</span></li>`;
    const doneToday = st.today, dueToday = myFocus.length + fuFocus.length;
    const allItems = (w ? w.boards : []).reduce((a, bd) => a + bd.items.length, 0), doneItems = (w ? w.boards : []).reduce((a, bd) => a + bd.items.filter((i) => W.isDone(bd, i)).length, 0);
    const fuAll = b.crm.tasks.length, fuDone = b.crm.tasks.filter((t) => t.done).length;
    const sqNet = (b.sales || []).reduce((a, x) => a + (x.net != null ? x.net : 0), 0);
    const salesVal = (b.sales || []).length ? sqNet : (LIVE ? 0 : (b.stats && b.stats.revenue) || 0);
    const bars = (w ? w.boards : []).slice(0, 4).map((bd) => { const n = bd.items.length, d = bd.items.filter((i) => W.isDone(bd, i)).length, p = n ? Math.round((d / n) * 100) : 0;
      return `<div class="ux-bar"><div class="lbl"><span>${esc(bd.name)}</span><span>${d}/${n} done</span></div><div class="trk" role="progressbar" aria-label="${esc(bd.name)} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><div class="fill" style="--bc:${esc(bd.color || '#4f46e5')}" data-w="${p}%"></div></div></div>`; }).join('');
    const quick = (k, act, label) => `<button type="button" class="ux-quick" data-ux="${act}">${icon(k)}<span>${label}</span></button>`;
    return `
      <div class="ux-hello" id="ux-hello"><div class="ux-hello-txt"><p class="ux-eyebrow">${esc(b.name)} · ${esc(b.kind || '')}</p><h3>${greeting()}, ${esc((w && w.me) || 'there')} <span class="wave" aria-hidden="true">👋</span></h3><p><span id="ux-hello-date">${esc(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][W.isoDow(today) - 1])} ${esc(C.fmtDate(today))}</span> · Sydney time · press <kbd>${isMac() ? '⌘' : 'Ctrl'}</kbd> <kbd>K</kbd> for anything, <kbd>?</kbd> for shortcuts</p></div>
        <div class="ux-quickrow" id="ux-quick">${quick('mytasks', 'quick-task', 'Task')}${quick('leads', 'quick-lead', 'Lead')}${quick('followups', 'quick-fu', 'Follow-up')}${quick('bookings', 'quick-booking', 'Booking')}</div></div>
      <div class="ux-home">
        <div class="card" id="ux-focus-card"><h3 class="card-title">Today’s focus</h3>
          <div class="ux-focus">
            <div class="ux-col" id="ux-focus-tasks"><h4>${icon('mytasks')} My tasks <span class="count">${myFocus.length}</span></h4>${myFocus.length ? `<ul class="ux-list">${myFocus.slice(0, 6).map(itemLi).join('')}</ul>` : empty('sun', 'All clear', 'Nothing of yours is due today.', ctaBtn('quick-task', '+ Add a task'))}</div>
            <div class="ux-col" id="ux-focus-fu"><h4>${icon('followups')} Follow-ups <span class="count">${fuFocus.length}</span></h4>${fuFocus.length ? `<ul class="ux-list">${fuFocus.slice(0, 6).map(fuLi).join('')}</ul>` : empty('inbox', 'Inbox zero', 'No follow-ups due — nice.', ctaBtn('quick-fu', '+ Add a follow-up'))}</div>
            <div class="ux-col" id="ux-focus-bk"><h4>${icon('bookings')} Bookings today <span class="count">${bks.length}</span></h4>${bks.length ? `<ul class="ux-list">${bks.slice(0, 6).map(bkLi).join('')}</ul>` : empty('calendar', 'Free day', 'No bookings today.', ctaBtn('quick-booking', '+ Add a booking'))}</div>
          </div>
          <p class="hint">Tick the circle (or swipe a row right on a phone) to complete it.</p></div>
        <div class="card" id="ux-progress"><h3 class="card-title">Progress</h3>
          <div class="ux-rings">${ring('ux-ring-today', doneToday + dueToday ? doneToday / (doneToday + dueToday) : 0, 'Today', `${doneToday} done · ${dueToday} to go`, '#4f46e5')}${ring('ux-ring-boards', allItems ? doneItems / allItems : 0, 'Board items', `${doneItems}/${allItems} done`, '#0ea5e9')}${ring('ux-ring-fu', fuAll ? fuDone / fuAll : 0, 'Follow-ups', `${fuDone}/${fuAll} done`, '#10b981')}</div>
          <div class="ux-streak" id="ux-streak"><span class="flame" aria-hidden="true">🔥</span><span><span data-count-to="${st.days}" data-fmt="int">0</span>-day streak · <span data-count-to="${st.weekTotal}" data-fmt="int">0</span> completed this week</span>
            <span class="ux-days" aria-label="Completions over the last 7 days">${st.week.map((x) => `<span class="${x.n ? 'on' : ''}" title="${esc(x.d)}: ${x.n}">${'MTWTFSS'[W.isoDow(x.d) - 1]}</span>`).join('')}</span></div></div>
      </div>
      <div class="card" id="ux-glance"><h3 class="card-title">At a glance</h3>
        <div class="ux-glance">
          <div><p class="label small muted">Pipeline value</p><p class="big" data-count-to="${r.pipeline}" data-fmt="aud">${aud(0)}</p><p class="small muted">${r.open} open · weighted ${aud(r.weighted)}</p></div>
          <div><p class="label small muted">Won</p><p class="big" data-count-to="${r.wonValue}" data-fmt="aud">${aud(0)}</p><p class="small muted">${r.won} lead${r.won === 1 ? '' : 's'} won</p></div>
          <div><p class="label small muted">${(b.sales || []).length ? 'Net sales (Square import)' : (LIVE ? 'Net sales' : 'Sales (sample)')}</p><p class="big" data-count-to="${salesVal}" data-fmt="aud">${aud(0)}</p><p class="small muted">${(b.sales || []).length ? (b.sales.length + ' imported sales') : (LIVE ? 'Import Square sales from Integrations' : 'example figure')}</p></div>
          <div class="ux-bars">${bars || empty('boards', 'No boards yet', 'Create one under Boards.', '<button type="button" class="btn sm ghost" data-nav="boards">Open Boards</button>')}</div>
        </div></div>`;
  }

  /* ---------- after-render effects ---------- */
  function fmtCount(el, v) { const f = el.getAttribute('data-fmt'); el.textContent = f === 'aud' ? aud(Math.round(v * 100) / 100) : String(Math.round(v)); }
  function animateCounters(root) {
    root.querySelectorAll('[data-count-to]:not([data-counted])').forEach((el) => {
      el.setAttribute('data-counted', '1');
      const to = parseFloat(el.getAttribute('data-count-to')) || 0;
      if (reduced() || !to) { fmtCount(el, to); return; }
      const t0 = performance.now(), dur = 700;
      (function step(t) { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); fmtCount(el, to * e); if (k < 1) requestAnimationFrame(step); else fmtCount(el, to); })(t0);
    });
    const fill = () => {
      root.querySelectorAll('.fill[data-w]').forEach((el) => { el.style.width = el.getAttribute('data-w'); });
      root.querySelectorAll('.val[data-off]').forEach((el) => { el.style.strokeDashoffset = el.getAttribute('data-off'); });
    };
    if (reduced()) fill(); else requestAnimationFrame(() => requestAnimationFrame(fill));
  }
  let lastView = '';
  function afterRender() {
    const main = $('#main'); if (!main) return;
    decorateNav();
    const v = A.state.view;
    if (v !== lastView) { lastView = v; if (!reduced()) { main.classList.remove('ux-enter'); void main.offsetWidth; main.classList.add('ux-enter'); setTimeout(() => main.classList.remove('ux-enter'), 450); } }
    animateCounters(main);
  }
  const mo = new MutationObserver(() => afterRender());
  mo.observe($('#main'), { childList: true });

  /* ---------- actions ---------- */
  const go = (view) => { const btn = document.querySelector('.sidebar [data-nav="' + view + '"]') || document.querySelector('[data-nav="' + view + '"]'); if (btn) btn.click(); else { A.state.view = view; A.render(); } };
  const thenClick = (sel) => { const el = document.querySelector(sel); if (el) { el.click(); return true; } return false; };
  function completeItem(boardId, id) {
    const b = A.biz(), bd = W.boardById(b.work, boardId), sc = bd && W.firstCol(bd, 'status');
    const it = bd && bd.items.find((i) => i.id === id); if (!it) return;
    const lab = sc && (sc.labels || []).find((l) => l.done);
    if (!lab) { A.toast('Add a “done” status label on this board first'); return; }
    W.setValue(b.work, bd, id, sc.id, lab.id); U.persistWork(b); A.toast('Done: ' + it.name);
  }
  function completeFu(id) { const b = A.biz(), t = C.toggleTask(b.crm, id); if (t) { A.persistCrm(b); A.toast((t.done ? 'Follow-up done: ' : 'Follow-up reopened: ') + t.title); } }
  function finish(row, fn) {
    if (row && !reduced()) { row.classList.add('completing'); setTimeout(() => { fn(); A.render(); }, 260); } else { fn(); A.render(); }
  }
  function addTask(name) {
    const b = A.biz(), w = b.work; name = String(name || '').trim(); if (!name) return null;
    let bd = W.boardById(w, U.S.boardId) || w.boards[0];
    if (!bd) bd = W.addBoard(w, 'My tasks').board;
    const pc = W.firstCol(bd, 'person'), dc = W.firstCol(bd, 'date'), values = {};
    if (pc) values[pc.id] = w.me; if (dc) values[dc.id] = C.sydneyToday();
    const r = W.addItem(w, bd, { name, values }); if (r.error) { A.toast(r.error); return null; }
    U.persistWork(b); A.toast('Task added to ' + bd.name + ' · due today');
    return r.item;
  }
  function addLead(name) { const b = A.biz(); name = String(name || '').trim(); if (!name) return null; const l = C.addLead(b.crm, { name, owner: (b.work && b.work.me) || '' }); A.persistCrm(b); A.toast('Lead added: ' + l.name); return l; }
  function addFollowUp(title) {
    const b = A.biz(); title = String(title || '').trim(); if (!title) return null;
    const now = C.sydneyNow(), due = now.slice(11) < '17:00' ? now.slice(0, 10) + 'T17:00' : C.addDays(now.slice(0, 10), 1) + 'T09:00';
    const t = C.addTask(b.crm, { title, due }); A.persistCrm(b); A.toast('Follow-up added · due ' + C.fmtAt(due)); return t;
  }
  function openForm(view, formSel, toggleSel, focusSel) {
    go(view);
    if (!document.querySelector(formSel)) thenClick(toggleSel);
    const f = document.querySelector(formSel); const el = f && (f.matches('form') ? f : f.closest('form'));
    const i = el && el.querySelector(focusSel); if (i) i.focus();
  }
  const ACT = {
    'done-item': (t) => finish(t.closest('.ux-item, li.task'), () => completeItem(t.dataset.board, t.dataset.id)),
    'done-fu': (t) => finish(t.closest('.ux-item'), () => completeFu(t.dataset.id)),
    'quick-task': () => window.HubUXCommand && window.HubUXCommand.open('task'),
    'quick-lead': () => openForm('leads', 'form[data-crm-form="lead-add"]', '[data-crm="lead-form-toggle"]', 'input[name=name]'),
    'quick-fu': () => openForm('followups', 'form[data-crm-form="task-add"]:has(input[name=due])', '[data-crm="fu-form-toggle"]', 'input[name=title]'),
    'quick-booking': () => openForm('bookings', '#bk-form', '[data-wk="bk-new"]', 'select, input'),
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-ux]'); if (!t) return;
    const fn = ACT[t.getAttribute('data-ux')]; if (fn) { e.preventDefault(); fn(t); }
  });
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#btn-theme')) toggleTheme(); });

  /* ---------- swipe right to complete (touch / pen / mouse); the tick button is the non-swipe way ---------- */
  let sw = null;
  document.addEventListener('pointerdown', (e) => {
    const row = e.target.closest && e.target.closest('[data-swipe], li.task[data-mytask]:not(.done)');
    if (!row || e.target.closest('select, input, textarea') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    sw = { row, x: e.clientX, y: e.clientY, dx: 0, on: false };
  });
  document.addEventListener('pointermove', (e) => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.on && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
    if (dx > 12 && Math.abs(dx) > Math.abs(dy)) { sw.on = true; sw.dx = dx; sw.row.classList.add('swiping'); sw.row.style.transform = 'translateX(' + Math.min(dx, 140) + 'px)'; }
  });
  const endSwipe = () => {
    if (!sw) return; const s = sw; sw = null;
    s.row.classList.remove('swiping'); s.row.style.transform = '';
    if (!s.on || s.dx < 90) return;
    const sup = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener('click', sup, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', sup, true), 50);
    const r = s.row;
    if (r.matches('li.task[data-mytask]')) { const btn = r.querySelector('[data-ux="done-item"]'); if (btn) finish(r, () => completeItem(btn.dataset.board, btn.dataset.id)); }
    else if (r.dataset.swipe === 'followup') finish(r, () => completeFu(r.dataset.id));
    else finish(r, () => completeItem(r.dataset.board, r.dataset.id));
  };
  document.addEventListener('pointerup', endSwipe);
  document.addEventListener('pointercancel', () => { if (sw) { sw.row.classList.remove('swiping'); sw.row.style.transform = ''; sw = null; } });

  /* ---------- expose + first paint ---------- */
  window.HubUX = { home, ICON, IC, icon, toggleTheme, setTheme, applyTheme, celebrate, H, streak, bump, addTask, addLead, addFollowUp, go, reduced, completeItem };
  applyTheme(saved() || system());
  A.render();
})();
