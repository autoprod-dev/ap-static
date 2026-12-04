/* Autoprod Hub v0.9.0 — Bypau cloud sync (read-only by default).
   Pulls customers, products, orders, order_items and square_payments from the separate Bypau Supabase project
   (publishable key only, PostgREST) into the Bypau business in this browser. WeightClass HQ and Autoprod stay
   local-only. Write-back (Hub -> Supabase) is OFF by default behind an explicit toggle, and even when on it only
   INSERTs rows that are not already in the project — never updates, never deletes, never runs automatically.
   Merge rules on pull: records are matched by their Supabase id; a field is updated only if it still equals the
   value from the last sync (so his edits in the Hub are kept); local records are never removed. */
(function (root) {
  'use strict';
  const A = root.HubApp, HS = root.HubStore;
  if (!A || !HS) return;
  const CFG = (root.AUTOPROD_HUB_CONFIG && root.AUTOPROD_HUB_CONFIG.bypauCloud) || {};
  const BIZ = 'biz_bypau';
  const META = 'bypau_cloud';          // aphub:bypau_cloud { lastSyncAt, lastResult, writeBack }
  const TABLES = ['customers', 'products', 'orders', 'order_items', 'square_payments'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const meta = () => HS.getJSON(META, {}) || {};
  const saveMeta = (m) => HS.setJSON(META, m);
  const configured = () => !!(CFG.url && CFG.publishableKey);

  function sydneyStamp(iso) {
    if (!iso) return 'Never';
    try {
      const d = new Date(iso);
      const parts = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
      const g = (t) => (parts.find((p) => p.type === t) || {}).value || '';
      return `${g('day')}/${g('month')}/${g('year')} ${g('hour')}:${g('minute')} Sydney time`;
    } catch (e) { return iso; }
  }
  function sydneyDate(iso) {
    if (!iso) return '';
    try {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso));
      const g = (t) => (parts.find((p) => p.type === t) || {}).value || '';
      return `${g('year')}-${g('month')}-${g('day')}`;
    } catch (e) { return String(iso).slice(0, 10); }
  }
  function sydneyTime(iso) {
    if (!iso) return '';
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Sydney', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date(iso));
      const g = (t) => (parts.find((p) => p.type === t) || {}).value || '';
      return `${g('hour')}:${g('minute')}:${g('second')}`;
    } catch (e) { return ''; }
  }
  const cents = (v) => (v == null || v === '' ? null : Math.round(Number(v)) / 100);

  function headers(extra) {
    return Object.assign({ apikey: CFG.publishableKey, Authorization: 'Bearer ' + CFG.publishableKey }, extra || {});
  }

  async function getTable(table) {
    const url = CFG.url.replace(/\/$/, '') + '/rest/v1/' + table + '?select=*';
    let res;
    try { res = await fetch(url, { headers: headers({ Prefer: 'count=exact' }) }); }
    catch (e) { return { table, ok: false, error: 'Network error — could not reach the Bypau project.', rows: [] }; }
    let body = null;
    try { body = await res.json(); } catch (e) { body = null; }
    if (!res.ok) {
      const msg = body && (body.message || body.hint) ? (body.message || body.hint) : ('HTTP ' + res.status);
      return { table, ok: false, status: res.status, error: msg, rows: [] };
    }
    const range = res.headers.get('content-range') || '';
    const total = /\/(\d+|\*)$/.test(range) && !range.endsWith('*') ? Number(range.split('/')[1]) : (Array.isArray(body) ? body.length : 0);
    return { table, ok: true, status: res.status, rows: Array.isArray(body) ? body : [], visible: total };
  }

  /* ---------- mapping Supabase -> Hub ---------- */
  const bypau = () => (A.BUSINESSES || []).find((b) => b.id === BIZ);

  function mergeRecord(list, matchFn, incoming, fields, stats) {
    const ex = list.find(matchFn);
    if (!ex) {
      const rec = Object.assign({}, incoming, { _sb: Object.assign({}, incoming._sb) });
      list.push(rec); stats.added++; return rec;
    }
    const snap = ex._sb || {};
    let changed = false, kept = false;
    if (incoming.bypauCloudId && !ex.bypauCloudId) ex.bypauCloudId = incoming.bypauCloudId;
    fields.forEach((f) => {
      const nv = incoming[f];
      const lv = ex[f];
      if (JSON.stringify(lv) === JSON.stringify(nv)) return;
      const untouched = !(f in snap) ? (lv == null || lv === '' || (Array.isArray(lv) && !lv.length)) : JSON.stringify(lv) === JSON.stringify(snap[f]);
      if (untouched) { ex[f] = nv; changed = true; } else kept = true;
    });
    ex._sb = Object.assign({}, snap, incoming._sb || {});
    fields.forEach((f) => { ex._sb[f] = incoming[f]; });
    if (changed) stats.updated++; else if (kept) stats.keptLocalEdits++; else stats.unchanged++;
    return ex;
  }

  function applyPull(data) {
    const b = bypau();
    if (!b) return null;
    b.customers = b.customers || []; b.products = b.products || []; b.sales = b.sales || [];
    const st = { customers: { added: 0, updated: 0, unchanged: 0, keptLocalEdits: 0 }, products: { added: 0, updated: 0, unchanged: 0, keptLocalEdits: 0 }, orders: { added: 0, updated: 0, unchanged: 0, keptLocalEdits: 0 } };

    (data.customers.rows || []).forEach((r) => {
      const inc = { id: 'ct_sb_' + r.id, bypauCloudId: r.id, squareId: r.square_customer_id || '', name: r.full_name || '', email: r.email || '', phone: r.phone || '', notes: r.notes || '', source: 'bypau-supabase' };
      inc._sb = { name: inc.name, email: inc.email, phone: inc.phone, notes: inc.notes, squareId: inc.squareId };
      mergeRecord(b.customers, (c) => c.bypauCloudId === r.id || (r.square_customer_id && c.squareId === r.square_customer_id), inc, ['name', 'email', 'phone', 'notes', 'squareId'], st.customers);
    });

    (data.products.rows || []).forEach((r) => {
      const inc = { id: 'pr_sb_' + r.id, bypauCloudId: r.id, name: r.name || '', price: cents(r.price_cents), cat: '', sku: r.square_item_id || '', description: r.description || '', leadTimeDays: r.lead_time_days, active: r.active !== false, source: 'bypau-supabase' };
      inc._sb = { name: inc.name, price: inc.price, sku: inc.sku, description: inc.description };
      mergeRecord(b.products, (p) => p.bypauCloudId === r.id || (r.square_item_id && p.sku === r.square_item_id), inc, ['name', 'price', 'sku', 'description'], st.products);
    });

    const custById = {}; (data.customers.rows || []).forEach((c) => { custById[c.id] = c; });
    const prodById = {}; (data.products.rows || []).forEach((p) => { prodById[p.id] = p; });
    const itemsByOrder = {}; (data.order_items.rows || []).forEach((it) => { (itemsByOrder[it.order_id] = itemsByOrder[it.order_id] || []).push(it); });
    const paysByOrder = {}; (data.square_payments.rows || []).forEach((p) => { if (p.order_id) (paysByOrder[p.order_id] = paysByOrder[p.order_id] || []).push(p); });

    (data.orders.rows || []).forEach((o) => {
      const cust = o.customer_id ? custById[o.customer_id] : null;
      const localCust = o.customer_id ? b.customers.find((c) => c.bypauCloudId === o.customer_id) : null;
      const items = (itemsByOrder[o.id] || []).map((it) => {
        const p = it.product_id ? prodById[it.product_id] : null;
        const unit = cents(it.unit_price_cents);
        return { name: p ? p.name : 'Item', variation: '', qty: it.quantity || 1, category: '', sku: p ? (p.square_item_id || '') : '', modifiers: it.customisation || '', gross: unit == null ? null : Math.round(unit * (it.quantity || 1) * 100) / 100, bypauCloudId: it.id };
      });
      const pays = paysByOrder[o.id] || [];
      const inc = {
        id: 'sale_sb_' + o.id, txnId: o.square_order_id || ('BYPAU-' + o.id), bypauCloudId: o.id, source: 'bypau-supabase',
        date: sydneyDate(o.created_at), time: sydneyTime(o.created_at), tz: 'Australia/Sydney',
        when: sydneyDate(o.created_at) + (o.created_at ? 'T' + sydneyTime(o.created_at) : ''),
        status: o.status || '', total: cents(o.total_cents), gross: cents(o.total_cents),
        note: o.notes || '', pickupAt: o.pickup_at || '', pickupLocation: o.pickup_location || '',
        customerSquareId: cust ? (cust.square_customer_id || '') : '', customerName: cust ? (cust.full_name || '') : '',
        contactId: localCust ? localCust.id : '',
        paymentId: pays.map((p) => p.square_payment_id).filter(Boolean).join(', '),
        paymentStatus: pays.map((p) => p.status).filter(Boolean).join(', '),
        items,
      };
      inc._sb = { status: inc.status, total: inc.total, note: inc.note, pickupAt: inc.pickupAt, items: inc.items, paymentId: inc.paymentId };
      mergeRecord(b.sales, (s) => s.bypauCloudId === o.id || (o.square_order_id && s.txnId === o.square_order_id), inc, ['status', 'total', 'note', 'pickupAt', 'items', 'paymentId'], st.orders);
    });
    A.persist(b);
    return st;
  }

  async function syncNow() {
    if (!configured()) return { ok: false, error: 'Bypau project is not configured.' };
    const results = {};
    for (const t of TABLES) results[t] = await getTable(t);
    const at = new Date().toISOString();
    const allOk = TABLES.every((t) => results[t].ok);
    const counts = {}; TABLES.forEach((t) => { counts[t] = results[t].ok ? results[t].rows.length : null; });
    const errors = TABLES.filter((t) => !results[t].ok).map((t) => t + ': ' + results[t].error);
    let merged = null;
    if (allOk) merged = applyPull(results);
    const m = meta();
    m.lastSyncAt = at;
    m.lastResult = { ok: allOk, counts, errors, merged, note: visibilityNote(counts, allOk) };
    saveMeta(m);
    return m.lastResult;
  }

  function visibilityNote(counts, ok) {
    if (!ok) return '';
    const hidden = ['customers', 'orders', 'order_items', 'square_payments'].filter((t) => counts[t] === 0);
    if (hidden.length === 4) return 'The project answered, but the public key can only read active products. Customers, orders, order items and payments are visible only to a signed-in owner, so 0 rows here can mean hidden by row-level security, not necessarily empty.';
    return '';
  }

  /* ---------- write-back (off by default; INSERT only) ---------- */
  async function insertRows(table, rows) {
    if (!rows.length) return { table, inserted: 0, skipped: 0 };
    const url = CFG.url.replace(/\/$/, '') + '/rest/v1/' + table;
    let res;
    try { res = await fetch(url, { method: 'POST', headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }), body: JSON.stringify(rows) }); }
    catch (e) { return { table, error: 'Network error' }; }
    if (res.ok) return { table, inserted: rows.length };
    let body = null; try { body = await res.json(); } catch (e) { /* ignore */ }
    return { table, error: (body && body.message) || ('HTTP ' + res.status), code: body && body.code, status: res.status };
  }

  async function pushNew() {
    const m = meta();
    if (m.writeBack !== true) return { ok: false, error: 'Write-back is off.' };
    // Only Hub records that did not come from the project and are not example data. Inserts only.
    const b = bypau(); if (!b) return { ok: false, error: 'Bypau business not found.' };
    const isEx = (x) => !!(x && (x.example === true || x.source === 'example'));
    const customers = (b.customers || []).filter((c) => !c.bypauCloudId && !isEx(c)).map((c) => ({ full_name: c.name || null, email: c.email || null, phone: c.phone || null, notes: c.notes || null, square_customer_id: c.squareId || null }));
    const products = (b.products || []).filter((p) => !p.bypauCloudId && !isEx(p) && p.name).map((p) => ({ name: p.name, description: p.description || null, price_cents: p.price == null ? null : Math.round(Number(p.price) * 100), square_item_id: p.sku || null }));
    const out = [];
    out.push(await insertRows('customers', customers));
    out.push(await insertRows('products', products));
    m.lastPushAt = new Date().toISOString(); m.lastPush = out; saveMeta(m);
    return { ok: out.every((r) => !r.error), results: out };
  }

  /* ---------- UI ---------- */
  function card() {
    const m = meta();
    const r = m.lastResult || {};
    const counts = r.counts || {};
    const wb = m.writeBack === true;
    const rows = TABLES.map((t) => `<tr><td>${esc(t)}</td><td>${counts[t] == null ? '—' : counts[t]}</td></tr>`).join('');
    return `<div class="card" id="bypau-cloud">
      <h3 class="card-title">Bypau cloud · Supabase <span class="pill ${configured() ? 'green' : 'amber'}">${configured() ? 'Read sync' : 'Not configured'}</span></h3>
      <p class="small muted">Pulls Bypau customers, products, orders, order items and Square payments from the Bypau project into <strong>Bypau</strong> in this browser. WeightClass HQ and Autoprod stay on this device only. Nothing is sent to the project unless you turn on write-back and press Push.</p>
      <p class="small" id="bc-square-status"><strong>Square:</strong> connected server-side, sync pending server deploy</p>
      <p class="small">Last synced: <strong id="bc-last">${esc(sydneyStamp(m.lastSyncAt))}</strong></p>
      <div class="table-wrap"><table class="data" id="bc-counts"><thead><tr><th>Table</th><th>Rows read</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${r.errors && r.errors.length ? `<p class="note warn" role="alert" id="bc-error">${esc(r.errors.join(' · '))}</p>` : ''}
      ${r.note ? `<p class="note" id="bc-note">${esc(r.note)}</p>` : ''}
      ${r.merged ? `<p class="small muted" id="bc-merged">Merged into Bypau — customers +${r.merged.customers.added}, products +${r.merged.products.added}, orders +${r.merged.orders.added}.</p>` : ''}
      <div class="row-btns"><button type="button" class="btn primary" id="bc-sync" data-bc="sync">Sync now</button></div>
      <div style="margin-top:12px;border-top:1px solid var(--line,#e5e7eb);padding-top:10px">
        <label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="bc-writeback" data-bc="writeback" ${wb ? 'checked' : ''}> Write-back: allow pushing new Hub records to the Bypau project (off by default; inserts only, never updates or deletes)</label>
        <div class="row-btns" style="margin-top:8px"><button type="button" class="btn" id="bc-push" data-bc="push" ${wb ? '' : 'disabled'}>Push new records</button></div>
        ${m.lastPush ? `<p class="small muted" id="bc-push-result">Last push ${esc(sydneyStamp(m.lastPushAt))}: ${esc(m.lastPush.map((x) => x.table + (x.error ? ' — ' + x.error : ' — inserted ' + (x.inserted || 0))).join(' · '))}</p>` : ''}
      </div>
    </div>`;
  }

  function inject() {
    const main = document.getElementById('main'); if (!main) return;
    if (!HS.live) return;
    const b = A.biz();
    if (A.state.view === 'integrations' && b && b.id === BIZ && !document.getElementById('bypau-cloud')) {
      const live = document.getElementById('live-links');
      if (live) live.insertAdjacentHTML('afterend', card());
      else { const h = main.querySelector('.view-head'); if (h) h.insertAdjacentHTML('afterend', card()); else main.insertAdjacentHTML('beforeend', card()); }
    }
  }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-bc]'); if (!t) return;
    if (t.dataset.bc === 'sync') {
      t.disabled = true; t.textContent = 'Syncing…';
      const r = await syncNow();
      A.render();
      if (A.toast) A.toast(r.ok ? 'Bypau sync finished' : 'Bypau sync had errors');
    }
    if (t.dataset.bc === 'push') {
      t.disabled = true;
      const r = await pushNew();
      A.render();
      if (A.toast) A.toast(r.ok ? 'Push finished' : (r.error || 'Push blocked'));
    }
  });
  document.addEventListener('change', (e) => {
    const t = e.target.closest('[data-bc="writeback"]'); if (!t) return;
    const m = meta(); m.writeBack = !!t.checked; saveMeta(m);
    A.render();
  });

  if (root.HubHooks) root.HubHooks.add(inject);
  inject();
  root.HubBypauCloud = { syncNow, pushNew, meta, sydneyStamp, configured };
})(window);
