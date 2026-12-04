/* Autoprod Hub — Bypau Growth view (ube-cake upsell): seven features computed at runtime from the Bypau data
   in this browser. Drafts only: copy and export, no send. Pipeline stages are kept locally (aphub:bypau-growth). */
(function (root) {
  'use strict';
  const A = root.HubApp, HS = root.HubStore, G = root.HubGrowth;
  if (!A || !G) return;
  const BIZ = 'biz_bypau';
  const KEY = 'bypau-growth'; // aphub:bypau-growth { stages: {saleId: stage}, approved: {draftId: true} }
  const esc = A.esc;
  const TABS = [
    ['snapshot', 'Weekly snapshot'], ['winback', 'Win-back'], ['stock', 'Stock planning'], ['pipeline', 'Order pipeline'],
    ['reminders', 'Reminders'], ['reviews', 'Review requests'], ['posts', 'Post ideas'],
  ];
  const ui = { tab: 'snapshot', weekOffset: 0, ubeOnly: true, seg: 'a', showAll: false };
  const state = () => Object.assign({ stages: {}, approved: {} }, HS ? HS.getJSON(KEY, {}) : {});
  const saveState = (s) => HS && HS.setJSON(KEY, s);
  const dmy = G.dmy, money = G.money;
  const APPROVAL = "Needs Gerard's approval";

  function bypau() { return (A.BUSINESSES || []).find((b) => b.id === BIZ); }
  function signedIn() {
    try { const s = HS.getJSON('bypau-auth', null); return !!(s && s.access_token); } catch (e) { return false; }
  }
  function cloudMeta() { try { return HS.getJSON('bypau_cloud', {}) || {}; } catch (e) { return {}; } }
  function samplesMode() { return !!(HS && HS.samples); }

  function dataState() {
    const b = bypau();
    const n = G.normalise(b || {});
    const synced = !!cloudMeta().lastSyncAt || n.syncedCount > 0;
    const example = n.orders.length > 0 && n.orders.every((o) => /^example/i.test(o.id || ''));
    return { b, orders: n.orders.length, synced, signedIn: signedIn(), example };
  }

  /* ---------- nav ---------- */
  function ensureNav() {
    const salesBtn = document.querySelector('.sidebar [data-nav=sales]');
    if (salesBtn && !document.querySelector('.sidebar [data-nav=growth]')) {
      const after = document.querySelector('.sidebar [data-nav=payments]') || salesBtn;
      after.insertAdjacentHTML('afterend', '<button type="button" class="nav-btn" data-nav="growth"><span class="nav-ico">↗</span> Growth</button>');
    }
    const grid = document.querySelector('#more-sheet .sheet-grid');
    if (grid && !grid.querySelector('[data-nav=growth]')) {
      const anchor = grid.querySelector('[data-nav=payments]') || grid.querySelector('[data-nav=sales]');
      const html = '<button type="button" class="nav-btn" data-nav="growth"><span class="nav-ico">•</span> Growth</button>';
      if (anchor) anchor.insertAdjacentHTML('afterend', html); else grid.insertAdjacentHTML('beforeend', html);
    }
  }

  /* ---------- small helpers ---------- */
  const approvalBadge = () => `<span class="gr-approval">${APPROVAL}</span>`;
  function draftBlock(id, text, approved) {
    return `<div class="gr-draft" id="gr-draft-${esc(id)}">${esc(text)}</div>
      <div class="gr-actions">
        <button type="button" class="btn sm" data-gr="copy" data-id="${esc(id)}">Copy draft</button>
        <label class="small"><input type="checkbox" data-gr="approved" data-id="${esc(id)}" ${approved ? 'checked' : ''}> Mark as approved by Gerard</label>
        ${approved ? '<span class="badge ok">Approved</span>' : approvalBadge()}
      </div>`;
  }
  function delta(cur, prev, unit) {
    const d = cur - prev;
    if (Math.abs(d) < 0.005) return `<span class="delta flat">same as ${ui.cmpLabel || 'previous week'}</span>`;
    const sign = d > 0 ? '+' : '−';
    const v = unit === 'money' ? money(Math.abs(d)) : Math.abs(d);
    return `<span class="delta ${d > 0 ? 'up' : 'down'}">${sign}${v} vs ${ui.cmpLabel || 'previous week'}</span>`;
  }
  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  }
  const csvCell = (v) => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

  /* ---------- empty states ---------- */
  function emptyState(ds) {
    const b = A.biz();
    if (!b || b.id !== BIZ) {
      return `<div class="gr-empty" id="gr-empty"><h3>Growth is for Bypau</h3><p>The ube-cake growth features use Bypau's synced Square data.</p><button type="button" class="btn primary" data-gr="switch-bypau">Switch to Bypau</button></div>`;
    }
    if (!ds.signedIn) {
      return `<div class="gr-empty" id="gr-empty"><h3>Sign in to see Bypau growth</h3><p>These features are worked out from Bypau's synced orders. Sign in as the owner on <strong>Integrations</strong>, then press <strong>Sync now</strong>.</p><button type="button" class="btn primary" data-nav="integrations">Open Integrations</button></div>`;
    }
    if (!ds.synced) {
      return `<div class="gr-empty" id="gr-empty"><h3>Not synced yet</h3><p>You're signed in, but Bypau data hasn't been pulled into this browser. Press <strong>Sync now</strong> on <strong>Integrations</strong>.</p><button type="button" class="btn primary" data-nav="integrations">Open Integrations</button></div>`;
    }
    if (!ds.orders) {
      return `<div class="gr-empty" id="gr-empty"><h3>No Bypau orders in this browser</h3><p>The last sync didn't bring in any orders. Press <strong>Sync now</strong> again on Integrations.</p><button type="button" class="btn primary" data-nav="integrations">Open Integrations</button></div>`;
    }
    return '';
  }

  /* ---------- 1. weekly snapshot ---------- */
  function snapshotView(r) {
    const s = r.snapshot;
    const range = `${G.dmyDow(s.from)} – ${G.dmyDow(s.to)}`;
    ui.cmpLabel = s.len === 7 ? 'previous week' : `the same ${s.len} days of the previous week`;
    const title = s.partial ? `This week so far (${s.len} day${s.len === 1 ? '' : 's'})` : 'Week';
    const f = G.BASELINE.festive;
    const cards = s.cakes.map((c) => `<div class="card gr-ube" data-gr-cake="${c.key}">
        <h3 class="card-title">${esc(c.label)}</h3>
        <div class="grid-stats">
          <div class="stat"><p class="label">Units</p><p class="value" data-gr-units>${c.units}</p><p class="delta">${delta(c.units, c.prevUnits)}</p></div>
          <div class="stat"><p class="label">Revenue (line totals)</p><p class="value">${money(c.revenue)}</p><p class="delta">${delta(c.revenue, c.prevRevenue, 'money')}</p></div>
          <div class="stat"><p class="label">${s.len === 7 ? 'Previous week' : 'Previous week (same days)'}</p><p class="value">${c.prevUnits}</p><p class="delta flat">${money(c.prevRevenue)} · ${dmy(s.prevFrom)}–${dmy(s.prevTo)}</p></div>
          <div class="stat"><p class="label">${s.len === 7 ? 'Same week last year' : 'Same days last year'}</p><p class="value">${c.lyUnits}</p><p class="delta flat">${money(c.lyRevenue)} · ${dmy(s.lyFrom)}–${dmy(s.lyTo)}</p></div>
        </div>
        <p style="margin:10px 0 0">${c.flags.length ? c.flags.map((x) => `<span class="gr-flag" data-gr-flag="${x.kind}">⚑ ${esc(x.text)}</span>`).join('') : '<span class="gr-ok">✓ Not behind last year' + (s.festive.active ? ' or the festive run-rate' : '') + '</span>'}</p>
        ${!s.festive.active ? `<p class="gr-muted">Festive run-rate check applies inside the festive window (from ${dmy(s.festive.from)}): ${c.festiveWeeklyUnits.toFixed(1)} units/week (Dec 2025 festive window ${f.label}: ${c.key === 'leche' ? f.lecheUnits : f.macaUnits} units).</p>` : ''}
      </div>`).join('');
    return `<p class="gr-angle">Ube-cake angle: every Monday snapshot shows units and revenue for <strong>both</strong> ube cakes against the previous week, and flags either cake if it is behind the same week last year or behind the Dec 2025 festive weekly run-rate.</p>
      <div class="gr-tools">
        <button type="button" class="btn sm" data-gr="week" data-off="${ui.weekOffset - 1}">‹ Earlier week</button>
        <strong id="gr-snap-range">${esc(title)}: ${esc(range)}</strong>
        <button type="button" class="btn sm" data-gr="week" data-off="${Math.min(0, ui.weekOffset + 1)}" ${ui.weekOffset >= 0 ? 'disabled' : ''}>Later week ›</button>
      </div>
      <p class="gr-muted">${s.isMonday && ui.weekOffset === 0 ? 'Monday snapshot: covers the week that just ended.' : (s.partial ? 'Week to date, compared with the same number of days of the previous week and of the same week last year.' : 'Full Monday–Sunday week.')} Weeks are counted by pickup date when recorded, otherwise order date (Sydney time). Only completed orders count.</p>
      <div class="gr-two">${cards}</div>
      <p class="gr-muted">Baseline from the sales analysis (${G.BASELINE.prepared}): ${G.BASELINE.orders} completed orders, ${money(G.BASELINE.revenue)} (${G.BASELINE.from}–${G.BASELINE.to}); Ube Leche Flan ${G.BASELINE.leche.units} units / ${money(G.BASELINE.leche.revenue)}; Ube Macapuno ${G.BASELINE.maca.units} units / ${money(G.BASELINE.maca.revenue)}.</p>`;
  }

  /* ---------- 2. win-back ---------- */
  function winbackView(r, st) {
    const w = r.winback;
    const list = ui.seg === 'a' ? w.a : w.b;
    const shown = ui.showAll ? list : list.slice(0, 10);
    const tabs = `<div class="soc-tabs" role="tablist">
        <button type="button" role="tab" class="soc-tab ${ui.seg === 'a' ? 'on' : ''}" data-gr="seg" data-seg="a">A · Lapsed ube-cake buyers <span class="count" id="gr-seg-a-count">${w.a.length}</span></button>
        <button type="button" role="tab" class="soc-tab ${ui.seg === 'b' ? 'on' : ''}" data-gr="seg" data-seg="b">B · Related-item / slice buyers <span class="count" id="gr-seg-b-count">${w.b.length}</span></button>
      </div>`;
    const desc = ui.seg === 'a'
      ? `Buyers of either whole ube cake whose last completed order (anything) was on or before ${dmy(w.lapsedBefore)} (60+ days ago).`
      : 'Customers who bought a slice, stall item or other cake, but have never ordered a whole Ube Leche Flan or Ube Macapuno cake. Slice buyers are listed first.';
    const people = shown.map((p, i) => {
      const id = 'wb-' + ui.seg + '-' + i;
      const meta = ui.seg === 'a'
        ? `${esc(p.cakes.join(' + '))} · last order ${dmy(p.lastOrder)} (${p.daysSince} days ago)`
        : `${p.slice ? '<span class="gr-tag">Slice buyer</span>' : ''}${esc(p.related.join(', '))}${p.lastOrder ? ' · last order ' + dmy(p.lastOrder) : ''}`;
      return `<div class="gr-person" data-gr-person="${ui.seg}">
        <h4>${esc(p.firstName)}</h4><p class="gr-muted" style="margin:0">${meta}</p>
        ${draftBlock(id, p.draft, !!st.approved[draftKey(ui.seg, p.key)])}
      </div>`;
    }).join('');
    return `<p class="gr-angle">Ube-cake angle: two saved segments for the two ube cakes. Drafts name the specific cake and the current pre-order cutoff (${esc(w.cutoff.text)}). Nothing is sent from the Hub — copy or export only, and only after Gerard approves.</p>
      ${tabs}<p class="gr-muted">${desc}</p>
      <div class="gr-tools">
        <button type="button" class="btn sm" data-gr="export-winback">Export segment ${ui.seg.toUpperCase()} drafts (CSV)</button>
        ${list.length > 10 ? `<button type="button" class="btn sm" data-gr="toggle-all">${ui.showAll ? 'Show first 10' : 'Show all ' + list.length}</button>` : ''}
        ${approvalBadge()} <span class="gr-muted">No send button: the Hub cannot send messages.</span>
      </div>
      ${people || '<p class="gr-muted">No customers in this segment from the synced data.</p>'}
      ${w.guestUbeOrders ? `<p class="gr-muted">${w.guestUbeOrders} completed ube-cake order${w.guestUbeOrders === 1 ? '' : 's'} had no linked customer (guest checkout) and can't be listed here.</p>` : ''}`;
  }
  const draftKey = (seg, key) => seg + ':' + key;

  /* ---------- 3. stock planning ---------- */
  function stockView(r) {
    const s = r.stock;
    const fw = s.festive;
    const aff = Object.keys(s.affinity).sort((a, b) => s.affinity[b] - s.affinity[a]).map((k) => `${esc(G.COMPANIONS.find((c) => c.key === k).label)} (${s.affinity[k]})`);
    return `<p class="gr-angle">Ube-cake angle: the bake plan is biased toward the Ube Leche Flan and Ube Macapuno cakes and their companions (Delivery, Sansrival Yema-Polvoron, Brazo de Mercedes, Yema Cake, Mango Bravo) through the Christmas window${fw.active ? '' : ' (opens ' + dmy(fw.from) + ')'}.</p>
      <div class="card gr-ube"><h3 class="card-title">Suggested bake plan · ${fw.active ? 'rest of the festive window' : 'until the end of the next festive window'} (to ${dmy(s.horizonEnd)}, ${s.horizonDays} days)</h3>
        <div class="table-wrap"><table class="data gr-stack" id="gr-stock-table"><thead><tr><th>Item</th><th class="num">Last 28 days (units)</th><th class="num">Festive ${G.BASELINE.festive.label} (units)</th><th class="num">Suggested to bake</th></tr></thead><tbody>${s.rows.map((t) => `<tr class="${t.ube ? 'gr-focus' : ''}">
        <td data-label="Item">${esc(t.name)} ${t.bias ? `<span class="gr-tag">${t.bias}</span>` : ''}</td>
        <td class="num" data-label="Last 28 days (units)">${t.recent}</td>
        <td class="num" data-label="Festive ${G.BASELINE.festive.label} (units)">${t.festiveLy}</td>
        <td class="num" data-label="Suggested to bake"><strong>${s.horizonDays ? t.suggested : '—'}</strong></td>
      </tr>`).join('') || '<tr><td colspan="4" class="gr-muted">No completed sales found.</td></tr>'}</tbody></table></div>
        <p class="gr-muted">Suggested = the higher of the recent weekly pace and last festive window's weekly pace, scaled to the days left. Focus cakes and companions never go below last festive window's pace. A planning guide only — nothing is ordered or changed.</p>
      </div>
      <div class="card"><h3 class="card-title">Companions bought on the same order as an ube cake</h3><p>${aff.length ? aff.join(' · ') : '<span class="gr-muted">None found in the synced orders yet.</span>'}</p></div>`;
  }

  /* ---------- 4. pipeline ---------- */
  const LANE_COLOURS = { new: '#0ea5e9', baking: '#f59e0b', ready: '#22c55e', collected: '#64748b' };
  function pipelineView(r) {
    const p = r.pipeline;
    const cards = p.cards.filter((c) => !ui.ubeOnly || c.hasUbe);
    const lanes = G.STAGES.map(([k, label]) => {
      const list = cards.filter((c) => c.stage === k);
      return `<div class="gr-lane" style="--lc:${LANE_COLOURS[k]}" data-gr-lane="${k}"><h3>${label} <span class="count">${list.length}</span></h3>
        ${list.map((c) => `<div class="gr-card ${c.hasUbe ? 'ube' : ''}" data-gr-card>
            <div><strong>${c.pickup ? dmy(c.pickup) : 'Pickup date not recorded'}</strong> · ${esc(c.firstName)}</div>
            <div>${c.ube.leche ? `<span class="gr-tag">Ube Leche Flan ×${c.ube.leche}</span>` : ''}${c.ube.maca ? `<span class="gr-tag">Ube Macapuno ×${c.ube.maca}</span>` : ''}</div>
            <div class="gr-muted">${esc(c.items.join(', '))}</div>
            <select aria-label="Stage" data-gr="stage" data-id="${esc(c.id)}">${G.STAGES.map(([sk, sl]) => `<option value="${sk}" ${sk === c.stage ? 'selected' : ''}>${sl}</option>`).join('')}</select>
          </div>`).join('') || '<p class="gr-muted">None</p>'}
      </div>`;
    }).join('');
    const maxLoad = Math.max(1, ...p.days.map((d) => d.leche + d.maca));
    const load = p.days.map((d) => `<div class="gr-load" data-gr-load-day="${d.day}"><span>${G.dmyDow(d.day)}${d.leadOk ? '' : ' *'}</span>
        <span class="gr-bar" title="Ube Leche Flan ${d.leche}, Ube Macapuno ${d.maca}"><span class="l" style="width:${d.leche / maxLoad * 100}%"></span><span class="m" style="width:${d.maca / maxLoad * 100}%"></span></span>
        <span>${d.leche} LF · ${d.maca} M</span></div>`).join('');
    const weekly = `<div class="table-wrap"><table class="data gr-stack" id="gr-load-weeks"><thead><tr><th>Week (Mon–Sun)</th><th class="num">Ube Leche Flan</th><th class="num">Ube Macapuno</th></tr></thead><tbody>${p.weeks.map((w) => `<tr><td data-label="Week (Mon–Sun)">${dmy(w.from)}–${dmy(w.to)}</td><td class="num" data-label="Ube Leche Flan">${w.leche}</td><td class="num" data-label="Ube Macapuno">${w.maca}</td></tr>`).join('')}</tbody></table></div>`;
    return `<p class="gr-angle">Ube-cake angle: pre-orders of the two ube cakes are tagged, with an ube bake-load view for the baker covering the next 5+ days through the end of the festive window (${dmy(p.end)}).</p>
      <div class="gr-tools">
        <label><input type="checkbox" data-gr="ube-only" ${ui.ubeOnly ? 'checked' : ''}> Ube cakes only</label>
        <span class="gr-muted">Stages are kept in this browser only and are never written to Square.</span>
      </div>
      <div class="gr-board" id="gr-board">${lanes}</div>
      <div class="card gr-ube" id="gr-bakeload"><h3 class="card-title">Ube bake load for the baker · today to ${dmy(p.end)}</h3>
        <p class="gr-muted"><span class="gr-tag">LF</span> Ube Leche Flan cake · <span class="gr-tag" style="background:#ede9fe">M</span> Ube Macapuno cake. Total still to bake: <strong>${p.totals.leche}</strong> Ube Leche Flan, <strong>${p.totals.maca}</strong> Ube Macapuno.${p.undated ? ` ${p.undated} open ube pre-order${p.undated === 1 ? '' : 's'} without a pickup date ${p.undated === 1 ? 'is' : 'are'} not placed on a day.` : ''}</p>
        <h4 class="sub-h">By week</h4>${weekly}
        <h4 class="sub-h">Days with ube pre-orders</h4>
        ${load || '<p class="gr-muted">No ube-cake pre-orders with a pickup date from today to the end of the festive window.</p>'}
        <p class="gr-muted">* Fewer than 5 days away: new orders can't be taken for these days (5+ days' notice).</p>
      </div>`;
  }

  /* ---------- 5. reminders ---------- */
  function remindersView(r, st) {
    const list = r.reminders;
    const items = list.map((x, i) => `<div class="gr-person" data-gr-reminder>
        <h4>${esc(x.firstName)} · ${dmy(x.next)} <span class="gr-muted">(in ${x.inDays} day${x.inDays === 1 ? '' : 's'})</span> ${x.due ? '<span class="gr-flag">Remind now (~3 weeks ahead)</span>' : ''}</h4>
        <p class="gr-muted" style="margin:0">${esc(x.reason)} · suggested pre-order: <strong>${esc(G.CAKE[x.cake].label)}</strong> · add-on: ${esc(G.CAKE[x.other].label)} · order by ${dmy(x.orderBy)}</p>
        ${draftBlock('rem-' + i, x.draft, !!st.approved['rem:' + x.key + ':' + x.next])}
      </div>`).join('');
    return `<p class="gr-angle">Ube-cake angle: if a past ube-cake order recurs around the same date (same customer, different years) or a note mentions a birthday or anniversary, remind about 3 weeks ahead with that cake as the suggested pre-order and the other ube cake as the add-on.</p>
      <p class="gr-muted">Showing dates in the next 6 weeks. Drafts are for approval only; nothing is sent.</p>
      ${items || '<p class="gr-muted">No repeat ube-cake dates or birthday / anniversary notes found in the next 6 weeks.</p>'}`;
  }

  /* ---------- 6. reviews ---------- */
  function reviewsView(r, st) {
    const list = r.reviews;
    const items = list.map((x, i) => `<div class="gr-person" data-gr-review>
        <h4>${esc(x.firstName)}${x.guest ? ' (guest checkout)' : ''} · ${esc(x.cake)}</h4>
        <p class="gr-muted" style="margin:0">${x.usedPickupDate ? 'Pickup' : 'Order'} ${dmy(x.picked)} · thank-you due ${dmy(x.ask)}${x.dueToday ? ' <span class="gr-ok">today</span>' : ''}</p>
        ${draftBlock('rev-' + i, x.draft, !!st.approved['rev:' + x.id])}
      </div>`).join('');
    return `<p class="gr-angle">Ube-cake angle: day-after-pickup thank-you drafts for the two ube cakes name the cake and invite a photo for Google or Instagram (${G.INSTAGRAM}).</p>
      <p class="gr-muted">Ube-cake orders collected in the last 7 days (by pickup date when recorded, otherwise order date). Copy only — nothing is sent without Gerard's approval.</p>
      ${items || '<p class="gr-muted">No ube-cake pickups in the last 7 days.</p>'}`;
  }

  /* ---------- 7. post ideas ---------- */
  function postsView(r, st) {
    const p = r.posts;
    const items = p.ideas.map((x, i) => `<div class="gr-person" data-gr-post>
        <h4>${esc(x.title)}</h4><p class="gr-muted" style="margin:0">Why: ${esc(x.why)}</p>
        ${draftBlock('post-' + i, x.caption, !!st.approved['post:' + i + ':' + p.snapshot.from])}
      </div>`).join('');
    return `<p class="gr-angle">Ube-cake angle: weekly post ideas from real sales, biased toward whichever ube cake sold, its companions and the holiday window. Drafts only — never auto-posted.</p>
      <p class="gr-muted">${esc(p.soldLine.replace('Last week', p.snapshot.partial ? 'This week so far' : 'Snapshot week'))}</p>${items}`;
  }

  /* ---------- view ---------- */
  function viewGrowth() {
    ensureNav();
    const ds = dataState();
    const badge = ds.example ? '<span class="badge sample" id="gr-example">EXAMPLE data</span>' : '<span class="badge info">Bypau · drafts only</span>';
    const head = A.head('Growth', 'Bypau · ube-cake upsell: Ube Leche Flan cake and Ube Macapuno cake', badge);
    const empty = emptyState(ds);
    if (empty) return `<div id="growth-root">${A.head('Growth', 'Bypau · ube-cake upsell: Ube Leche Flan cake and Ube Macapuno cake', '<span class="badge info">Bypau · drafts only</span>')}${empty}</div>`;
    const st = state();
    const r = G.analyse(ds.b, { weekOffset: ui.weekOffset, stages: st.stages });
    const tabs = `<div class="gr-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" class="gr-tab ${ui.tab === k ? 'on' : ''}" aria-selected="${ui.tab === k}" data-gr="tab" data-tab="${k}">${l}</button>`).join('')}</div>`;
    const body = ui.tab === 'winback' ? winbackView(r, st) : ui.tab === 'stock' ? stockView(r) : ui.tab === 'pipeline' ? pipelineView(r)
      : ui.tab === 'reminders' ? remindersView(r, st) : ui.tab === 'reviews' ? reviewsView(r, st) : ui.tab === 'posts' ? postsView(r, st) : snapshotView(r);
    const m = cloudMeta();
    const foot = `<p class="gr-muted" id="gr-source">${ds.example ? 'EXAMPLE data for testing — not real customers. ' : ''}Worked out in this browser from ${r.ordersTotal} Bypau order${r.ordersTotal === 1 ? '' : 's'}${m.lastSyncAt ? ' · last pulled ' + esc(root.HubBypauCloud ? root.HubBypauCloud.sydneyStamp(m.lastSyncAt) : m.lastSyncAt) : ''}. Nothing is sent, posted or written to Square.</p>`;
    return `<div id="growth-root">${head}${tabs}<section data-gr-panel="${ui.tab}">${body}</section>${foot}</div>`;
  }
  A.views.growth = viewGrowth;

  /* ---------- events ---------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise((res, rej) => { try { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); res(); } catch (e) { rej(e); } });
  }
  function approvedKeyFor(id, r) {
    const m = /^(wb-([ab])|rem|rev|post)-(\d+)$/.exec(id);
    if (!m) return '';
    const i = Number(m[3]);
    if (m[2]) { const p = (m[2] === 'a' ? r.winback.a : r.winback.b)[i]; return p ? draftKey(m[2], p.key) : ''; }
    if (m[1] === 'rem') { const x = r.reminders[i]; return x ? 'rem:' + x.key + ':' + x.next : ''; }
    if (m[1] === 'rev') { const x = r.reviews[i]; return x ? 'rev:' + x.id : ''; }
    return 'post:' + i + ':' + r.posts.snapshot.from;
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-gr]'); if (!t) return;
    const act = t.dataset.gr;
    if (act === 'tab') { ui.tab = t.dataset.tab; A.render(); }
    else if (act === 'week') { ui.weekOffset = Math.min(0, Number(t.dataset.off) || 0); A.render(); }
    else if (act === 'seg') { ui.seg = t.dataset.seg; ui.showAll = false; A.render(); }
    else if (act === 'toggle-all') { ui.showAll = !ui.showAll; A.render(); }
    else if (act === 'switch-bypau') { const sel = document.getElementById('biz-select'); if (sel) { sel.value = BIZ; sel.dispatchEvent(new Event('change', { bubbles: true })); } }
    else if (act === 'copy') {
      const el = document.getElementById('gr-draft-' + t.dataset.id);
      copyText(el ? el.textContent : '').then(() => A.toast && A.toast('Draft copied — ' + APPROVAL.toLowerCase() + ' before sending'), () => A.toast && A.toast('Could not copy'));
    } else if (act === 'export-winback') {
      const ds = dataState(); const r = G.analyse(ds.b, { stages: state().stages });
      const list = ui.seg === 'a' ? r.winback.a : r.winback.b;
      const rows = [['Segment', 'First name', 'Cakes / related items', 'Last order', 'Draft', 'Status']].concat(list.map((p) => [
        ui.seg === 'a' ? 'A · Lapsed ube-cake buyers' : 'B · Related-item / slice buyers', p.firstName, (ui.seg === 'a' ? p.cakes : p.related).join('; '), dmy(p.lastOrder), p.draft, APPROVAL,
      ]));
      download(`bypau-winback-segment-${ui.seg}-${r.today}.csv`, rows.map((row) => row.map(csvCell).join(',')).join('\n'));
      A.toast && A.toast('Exported drafts — ' + APPROVAL.toLowerCase());
    }
  });
  document.addEventListener('change', (e) => {
    const t = e.target.closest('[data-gr]'); if (!t) return;
    const act = t.dataset.gr;
    if (act === 'stage') {
      const s = state(); s.stages[t.dataset.id] = t.value; saveState(s); A.render();
    } else if (act === 'ube-only') { ui.ubeOnly = !!t.checked; A.render(); }
    else if (act === 'approved') {
      const ds = dataState(); const r = G.analyse(ds.b, { stages: state().stages });
      const k = approvedKeyFor(t.dataset.id, r); if (!k) return;
      const s = state(); if (t.checked) s.approved[k] = true; else delete s.approved[k]; saveState(s); A.render();
    }
  });

  ensureNav();
  if (root.HubHooks) root.HubHooks.add(ensureNav);
  root.HubGrowthUI = { ui };
})(window);
