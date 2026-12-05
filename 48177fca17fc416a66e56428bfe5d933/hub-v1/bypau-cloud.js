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
  const PAGE_SIZE = 1000; // PostgREST default max-rows; we page with Range + order=id.asc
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


  /* ---------- Bypau Auth (email OTP code + optional password). Session in aphub:bypau-auth only. ---------- */
  const AUTH_KEY = 'bypau-auth'; // stored as aphub:bypau-auth via HubStore
  const HUB_REDIRECT = 'https://autoprod-dev.github.io/ap-static/48177fca17fc416a66e56428bfe5d933/hub/';

  function authBase() { return CFG.url.replace(/\/$/, '') + '/auth/v1'; }
  function readSession() { return HS.getJSON(AUTH_KEY, null); }
  function writeSession(s) {
    if (!s) { HS.removeRaw ? HS.removeRaw(AUTH_KEY) : localStorage.removeItem(HS.key ? HS.key(AUTH_KEY) : 'aphub:' + AUTH_KEY); return; }
    HS.setJSON(AUTH_KEY, s);
  }
  function sessionEmail() {
    const s = readSession();
    return (s && s.user && s.user.email) || '';
  }
  function accessToken() {
    const s = readSession();
    if (!s || !s.access_token) return '';
    if (s.expires_at && Date.now() / 1000 > Number(s.expires_at) - 60) return s.access_token; // refresh attempted separately
    return s.access_token;
  }

  async function authFetch(path, body, extraHeaders) {
    const res = await fetch(authBase() + path, {
      method: 'POST',
      headers: Object.assign({ apikey: CFG.publishableKey, 'Content-Type': 'application/json' }, extraHeaders || {}),
      body: JSON.stringify(body || {}),
    });
    let j = null;
    try { j = await res.json(); } catch (e) { j = null; }
    return { ok: res.ok, status: res.status, body: j };
  }

  function storeAuthResponse(j, flags) {
    if (!j || !j.access_token) return false;
    const prev = readSession() || {};
    const next = {
      access_token: j.access_token,
      refresh_token: j.refresh_token || prev.refresh_token || '',
      expires_at: j.expires_at || (Math.floor(Date.now() / 1000) + (j.expires_in || 3600)),
      user: { id: (j.user && j.user.id) || (prev.user && prev.user.id) || '', email: (j.user && j.user.email) || (prev.user && prev.user.email) || '' },
      needsPassword: !!(prev.needsPassword || prev.needPassword),
      passwordSet: prev.passwordSet === true,
    };
    if (flags && typeof flags === 'object') {
      if ('needsPassword' in flags) next.needsPassword = !!flags.needsPassword;
      if ('passwordSet' in flags) next.passwordSet = !!flags.passwordSet;
    }
    writeSession(next);
    return true;
  }

  function needsPassword(s) {
    s = s || readSession();
    if (!s || !s.access_token) return false;
    if (s.passwordSet === true) return false;
    return !!(s.needsPassword || s.needPassword);
  }

  /* v0.9.2 stored the invite session with no flag. Mark those so the set-password form still appears. */
  function migrateLegacySession() {
    const s = readSession();
    if (!s || !s.access_token) return;
    if (s.passwordSet === true) return;
    if (s.needsPassword === true || s.needPassword === true) {
      if (!s.needsPassword) { s.needsPassword = true; writeSession(s); }
      return;
    }
    if (s.needsPassword === false || s.needPassword === false) return;
    s.needsPassword = true;
    writeSession(s);
  }

  function openBypauIntegrations() {
    if (!A.state) return;
    A.state.view = 'integrations';
    A.state.bizId = BIZ;
  }

  function scrollToAuthCard() {
    const go = () => {
      const el = document.getElementById('bc-auth') || document.getElementById('bypau-cloud');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    setTimeout(go, 50);
    setTimeout(go, 400);
  }

  async function refreshSession() {
    const s = readSession();
    if (!s || !s.refresh_token) return false;
    const r = await authFetch('/token?grant_type=refresh_token', { refresh_token: s.refresh_token });
    if (!r.ok) { writeSession(null); return false; }
    return storeAuthResponse(r.body);
  }

  async function ensureFreshToken() {
    const s = readSession();
    if (!s || !s.access_token) return '';
    if (s.expires_at && Date.now() / 1000 > Number(s.expires_at) - 60) {
      const ok = await refreshSession();
      if (!ok) return '';
    }
    const n = readSession();
    return (n && n.access_token) || '';
  }

  function authErrorText(status, body) {
    const code = (body && (body.error_code || body.error || body.code)) || '';
    const msg = (body && (body.msg || body.error_description || body.message)) || '';
    const bits = [];
    if (status) bits.push('HTTP ' + status);
    if (code) bits.push(String(code));
    if (msg) bits.push(String(msg));
    return bits.join(' · ') || 'Sign-in failed';
  }

  async function sendOtp(email) {
    email = String(email || '').trim();
    if (!email || email.indexOf('@') < 1) return { ok: false, error: 'Enter the invited email address.' };
    const r = await authFetch('/otp', {
      email,
      create_user: false, // do not create accounts from the Hub; Gerard is invited in the dashboard
      options: { email_redirect_to: HUB_REDIRECT, should_create_user: false },
    });
    if (!r.ok) return { ok: false, error: authErrorText(r.status, r.body) };
    return { ok: true, message: 'If that email is invited, a sign-in email was sent. The message may contain a one-time code, or a link instead of a code. A link that opens this Hub also signs you in — you do not need to type a code.' };
  }

  async function verifyOtp(email, token) {
    email = String(email || '').trim();
    token = String(token || '').trim();
    if (!email || !token) return { ok: false, error: 'Enter the email and the code from the email.' };
    let r = await authFetch('/verify', { type: 'email', email, token });
    if (!r.ok) r = await authFetch('/verify', { type: 'magiclink', email, token });
    if (!r.ok) return { ok: false, error: authErrorText(r.status, r.body) };
    if (!storeAuthResponse(r.body)) return { ok: false, error: 'Sign-in did not return a session.' };
    return { ok: true };
  }

  async function setPassword(password, confirm) {
    password = String(password || '');
    confirm = String(confirm || '');
    if (password.length < 6) return { ok: false, error: 'Choose a password of at least 6 characters.' };
    if (password !== confirm) return { ok: false, error: 'The two passwords do not match.' };
    const jwt = await ensureFreshToken();
    if (!jwt) return { ok: false, error: 'This sign-in link has expired. Ask for a new invite or use Forgot password.' };
    let res;
    try {
      res = await fetch(authBase() + '/user', {
        method: 'PUT',
        headers: { apikey: CFG.publishableKey, Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
    } catch (e) { return { ok: false, error: 'Network error — could not save the password.' }; }
    let j = null; try { j = await res.json(); } catch (e) { j = null; }
    if (!res.ok) return { ok: false, error: authErrorText(res.status, j) };
    const s = readSession() || {};
    s.needsPassword = false;
    s.needPassword = false;
    s.passwordSet = true;
    if (j && (j.email || j.id)) s.user = Object.assign({}, s.user || {}, { id: j.id || (s.user && s.user.id) || '', email: j.email || (s.user && s.user.email) || '' });
    writeSession(s);
    return { ok: true, message: 'Password saved. You are signed in. Press Sync now to pull Bypau data into this browser.' };
  }

  async function recoverPassword(email) {
    email = String(email || '').trim();
    if (!email || email.indexOf('@') < 1) return { ok: false, error: 'Enter the invited email address to send a reset link.' };
    let res;
    try {
      res = await fetch(authBase() + '/recover', {
        method: 'POST',
        headers: { apikey: CFG.publishableKey, 'Content-Type': 'application/json', 'redirect-to': HUB_REDIRECT },
        body: JSON.stringify({ email, gotrue_meta_redirect_to: HUB_REDIRECT }),
      });
    } catch (e) { return { ok: false, error: 'Network error — could not send the reset email.' }; }
    let j = null; try { j = await res.json(); } catch (e) { j = null; }
    if (!res.ok) return { ok: false, error: authErrorText(res.status, j) };
    return { ok: true, message: 'If that email is invited, a reset link was sent. Open the link in this Hub to set a new password. The email may also contain a code.' };
  }

  async function signInPassword(email, password) {
    email = String(email || '').trim();
    if (!email || !password) return { ok: false, error: 'Enter email and password.' };
    const r = await authFetch('/token?grant_type=password', { email, password });
    if (!r.ok) return { ok: false, error: authErrorText(r.status, r.body) };
    if (!storeAuthResponse(r.body, { needsPassword: false, passwordSet: true })) return { ok: false, error: 'Sign-in did not return a session.' };
    return { ok: true };
  }

  async function signOut() {
    const s = readSession();
    writeSession(null); // clear this browser first so a slow/failed logout cannot leave the session
    if (s && s.access_token) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);
        await fetch(authBase() + '/logout', {
          method: 'POST',
          headers: { apikey: CFG.publishableKey, Authorization: 'Bearer ' + s.access_token },
          signal: ctrl.signal,
        });
        clearTimeout(timer);
      } catch (e) { /* local sign-out already done */ }
    }
  }

  function linkParams() {
    const fromHash = (location.hash || '').replace(/^#/, '');
    const fromSearch = (location.search || '').replace(/^\?/, '');
    return { fromHash, fromSearch };
  }

  function clearAuthHash() {
    try {
      const u = new URL(location.href);
      ['error','error_code','error_description','error_link_type','access_token','refresh_token','expires_in','expires_at','token_type','type'].forEach((k) => u.searchParams.delete(k));
      const q = u.searchParams.toString();
      history.replaceState(null, '', u.pathname + (q ? '?' + q : ''));
    } catch (e) { /* ignore */ }
  }

  /* Invite, recovery, magic-link, or error return: tokens / errors in the URL hash (or query). */
  async function consumeRedirect() {
    const { fromHash, fromSearch } = linkParams();
    const errRaw = (fromHash.indexOf('error=') !== -1 ? fromHash : (fromSearch.indexOf('error=') !== -1 ? fromSearch : ''));
    const tokRaw = (fromHash.indexOf('access_token=') !== -1 ? fromHash : (fromSearch.indexOf('access_token=') !== -1 ? fromSearch : ''));
    if (errRaw && !tokRaw) {
      const q = new URLSearchParams(errRaw);
      const code = (q.get('error_code') || q.get('error') || '').toLowerCase();
      authMsg = 'This link has expired or was already used. Use Forgot password below to get a new one.';
      if (sessionEmail() && !authEmailDraft) authEmailDraft = sessionEmail();
      openBypauIntegrations();
      clearAuthHash();
      return { kind: 'error', code: code };
    }
    if (!tokRaw) return null;
    const q = new URLSearchParams(tokRaw);
    const access = q.get('access_token');
    if (!access) return null;
    const typ = (q.get('type') || '').toLowerCase();
    const setPw = typ === 'invite' || typ === 'recovery' || typ === 'magiclink' || typ === 'signup' || typ === 'email' || typ === '';
    writeSession({
      access_token: access,
      refresh_token: q.get('refresh_token') || '',
      expires_at: q.get('expires_at') ? Number(q.get('expires_at')) : Math.floor(Date.now() / 1000) + Number(q.get('expires_in') || 3600),
      user: { id: '', email: '' },
      needsPassword: setPw,
      passwordSet: false,
    });
    try {
      const res = await fetch(authBase() + '/user', { headers: { apikey: CFG.publishableKey, Authorization: 'Bearer ' + access } });
      if (res.ok) {
        const u = await res.json();
        const s = readSession() || {};
        s.user = { id: u.id || '', email: u.email || '' };
        writeSession(s);
      }
    } catch (e) { /* keep tokens */ }
    clearAuthHash();
    openBypauIntegrations();
    return { kind: typ || 'token' };
  }
  function headers(extra, userJwt) {
    const bearer = userJwt || CFG.publishableKey;
    return Object.assign({ apikey: CFG.publishableKey, Authorization: 'Bearer ' + bearer }, extra || {});
  }


  function parseContentRangeTotal(range) {
    const m = /\/(\d+)$/.exec(range || '');
    return m ? Number(m[1]) : null;
  }

  async function getTable(table) {
    const jwt = await ensureFreshToken();
    const url = CFG.url.replace(/\/$/, '') + '/rest/v1/' + table + '?select=*&order=id.asc';
    const rows = [];
    const seen = {};
    let total = null;
    let offset = 0;
    let lastStatus = 0;
    const maxPages = 100;
    for (let page = 0; page < maxPages; page++) {
      const from = offset;
      const to = offset + PAGE_SIZE - 1;
      let res;
      try {
        res = await fetch(url, { headers: headers({ Prefer: 'count=exact', Range: from + '-' + to, 'Range-Unit': 'items' }, jwt) });
      } catch (e) {
        return { table, ok: false, error: 'Network error — could not reach the Bypau project.', rows: rows, visible: total };
      }
      lastStatus = res.status;
      let body = null;
      try { body = await res.json(); } catch (e) { body = null; }
      if (!res.ok) {
        const msg = body && (body.message || body.hint) ? (body.message || body.hint) : ('HTTP ' + res.status);
        return { table, ok: false, status: res.status, error: msg, rows: rows, visible: total };
      }
      const crTotal = parseContentRangeTotal(res.headers.get('content-range') || '');
      if (crTotal != null) total = crTotal;
      const batch = Array.isArray(body) ? body : [];
      batch.forEach((r) => {
        const id = r && r.id != null ? String(r.id) : '';
        if (id && seen[id]) return;
        if (id) seen[id] = true;
        rows.push(r);
      });
      if (batch.length < PAGE_SIZE) break;
      if (total != null && rows.length >= total) break;
      offset += PAGE_SIZE;
    }
    return { table, ok: true, status: lastStatus, rows: rows, visible: total != null ? total : rows.length, expected: total };
  }

  function latestRowStamp(rows) {
    let max = '';
    (rows || []).forEach((r) => {
      ['updated_at', 'created_at'].forEach((k) => {
        const v = r && r[k];
        if (v && String(v) > max) max = String(v);
      });
    });
    return max;
  }

  function stampFromSyncResults(results) {
    let max = '';
    TABLES.forEach((t) => {
      const s = latestRowStamp(results[t] && results[t].rows);
      if (s && s > max) max = s;
    });
    return max;
  }

  /* No sync-run/log table exists on the Bypau project. Use the latest updated_at/created_at we can read. */
  async function fetchServerSyncStamp() {
    const jwt = await ensureFreshToken();
    const specs = [
      { table: 'orders', select: 'updated_at,created_at', order: 'updated_at.desc' },
      { table: 'orders', select: 'created_at', order: 'created_at.desc' },
      { table: 'square_payments', select: 'created_at', order: 'created_at.desc' },
      { table: 'customers', select: 'created_at', order: 'created_at.desc' },
      { table: 'products', select: 'created_at', order: 'created_at.desc' },
    ];
    let max = '';
    for (const s of specs) {
      const url = CFG.url.replace(/\/$/, '') + '/rest/v1/' + s.table + '?select=' + s.select + '&order=' + s.order + '&limit=1';
      try {
        const res = await fetch(url, { headers: headers({}, jwt) });
        if (!res.ok) continue;
        const body = await res.json();
        const stamp = latestRowStamp(Array.isArray(body) ? body : []);
        if (stamp && stamp > max) max = stamp;
      } catch (e) { /* ignore */ }
    }
    return max;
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
    const mismatch = TABLES.filter((t) => results[t].ok && results[t].expected != null && results[t].expected !== results[t].rows.length)
      .map((t) => t + ' read ' + results[t].rows.length + ' but the project reported ' + results[t].expected);
    let merged = null;
    if (allOk) merged = applyPull(results);
    const m = meta();
    m.lastSyncAt = at;
    const serverAt = stampFromSyncResults(results);
    if (serverAt) { m.serverSyncAt = serverAt; m.serverSyncSource = 'latest_record'; }
    let note = visibilityNote(counts, allOk);
    if (mismatch.length) note = (note ? note + ' ' : '') + mismatch.join(' · ');
    m.lastResult = { ok: allOk && !mismatch.length, counts, errors, merged, note, expected: Object.fromEntries(TABLES.map((t) => [t, results[t].expected])) };
    saveMeta(m);
    return m.lastResult;
  }

  function visibilityNote(counts, ok) {
    if (!ok) return '';
    const hidden = ['customers', 'orders', 'order_items', 'square_payments'].filter((t) => counts[t] === 0);
    if (hidden.length === 4) {
      if (sessionEmail()) return 'Signed in, but 0 rows came back for customers, orders, order items and payments. Either those tables are empty, or this account is not on the Bypau owner allowlist yet.';
      return 'Not signed in. The public key can only read active products. Customers, orders, order items and payments need Gerard’s signed-in session, so 0 rows here can mean hidden by row-level security, not necessarily empty.';
    }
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

  let authMsg = '';
  let authEmailDraft = '';
  function authBlock() {
    const s = readSession();
    const email = sessionEmail();
    if (s && s.access_token && needsPassword(s)) {
      return `<div id="bc-auth" style="margin:8px 0;display:grid;gap:8px">
        <p class="small"><strong id="bc-set-pw-title">Set your password</strong></p>
        <p class="small muted" id="bc-set-pw-intro">This invite or reset link signed you in. Choose a password so you can sign in next time without the email.${email ? ' Account: <strong id="bc-auth-email">' + esc(email) + '</strong>.' : ''}</p>
        <label class="small">New password<input id="bc-new-password" type="password" autocomplete="new-password" style="display:block;width:100%;margin-top:4px"></label>
        <label class="small">Confirm password<input id="bc-new-password2" type="password" autocomplete="new-password" style="display:block;width:100%;margin-top:4px"></label>
        <div class="row-btns"><button type="button" class="btn primary" id="bc-set-password" data-bc="set-password">Save password</button>
          <button type="button" class="btn" id="bc-signout" data-bc="signout">Cancel</button></div>
        ${authMsg ? `<p class="note" id="bc-auth-msg" role="status">${esc(authMsg)}</p>` : ''}
      </div>`;
    }
    if (s && s.access_token && !needsPassword(s)) {
      return `<div id="bc-auth" style="margin:8px 0">
        <p class="small">Signed in as <strong id="bc-auth-email">${esc(email)}</strong></p>
        <div class="row-btns"><button type="button" class="btn" id="bc-signout" data-bc="signout">Sign out</button></div>
        ${authMsg ? `<p class="note" id="bc-auth-msg" role="status">${esc(authMsg)}</p>` : ''}
      </div>`;
    }
    if (email && !authEmailDraft) authEmailDraft = email;
    return `<div id="bc-auth" style="margin:8px 0;display:grid;gap:8px">
      <p class="small"><strong>Bypau sign-in</strong> <span class="muted">— for the invited owner only</span></p>
      <p class="small muted">A sign-in email may include a one-time code, or a link instead of a code. Opening the link on this Hub signs you in — you do not need to type a code.</p>
      <label class="small">Email<input id="bc-auth-email-in" type="email" autocomplete="username" value="${esc(authEmailDraft)}" style="display:block;width:100%;margin-top:4px"></label>
      <div class="row-btns"><button type="button" class="btn" id="bc-send-code" data-bc="send-code">Send sign-in email</button></div>
      <label class="small">Code from the email (if there is one)<input id="bc-auth-code" type="text" inputmode="numeric" autocomplete="one-time-code" style="display:block;width:100%;margin-top:4px"></label>
      <div class="row-btns"><button type="button" class="btn primary" id="bc-verify" data-bc="verify">Sign in with code</button></div>
      <details class="collapse"><summary>Use a password instead</summary>
        <div class="body" style="display:grid;gap:8px">
          <label class="small">Password<input id="bc-auth-password" type="password" autocomplete="current-password" style="display:block;width:100%;margin-top:4px"></label>
          <div class="row-btns"><button type="button" class="btn" id="bc-password" data-bc="password">Sign in with password</button></div>
          <p class="small muted">Password sign-in does not send an email. Sign-in and reset emails use Supabase’s built-in sender, which is rate-limited on the Free plan (a few emails per hour).</p>
        </div>
      </details>
      <p class="small"><button type="button" class="btn ghost" id="bc-forgot" data-bc="forgot">Forgot password</button></p>
      ${authMsg ? `<p class="note ${authMsg.indexOf('expired or was already used') !== -1 ? 'warn' : ''}" id="bc-auth-msg" role="alert">${esc(authMsg)}</p>` : ''}
    </div>`;
  }

  function card() {
    const m = meta();
    const r = m.lastResult || {};
    const counts = r.counts || {};
    const wb = m.writeBack === true;
    const rows = TABLES.map((t) => `<tr><td>${esc(t)}</td><td>${counts[t] == null ? '—' : counts[t]}</td></tr>`).join('');
    return `<div class="card" id="bypau-cloud">
      <h3 class="card-title">Bypau cloud · Supabase <span class="pill ${configured() ? 'green' : 'amber'}">${configured() ? 'Read sync' : 'Not configured'}</span></h3>
      <p class="small muted">Pulls Bypau customers, products, orders, order items and Square payments from the Bypau project into <strong>Bypau</strong> in this browser. WeightClass HQ and Autoprod stay on this device only. Nothing is sent to the project unless you turn on write-back and press Push.</p>
      <p class="small" id="bc-square-status"><strong>Square:</strong> server sync deployed${m.serverSyncAt ? ' · latest synced record <strong id="bc-server-sync">' + esc(sydneyStamp(m.serverSyncAt)) + '</strong>' : ' · latest synced record not read yet (sign in and press Sync now)'}</p>
      ${authBlock()}
      <p class="small">Last pulled into this browser: <strong id="bc-last">${esc(sydneyStamp(m.lastSyncAt))}</strong></p>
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
    if (t.dataset.bc === 'set-password') {
      const r = await setPassword((document.getElementById('bc-new-password') || {}).value || '', (document.getElementById('bc-new-password2') || {}).value || '');
      authMsg = r.ok ? r.message : r.error;
      A.render();
      return;
    }
    if (t.dataset.bc === 'forgot') {
      const email = (document.getElementById('bc-auth-email-in') || {}).value || authEmailDraft;
      authEmailDraft = email;
      const r = await recoverPassword(email);
      authMsg = r.ok ? r.message : r.error;
      A.render();
      return;
    }
    if (t.dataset.bc === 'send-code') {
      const email = (document.getElementById('bc-auth-email-in') || {}).value || '';
      authEmailDraft = email;
      const r = await sendOtp(email);
      authMsg = r.ok ? r.message : r.error;
      A.render();
      return;
    }
    if (t.dataset.bc === 'verify') {
      const email = (document.getElementById('bc-auth-email-in') || {}).value || authEmailDraft;
      const code = (document.getElementById('bc-auth-code') || {}).value || '';
      authEmailDraft = email;
      const r = await verifyOtp(email, code);
      authMsg = r.ok ? '' : r.error;
      A.render();
      return;
    }
    if (t.dataset.bc === 'password') {
      const email = (document.getElementById('bc-auth-email-in') || {}).value || authEmailDraft;
      const password = (document.getElementById('bc-auth-password') || {}).value || '';
      authEmailDraft = email;
      const r = await signInPassword(email, password);
      authMsg = r.ok ? '' : r.error;
      A.render();
      return;
    }
    if (t.dataset.bc === 'signout') {
      await signOut();
      authMsg = '';
      A.render();
      return;
    }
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

  async function refreshServerStamp() {
    if (!configured()) return;
    const m = meta();
    const stamp = await fetchServerSyncStamp();
    if (!stamp) return;
    if (m.serverSyncAt && m.serverSyncAt >= stamp) return;
    m.serverSyncAt = stamp;
    m.serverSyncSource = 'latest_record';
    saveMeta(m);
    const el = document.getElementById('bc-square-status');
    if (el) el.innerHTML = '<strong>Square:</strong> server sync deployed · latest synced record <strong id="bc-server-sync">' + esc(sydneyStamp(stamp)) + '</strong>';
  }

  if (root.HubHooks) root.HubHooks.add(inject);
  migrateLegacySession();
  consumeRedirect().then((result) => {
    const s = readSession();
    const open = needsPassword(s) || (result && result.kind) || !!authMsg;
    if (open) openBypauIntegrations();
    if (A.render && open) {
      A.render();
      scrollToAuthCard();
    } else if (A.render && s && s.access_token) A.render();
    else inject();
  }).catch(() => inject());
  refreshServerStamp().catch(() => {});
  root.HubBypauCloud = { syncNow, pushNew, meta, sydneyStamp, configured, getTable };
})(window);
