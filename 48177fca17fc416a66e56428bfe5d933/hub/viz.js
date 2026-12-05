/* Autoprod Hub v0.7.0 — dashboard visuals and motion: live stat cards (sparklines, trend arrows, animated counters),
   four inline-SVG charts (pipeline by stage, sales over time, social engagement, task completion), per-view hero
   colours, tap ripples, the phone bottom nav (floating pill, sliding indicator, centre quick-add, More sheet),
   and completion moments (burst + check + celebratory toast). Everything is drawn here — no chart library, no CDN.
   Series without real data are clearly marked EXAMPLE. All motion is off under prefers-reduced-motion. */
(function () {
  'use strict';
  const A = window.HubApp, C = window.HubCRM, W = window.HubWork;
  const { esc, aud } = A;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const doc = document.documentElement;
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const DOWS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  let gid = 0;
  const uid = (p) => p + '-' + (++gid);

  /* ---------- series ---------- */
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function sample(seed, n, base) {
    let x = hash(seed) || 7; const r = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; };
    const out = []; let v = base * (0.7 + r() * 0.2);
    for (let i = 0; i < n; i++) { v = Math.max(base * 0.25, v * (0.9 + r() * 0.24) + base * 0.015); out.push(Math.round(v * 100) / 100); }
    return out;
  }
  const isoOf = (v) => { const s = String(v || ''); if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10); const p = C.parseDate ? C.parseDate(s) : null; return p && p.ok ? p.iso : ''; };
  const days = (end, n) => Array.from({ length: n }, (_, i) => C.addDays(end, i - (n - 1)));
  function bucket(list, dateOf, valOf, n, endIso) {
    const m = {}; let last = '';
    list.forEach((x) => { const d = isoOf(dateOf(x)); if (!d) return; m[d] = (m[d] || 0) + (valOf(x) || 0); if (d > last) last = d; });
    if (!last) return null;
    const ds = days(endIso || last, n);
    return { dates: ds, values: ds.map((d) => Math.round((m[d] || 0) * 100) / 100) };
  }
  const N = 14;
  const LIVE = !(window.HubStore && window.HubStore.samples);
  /* live mode: no made-up trend — a flat zero series, shown as an empty state by charts() */
  const emptySeries = (label) => ({ dates: days(C.sydneyToday(), N), values: Array(N).fill(0), real: false, empty: true, label });
  function salesSeries(b) {
    const s = b.sales || [];
    const r = s.length ? bucket(s, (x) => x.date || x.when, (x) => (x.net != null ? x.net : x.gross || 0), N) : null;
    if (r) return Object.assign(r, { real: true, label: 'Square import' });
    if (LIVE) return emptySeries('No sales imported yet');
    const ds = days(C.sydneyToday(), N);
    return { dates: ds, values: sample(b.id + 'sales', N, ((b.stats && b.stats.revenue) || 900) / 22), real: false, label: 'EXAMPLE trend' };
  }
  function ordersSeries(b) {
    const s = b.sales || [];
    const r = s.length ? bucket(s, (x) => x.date || x.when, () => 1, N) : null;
    if (r) return Object.assign(r, { real: true, label: 'Square import' });
    if (LIVE) return emptySeries('No sales imported yet');
    return { dates: days(C.sydneyToday(), N), values: sample(b.id + 'orders', N, ((b.stats && b.stats.orders) || 20) / 20).map(Math.round), real: false, label: 'EXAMPLE trend' };
  }
  function socialSeries(b) {
    const sd = b.socialData || {}, daily = sd.daily || [];
    let r = daily.length ? bucket(daily, (x) => x.date, (x) => (x.engagements != null ? x.engagements : (x.likes || 0) + (x.comments || 0) + (x.shares || 0)), N) : null;
    if (!r && (sd.posts || []).length) r = bucket(sd.posts, (x) => x.date, (x) => (x.engagements != null ? x.engagements : (x.likes || 0) + (x.comments || 0) + (x.shares || 0) + (x.replies || 0) + (x.reposts || 0)), N);
    if (r && r.values.some((v) => v > 0)) return Object.assign(r, { real: true, label: 'social imports' });
    if (LIVE) return emptySeries('No social exports imported yet');
    return { dates: days(C.sydneyToday(), N), values: sample(b.id + 'social', N, 60).map(Math.round), real: false, label: 'EXAMPLE trend' };
  }
  function bookingsSeries(b) {
    const w = b.work, list = (w && w.bookings || []).filter((x) => x.status !== 'cancelled');
    if (list.length) { const r = bucket(list, (x) => x.start, () => 1, N, C.addDays(C.sydneyToday(), 6)); if (r) return Object.assign(r, { real: true, label: 'bookings' }); }
    if (LIVE) return emptySeries('No bookings yet');
    return { dates: days(C.sydneyToday(), N), values: sample(b.id + 'bk', N, 2).map(Math.round), real: false, label: 'EXAMPLE trend' };
  }
  function leadsSeries(b) {
    const l = (b.crm && b.crm.leads) || [];
    const r = l.length ? bucket(l, (x) => x.createdAt || x.created, (x) => (x.value || 0), N, C.sydneyToday()) : null;
    if (r && r.values.some((v) => v > 0)) return Object.assign(r, { real: true, label: 'lead values added' });
    if (LIVE) return emptySeries('No leads yet');
    return { dates: days(C.sydneyToday(), N), values: sample(b.id + 'leads', N, 400), real: false, label: 'EXAMPLE trend' };
  }
  function seriesFor(b, kind) {
    switch (kind) {
      case 'sales': return salesSeries(b);
      case 'orders': return ordersSeries(b);
      case 'engagement': return socialSeries(b);
      case 'bookings': return bookingsSeries(b);
      case 'pipeline': case 'leads': return leadsSeries(b);
      default: return LIVE ? emptySeries('No data yet') : { dates: days(C.sydneyToday(), N), values: sample(b.id + kind, N, 5), real: false, label: 'EXAMPLE trend' };
    }
  }
  function trend(values) {
    const h = Math.floor(values.length / 2), a = values.slice(0, h).reduce((x, y) => x + y, 0), b = values.slice(h).reduce((x, y) => x + y, 0);
    if (!a && !b) return { dir: 'flat', pct: 0 };
    if (!a) return { dir: 'up', pct: 100 };
    const p = Math.round(((b - a) / a) * 100);
    return { dir: p > 1 ? 'up' : p < -1 ? 'down' : 'flat', pct: p };
  }
  const dmy = (iso) => C.fmtDate(iso);

  /* ---------- SVG helpers ---------- */
  function linePts(values, w, h, pad) {
    const max = Math.max(1, ...values), min = Math.min(0, ...values), n = values.length;
    return values.map((v, i) => [pad + (i * (w - pad * 2)) / Math.max(1, n - 1), h - pad - ((v - min) / (max - min || 1)) * (h - pad * 2)]);
  }
  const smooth = (pts) => pts.reduce((d, p, i, a) => { if (!i) return 'M' + p[0].toFixed(1) + ' ' + p[1].toFixed(1); const q = a[i - 1], cx = (q[0] + p[0]) / 2; return d + ` C${cx.toFixed(1)} ${q[1].toFixed(1)} ${cx.toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }, '');
  function spark(values) {
    const w = 120, h = 36, pts = linePts(values, w, h, 3), d = smooth(pts), id = uid('sp');
    const area = d + ` L${pts[pts.length - 1][0].toFixed(1)} ${h} L${pts[0][0].toFixed(1)} ${h} Z`;
    const last = pts[pts.length - 1];
    return `<svg class="viz-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="${area}" fill="url(#${id})"/><path class="viz-draw" d="${d}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" pathLength="1"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3" fill="#fff"/></svg>`;
  }
  function areaChart(s, fmt, colA, colB, label) {
    const w = 340, h = 150, pts = linePts(s.values, w, h - 18, 10), d = smooth(pts), id = uid('ar');
    const area = d + ` L${pts[pts.length - 1][0].toFixed(1)} ${h - 18} L${pts[0][0].toFixed(1)} ${h - 18} Z`;
    const total = s.values.reduce((a, v) => a + v, 0), max = Math.max(...s.values);
    const dots = pts.map((p, i) => `<circle class="viz-dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.2"><title>${esc(dmy(s.dates[i]))}: ${esc(fmt(s.values[i]))}</title></circle>`).join('');
    return `<svg class="viz-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}: ${esc(fmt(total))} over ${s.values.length} days to ${esc(dmy(s.dates[s.dates.length - 1]))}, peak ${esc(fmt(max))}">
      <defs><linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colA}" stop-opacity=".42"/><stop offset="1" stop-color="${colB}" stop-opacity="0"/></linearGradient>
      <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${colA}"/><stop offset="1" stop-color="${colB}"/></linearGradient></defs>
      ${[0.25, 0.5, 0.75].map((k) => `<line class="viz-grid" x1="10" x2="${w - 10}" y1="${(10 + k * (h - 38)).toFixed(1)}" y2="${(10 + k * (h - 38)).toFixed(1)}"/>`).join('')}
      <path d="${area}" fill="url(#${id}f)" class="viz-fade"/><path class="viz-draw" d="${d}" fill="none" stroke="url(#${id}s)" stroke-width="3" stroke-linecap="round" pathLength="1"/>
      <g style="--dc:${colB}">${dots}</g>
      <text class="viz-axis" x="10" y="${h - 2}">${esc(dmy(s.dates[0]))}</text><text class="viz-axis" x="${w - 10}" y="${h - 2}" text-anchor="end">${esc(dmy(s.dates[s.dates.length - 1]))}</text></svg>`;
  }
  function columnChart(s, colA, colB, label) {
    const w = 340, h = 150, n = s.values.length, max = Math.max(1, ...s.values), bw = (w - 20) / n, id = uid('cl');
    const bars = s.values.map((v, i) => { const bh = Math.max(2, (v / max) * (h - 34)); const x = 10 + i * bw + bw * 0.16; return `<rect class="viz-col" style="--i:${i}" x="${x.toFixed(1)}" y="${(h - 18 - bh).toFixed(1)}" width="${(bw * 0.68).toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="url(#${id})"><title>${esc(dmy(s.dates[i]))}: ${v}</title></rect>`; }).join('');
    const total = s.values.reduce((a, v) => a + v, 0);
    return `<svg class="viz-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}: ${total} engagements over ${n} days to ${esc(dmy(s.dates[n - 1]))}">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colA}"/><stop offset="1" stop-color="${colB}"/></linearGradient></defs>${bars}
      <text class="viz-axis" x="10" y="${h - 2}">${esc(dmy(s.dates[0]))}</text><text class="viz-axis" x="${w - 10}" y="${h - 2}" text-anchor="end">${esc(dmy(s.dates[n - 1]))}</text></svg>`;
  }
  function ring(pct, colA, colB, label) {
    const r = 42, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0)), id = uid('rg');
    return `<svg class="viz-ring" viewBox="0 0 110 110" role="img" aria-label="${esc(label)}: ${Math.round(p * 100)}%"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colA}"/><stop offset="1" stop-color="${colB}"/></linearGradient></defs>
      <circle cx="55" cy="55" r="${r}" fill="none" class="trk" stroke-width="12"/><circle class="val viz-ring-val" cx="55" cy="55" r="${r}" fill="none" stroke="url(#${id})" stroke-width="12" stroke-linecap="round" transform="rotate(-90 55 55)" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-off="${(c * (1 - p)).toFixed(1)}"/>
      <text x="55" y="62" text-anchor="middle" class="viz-ring-num"><tspan data-count-to="${Math.round(p * 100)}" data-fmt="int">0</tspan>%</text></svg>`;
  }
  const badge = (s) => (s.real ? `<span class="badge info">${esc(s.label)}</span>` : s.empty ? '<span class="badge info">No data yet</span>' : '<span class="badge sample">EXAMPLE</span>');

  /* ---------- the four dashboard charts ---------- */
  const STAGE_COL = { open: ['#6d5cff', '#3d8bff'], won: ['#12b886', '#0ca678'], lost: ['#ff6b6b', '#e03131'] };
  function charts(b) {
    const r = C.report(b.crm), w = b.work;
    const maxV = Math.max(1, ...r.byStage.map((s) => s.count));
    const pipe = r.total ? `<ul class="viz-stages">${r.byStage.map((s, i) => { const c = STAGE_COL[s.kind] || STAGE_COL.open; return `<li style="--i:${i}"><div class="viz-stage-l"><span>${esc(s.name)}</span><span class="viz-num">${s.count} · ${esc(aud(s.value))}</span></div><div class="viz-stage-trk"><span class="viz-stage-fill" style="--a:${c[0]};--b:${c[1]};--w:${Math.max(4, Math.round((s.count / maxV) * 100))}%"></span></div></li>`; }).join('')}</ul>`
      : (window.HubArt ? HubArt.empty('chart', 'No leads in the pipeline yet', 'Add your first lead and watch this fill up.', '<button type="button" class="btn primary sm" data-ux="quick-lead">Add a lead</button>') : '');
    const ss = salesSeries(b), so = socialSeries(b);
    const sTot = ss.values.reduce((a, v) => a + v, 0), oTot = so.values.reduce((a, v) => a + v, 0), sT = trend(ss.values), oT = trend(so.values);
    const items = (w ? w.boards : []).reduce((a, bd) => a.concat(bd.items.map((it) => W.isDone(bd, it))), []);
    const done = items.filter(Boolean).length + b.crm.tasks.filter((t) => t.done).length, all = items.length + b.crm.tasks.length;
    const st = window.HubUX ? HubUX.streak(b.id) : { week: [] }, wmax = Math.max(1, ...st.week.map((x) => x.n));
    const week = `<div class="viz-week" aria-label="Completed per day, last 7 days">${st.week.map((x, i) => `<div class="viz-wd" style="--i:${i}"><span class="viz-wbar${x.n ? ' on' : ''}" style="--h:${Math.max(6, Math.round((x.n / wmax) * 100))}%"></span><span class="viz-wl" title="${esc(dmy(x.d))}: ${x.n}">${'MTWTFSS'[W.isoDow(x.d) - 1]}</span></div>`).join('')}</div>`;
    const tr = (t) => `<span class="viz-trend ${t.dir}">${t.dir === 'up' ? '▲' : t.dir === 'down' ? '▼' : '■'} ${Math.abs(t.pct)}%<span class="sr-only"> ${t.dir === 'up' ? 'up' : t.dir === 'down' ? 'down' : 'flat'} on the previous week</span></span>`;
    return `<div class="viz-charts" id="viz-charts">
      <section class="card viz-card" id="viz-pipeline"><div class="viz-h"><h3 class="card-title">Pipeline by stage</h3><span class="badge info">${r.open} open</span></div>
        <p class="viz-big">${esc(aud(r.pipeline))} <span class="viz-sub">open · weighted ${esc(aud(r.weighted))}</span></p>${pipe}</section>
      <section class="card viz-card" id="viz-sales"><div class="viz-h"><h3 class="card-title">Sales over time</h3>${badge(ss)}</div>
        <p class="viz-big">${esc(aud(Math.round(sTot * 100) / 100))} ${tr(sT)} <span class="viz-sub">last ${N} days</span></p>${areaChart(ss, (v) => aud(v), '#6d5cff', '#ff5ca8', 'Sales over time')}</section>
      <section class="card viz-card" id="viz-social"><div class="viz-h"><h3 class="card-title">Social engagement</h3>${badge(so)}</div>
        <p class="viz-big">${Math.round(oTot).toLocaleString('en-AU')} ${tr(oT)} <span class="viz-sub">engagements · ${N} days</span></p>${columnChart(so, '#ff5ca8', '#9b5cff', 'Social engagement')}</section>
      <section class="card viz-card" id="viz-tasks"><div class="viz-h"><h3 class="card-title">Task completion</h3><span class="badge info">${done}/${all} done</span></div>
        <div class="viz-tasks">${ring(all ? done / all : 0, '#12b886', '#3d8bff', 'Tasks and follow-ups completed')}${week}</div>
        <p class="small muted">Board items and follow-ups · ${st.weekTotal || 0} completed this week</p></section>
    </div>`;
  }

  /* ---------- stat cards: sparkline, trend chip, animated counter ---------- */
  function animateNumber(el) {
    const txt = el.textContent, m = txt.match(/-?[\d,]*\d(\.\d+)?/);
    if (!m || reduced()) return;
    const to = parseFloat(m[0].replace(/,/g, '')); if (!to) return;
    const dec = m[1] ? m[1].length - 1 : 0, pre = txt.slice(0, m.index), post = txt.slice(m.index + m[0].length), comma = m[0].includes(',');
    const f = (v) => { const s = v.toFixed(dec); return comma ? Number(s).toLocaleString('en-AU', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : s; };
    const t0 = performance.now(), dur = 800;
    el.setAttribute('data-anim', '1');
    (function step(t) { if (!el.isConnected) return; const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = k < 1 ? pre + f(to * e) + post : txt; if (k < 1) requestAnimationFrame(step); else el.removeAttribute('data-anim'); })(t0);
  }
  function enrichStats(main) {
    const b = A.biz();
    $$('.grid-stats .stat[data-kind]:not([data-viz])', main).forEach((st, i) => {
      st.setAttribute('data-viz', '1'); st.style.setProperty('--i', i);
      const s = seriesFor(b, st.getAttribute('data-kind')), t = trend(s.values);
      const chip = document.createElement('div'); chip.className = 'viz-stat-foot';
      chip.innerHTML = `${spark(s.values)}<span class="viz-trend ${t.dir}" title="Last 7 days vs the 7 before · ${esc(s.label)}">${t.dir === 'up' ? '▲' : t.dir === 'down' ? '▼' : '■'} ${Math.abs(t.pct)}%<span class="sr-only"> ${t.dir} on the previous week (${esc(s.label)})</span></span>`;
      st.appendChild(chip);
      const v = $('.value', st); if (v) animateNumber(v);
    });
  }

  /* ---------- hero: per-view colour + date line ---------- */
  function heroDate() { const t = C.sydneyToday(); return DOWS[W.isoDow(t) - 1] + ' ' + C.fmtDate(t); }

  /* ---------- bottom nav: sliding indicator, More + quick-add sheets ---------- */
  const SHEET_NAV = ['social', 'calendar', 'boards', 'bookings', 'followups', 'customers', 'marketing', 'reports', 'products', 'sales', 'payments', 'chat', 'website', 'ai', 'integrations', 'account'];
  const LABEL = { social: 'Social', calendar: 'Calendar', boards: 'Boards', bookings: 'Bookings', followups: 'Follow-ups', customers: 'Customers', marketing: 'Marketing', reports: 'Reports', products: 'Products', sales: 'Sales', payments: 'Payments', chat: 'Team chat', website: 'Website', ai: 'AI team', integrations: 'Integrations', account: 'Settings' };
  function buildSheets() {
    if ($('#more-sheet')) return;
    const mk = (id, label, inner) => { const d = document.createElement('div'); d.className = 'sheet'; d.id = id; d.hidden = true; d.innerHTML = `<div class="sheet-bg" data-sheet-close></div><div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${label}"><div class="sheet-grab" aria-hidden="true"></div><div class="sheet-head"><h2>${label}</h2><button type="button" class="sheet-x" data-sheet-close aria-label="Close">✕</button></div>${inner}</div>`; document.body.appendChild(d); };
    mk('more-sheet', 'More', `<div class="sheet-grid">${SHEET_NAV.map((k) => `<button type="button" class="nav-btn" data-nav="${k}"><span class="nav-ico">•</span> ${LABEL[k]}</button>`).join('')}</div>`);
    const I = window.HubUX ? HubUX.icon : () => '';
    mk('quick-sheet', 'Quick add', `<div class="sheet-grid quick">${[['mytasks', 'quick-task', 'New task'], ['leads', 'quick-lead', 'New lead'], ['followups', 'quick-fu', 'New follow-up'], ['bookings', 'quick-booking', 'New booking']].map(([k, a, l]) => `<button type="button" class="ux-quick" data-ux="${a}">${I(k)}<span>${l}</span></button>`).join('')}</div>`);
  }
  let lastFocus = null;
  function openSheet(id, opener) {
    closeSheets(true); const sh = $('#' + id); if (!sh) return;
    lastFocus = opener || document.activeElement; sh.hidden = false; requestAnimationFrame(() => sh.classList.add('open'));
    if (opener) opener.setAttribute('aria-expanded', 'true');
    const f = $('.sheet-grid button', sh); if (f) f.focus();
  }
  function closeSheets(quiet) {
    $$('.sheet').forEach((sh) => { if (sh.hidden) return; sh.classList.remove('open'); sh.hidden = true; });
    $$('#bn-more, #bn-add').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    if (!quiet && lastFocus && lastFocus.focus && lastFocus.isConnected) lastFocus.focus();
    lastFocus = null;
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('#bn-more, #bn-add, [data-sheet-close], .sheet button');
    if (!t) return;
    if (t.id === 'bn-more') { e.preventDefault(); $('#more-sheet').hidden ? openSheet('more-sheet', t) : closeSheets(); return; }
    if (t.id === 'bn-add') { e.preventDefault(); $('#quick-sheet').hidden ? openSheet('quick-sheet', t) : closeSheets(); return; }
    if (t.hasAttribute('data-sheet-close')) { closeSheets(); return; }
    setTimeout(() => closeSheets(true), 0); // nav / quick-add buttons run their own handlers first
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $$('.sheet').some((s) => !s.hidden)) { e.stopPropagation(); closeSheets(); } }, true);
  function placeIndicator() {
    const nav = $('.bottom-nav'), ind = $('.bn-ind', nav || document); if (!nav || !ind) return;
    const v = A.state.view, more = $('#bn-more');
    let on = $(`.bottom-nav .nav-btn[data-nav="${v}"]`);
    if (more) more.classList.toggle('on', !on && SHEET_NAV.includes(v));
    if (!on && more && more.classList.contains('on')) on = more;
    if (!on || !on.offsetWidth) { ind.style.opacity = '0'; return; }
    const nr = nav.getBoundingClientRect(), r = on.getBoundingClientRect();
    ind.style.opacity = '1'; ind.style.width = r.width + 'px'; ind.style.transform = `translateX(${(r.left - nr.left).toFixed(1)}px)`;
  }
  addEventListener('resize', placeIndicator);

  /* ---------- ripple + press feedback ---------- */
  document.addEventListener('pointerdown', (e) => {
    if (reduced() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = e.target.closest && e.target.closest('.btn, .nav-btn, .ux-quick, .bn-add, .stat, .viz-card, .soc-tab, .bp-opt');
    if (!el || el.disabled) return;
    /* the ripple sits in its own clipping layer, so the element's overflow (and flex sizing) never changes */
    const r = el.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2, wrap = document.createElement('span'), sp = document.createElement('span');
    wrap.className = 'hub-rip-wrap'; wrap.setAttribute('aria-hidden', 'true'); sp.className = 'hub-ripple';
    sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    if (getComputedStyle(el).position === 'static') el.classList.add('has-ripple');
    wrap.appendChild(sp); el.appendChild(wrap); setTimeout(() => wrap.remove(), 650);
  }, { passive: true });

  /* ---------- completion moments: burst + check, celebratory toast ---------- */
  const KIND_TXT = { task: 'Task done!', followup: 'Follow-up done!', won: 'Lead won!', booking: 'Booked!' };
  let pending = null;
  function burst(kind) {
    let el = $('#ux-burst');
    if (!el) { el = document.createElement('div'); el.id = 'ux-burst'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
    const rays = Array.from({ length: 12 }, (_, i) => `<span class="ray" style="--a:${i * 30}deg;--c:${['#6d5cff', '#ff5ca8', '#ffb020', '#12b886', '#3d8bff', '#ff6b3d'][i % 6]}"></span>`).join('');
    el.className = 'k-' + kind;
    el.innerHTML = `<div class="burst-core">${rays}<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg><b>${KIND_TXT[kind] || 'Nice!'}</b></div>`;
    el.classList.add('go'); clearTimeout(el._t); el._t = setTimeout(() => { el.classList.remove('go'); el.innerHTML = ''; }, 1200);
  }
  const markToast = () => {
    if (!pending || Date.now() - pending.at > 1500) return;
    const t = $('#toast-stack .toast'); if (!t || t.classList.contains('celebrate')) return;
    t.classList.add('celebrate'); t.setAttribute('data-kind', pending.kind); pending = null;
  };
  new MutationObserver(() => {
    const v = doc.getAttribute('data-celebrated'); if (!v) return;
    const [kind, mode] = v.split(':'); pending = { kind, at: Date.now() };
    if (mode === 'confetti' && !reduced()) burst(kind);
    setTimeout(markToast, 0); setTimeout(markToast, 120);
  }).observe(doc, { attributes: true, attributeFilter: ['data-celebrated'] });
  const watchToasts = () => { const ts = $('#toast-stack'); if (ts && !ts._viz) { ts._viz = 1; new MutationObserver(markToast).observe(ts, { childList: true }); } };
  /* a booking created from the form or the booking-page preview celebrates too (seeded EXAMPLE bookings do not) */
  const origCreate = W.createBooking;
  W.createBooking = function (w, f) { const r = origCreate.apply(this, arguments); if (r && r.ok && !(f && f.example) && window.HubUX) HubUX.celebrate('booking'); return r; };

  /* ---------- after every render ---------- */
  function afterRender() {
    const main = $('#main'); if (!main) return;
    main.setAttribute('data-view', A.state.view || 'dashboard');
    doc.setAttribute('data-view', A.state.view || 'dashboard');
    enrichStats(main);
    const hd = $('#ux-hello-date', main); if (hd) hd.textContent = heroDate();
    const cg = $('.contact-grid > .card:first-child', main), h2 = $('.view-head h2', main);
    if (cg && h2 && !$('.hub-avatar', cg)) { const ini = h2.textContent.trim().split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase(); const av = document.createElement('div'); av.className = 'hub-avatar'; av.setAttribute('aria-hidden', 'true'); av.textContent = ini || '•'; cg.insertBefore(av, cg.firstChild); }
    buildSheets(); watchToasts();
    requestAnimationFrame(placeIndicator);
  }
  new MutationObserver(afterRender).observe($('#main'), { childList: true });

  window.HubViz = { charts, spark, sample, trend, seriesFor, heroDate, placeIndicator, openSheet, closeSheets, burst };
})();
