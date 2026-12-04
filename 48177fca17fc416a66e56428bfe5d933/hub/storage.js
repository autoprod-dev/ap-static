/* Autoprod Hub v0.8.0 — namespaced browser storage, live/sample mode, clean-up of test-link EXAMPLE data.
   All Hub keys are prefixed "aphub:" so they cannot collide with other apps on the shared
   autoprod-dev.github.io origin (Fluid Run etc. share localStorage). Old "autoprod_hub_*" keys are
   copied to the namespaced key once, then removed.
   Mode: LIVE by default (no EXAMPLE seed data, no prototype banner). Add ?dev=samples to the URL to
   load the old sample businesses and EXAMPLE seeds for local tests. */
(function (root) {
  'use strict';
  const PREFIX = 'aphub:';
  const LEGACY = {
    square: 'autoprod_hub_square_v1',
    social: 'autoprod_hub_social_v1',
    crm: 'autoprod_hub_crm_v1',
    work: 'autoprod_hub_work_v1',
    ux: 'autoprod_hub_ux_v1',
    theme: 'autoprod_hub_theme',
    testlink: 'autoprod_hub_testlink_seeded_v1',
  };
  const DATA_STORES = ['square', 'social', 'crm', 'work', 'ux'];
  const ls = () => { try { return root.localStorage; } catch (e) { return null; } };
  const key = (name) => PREFIX + name;

  function getRaw(name) {
    const s = ls(); if (!s) return null;
    try { return s.getItem(key(name)); } catch (e) { return null; }
  }
  function setRaw(name, value) {
    const s = ls(); if (!s) return false;
    try { s.setItem(key(name), value); return true; } catch (e) { return false; }
  }
  function removeRaw(name) {
    const s = ls(); if (!s) return;
    try { s.removeItem(key(name)); } catch (e) { /* ignore */ }
  }
  function getJSON(name, fallback) {
    const raw = getRaw(name);
    if (raw == null) return fallback;
    try { const v = JSON.parse(raw); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function setJSON(name, value) { return setRaw(name, JSON.stringify(value)); }

  /* ---------- old-key migration ---------- */
  const migratedKeys = [];
  function migrateLegacyKeys() {
    const s = ls(); if (!s) return migratedKeys;
    Object.keys(LEGACY).forEach((name) => {
      let old = null;
      try { old = s.getItem(LEGACY[name]); } catch (e) { old = null; }
      if (old == null) return;
      let cur = null;
      try { cur = s.getItem(key(name)); } catch (e) { cur = null; }
      if (cur == null) { try { s.setItem(key(name), old); migratedKeys.push(LEGACY[name]); } catch (e) { return; } }
      try { s.removeItem(LEGACY[name]); } catch (e) { /* ignore */ }
    });
    return migratedKeys;
  }

  /* ---------- mode ---------- */
  function samplesMode() {
    try { return new URLSearchParams(root.location.search).get('dev') === 'samples'; } catch (e) { return false; }
  }
  const LIVE = !samplesMode();

  /* ---------- businesses ---------- */
  const LIVE_BIZ_IDS = ['biz_wc', 'biz_bypau', 'biz_autoprod'];
  const BYPAU = 'biz_bypau';
  const BYPAU_SOURCES = ['biz_cake', 'biz_buynow']; // v0.8.1: old "A Cup of Cake by Pau" and "Buynow" are the same business, Bypau
  const RETIRED_BIZ_IDS = ['biz_prepline']; // seeded demo business from the prototype / test link
  const CAKE_SAMPLE = () => ({
      id: 'biz_cake',
      name: 'A Cup of Cake by Pau',
      kind: 'Bakery',
      colour: '#b45309',
      stats: { revenue: 3120, orders: 86, leads: 14, bookings: 22, engagement: '5.6%' },
      social: {
        x: { views: 800, engagement: '1.5%', leads: 0 },
        instagram: { views: 15200, engagement: '8.4%', leads: 9 },
        facebook: { views: 6400, engagement: '4.2%', leads: 4 },
        youtube: { views: 400, engagement: '2.0%', leads: 0 },
        reddit: { views: 100, engagement: '1.0%', leads: 0 },
      },
      channels: [
        { id: 'general', name: '# kitchen' },
        { id: 'bookings', name: '# orders' },
        { id: 'orders', name: '# pickups' },
      ],
      messages: {
        general: [
          { who: 'Mia (front)', when: 'Today 6:40 am', text: 'Saturday wedding cake confirmed — 3-tier vanilla. Deposit paid on Square.' },
          { who: 'You', when: 'Today 6:55 am', text: 'Log it under Calendar and tag the customer.', me: true },
        ],
        bookings: [
          { who: 'Mia (front)', when: 'Yesterday 3:20 pm', text: 'Corporate cupcake tray for Tuesday 11:00 pickup.' },
        ],
        orders: [
          { who: 'Chris (bake)', when: 'Yesterday 8:00 pm', text: 'Need more fondant before Thursday custom orders.' },
        ],
      },
      bookings: [
        { day: 3, title: 'Cupcake tray pickup', time: '11:00', remind: true },
        { day: 6, title: 'Wedding cake delivery', time: '08:00', remind: true },
        { day: 7, title: 'Custom consult', time: '14:30', remind: false },
        { day: 13, title: 'Market stall', time: '07:00', remind: true },
        { day: 21, title: 'Xmas cake batch', time: '09:00', remind: true },
      ],
      leads: {
        new: [
          { name: 'Elena V.', source: 'Instagram DM', signal: 'Asked about gluten-free' },
          { name: 'Officeworks Granville', source: 'Facebook', signal: 'Catering quote' },
        ],
        warm: [
          { name: 'Noah & partner', source: 'Website', signal: 'Wedding tasting booked' },
        ],
        won: [
          { name: 'Sunrise Cafe', source: 'Walk-in', signal: 'Weekly muffin order' },
        ],
        lost: [
          { name: 'City Events Co', source: 'Email', signal: 'Budget cut' },
        ],
      },
      customers: [
        { name: 'Sunrise Cafe', email: 'orders@sunrise.example', phone: '02 9000 0201', notes: 'Weekly muffins · invoice Fridays', last: '1 Dec 2026' },
        { name: 'Noah & partner', email: 'noah@example.com', phone: '0400 000 201', notes: 'Wedding tasting 7 Dec', last: '28 Nov 2026' },
        { name: 'Elena V.', email: 'elena@example.com', phone: '0400 000 202', notes: 'GF cupcakes enquiry', last: '2 Dec 2026' },
        { name: 'Officeworks Granville', email: 'events@ow.example', phone: '02 9000 0202', notes: 'Catering quote pending', last: '30 Nov 2026' },
      ],
      products: [
        { name: 'Cupcake (each)', price: 4.5, cat: 'Cakes', sku: 'CK-CUP' },
        { name: 'Celebration cake 8"', price: 65, cat: 'Cakes', sku: 'CK-8' },
        { name: 'Wedding cake (from)', price: 350, cat: 'Cakes', sku: 'CK-WED' },
        { name: 'Muffin tray (12)', price: 36, cat: 'Catering', sku: 'CK-MUF12' },
        { name: 'Custom consult', price: 0, cat: 'Service', sku: 'CK-CONS' },
      ],
      website: { url: '(coming soon)', status: 'Not connected', note: 'Square Online / custom site embed will land here.' },
    });
  const BUYNOW_SAMPLE = () => ({
      id: 'biz_buynow',
      name: 'Buynow',
      kind: 'Retail · Square',
      colour: '#7c3aed',
      stats: { revenue: 0, orders: 0, leads: 0, bookings: 0, engagement: '—' },
      social: {
        x: { views: 0, engagement: '—', leads: 0 },
        instagram: { views: 0, engagement: '—', leads: 0 },
        facebook: { views: 0, engagement: '—', leads: 0 },
        youtube: { views: 0, engagement: '—', leads: 0 },
        reddit: { views: 0, engagement: '—', leads: 0 },
      },
      channels: [
        { id: 'general', name: '# general' },
        { id: 'bookings', name: '# bookings' },
        { id: 'orders', name: '# orders' },
      ],
      messages: {
        general: [
          { who: 'You', when: 'Today', text: 'Import the Square exports (Integrations) to fill Customers, Products and Sales.', me: true },
        ],
        bookings: [],
        orders: [],
      },
      bookings: [],
      leads: { new: [], warm: [], won: [], lost: [] },
      customers: [],
      products: [],
      website: { url: '(not connected)', status: 'Not connected', note: 'Square Online / custom site embed will land here.' },
    });
  const AUTOPROD_BIZ = () => ({
    id: 'biz_autoprod', name: 'Autoprod', kind: 'Business', colour: '#6d28d9',
    stats: { revenue: 0, orders: 0, leads: 0, bookings: 0, engagement: '—' },
    social: {
      x: { views: 0, engagement: '—', leads: 0 }, instagram: { views: 0, engagement: '—', leads: 0 },
      facebook: { views: 0, engagement: '—', leads: 0 }, youtube: { views: 0, engagement: '—', leads: 0 }, reddit: { views: 0, engagement: '—', leads: 0 },
    },
    channels: [{ id: 'general', name: '# general' }, { id: 'bookings', name: '# bookings' }, { id: 'orders', name: '# orders' }],
    messages: { general: [], bookings: [], orders: [] },
    bookings: [],
    leads: { new: [], warm: [], won: [], lost: [] },
    customers: [], products: [],
    website: { url: '(not connected)', status: 'Not connected', note: 'Website panel will land here.' },
  });
  const zeroSocial = (soc) => { Object.keys(soc || {}).forEach((p) => { soc[p] = { views: 0, engagement: '—', leads: 0 }; }); };
  /* Build the business list for this mode. In live mode: drop Prepline, add Autoprod, and empty every
     built-in sample list (customers, products, leads, calendar reminders, chat messages, stats). */
  function prepareBusinesses(list) {
    if (!LIVE) return list;
    const byId = {}; list.forEach((b) => { byId[b.id] = b; });
    if (!byId.biz_autoprod) byId.biz_autoprod = AUTOPROD_BIZ();
    const out = LIVE_BIZ_IDS.map((id) => byId[id]).filter(Boolean);
    out.forEach((b) => {
      b.customers = []; b.products = [];
      b.leads = { new: [], warm: [], won: [], lost: [] };
      b.bookings = [];
      b.messages = { general: [], bookings: [], orders: [] };
      (b.channels || []).forEach((c) => { if (!b.messages[c.id]) b.messages[c.id] = []; });
      b.stats = { revenue: 0, orders: 0, leads: 0, bookings: 0, engagement: '—' };
      zeroSocial(b.social);
      b.sample = false;
    });
    return out;
  }

  /* ---------- EXAMPLE / seed detection ---------- */
  const SEED_ID = /^(?:[a-z]{2,4}_ex\d*_|ex_)/;
  const SEED_CUSTOMER_EMAILS = new Set(['avery@example.com', 'harper@example.com', 'reese@example.com', 'taylor@example.com',
    'ops@lakeview.example', 'it@harbour.example', 'admin@centralprep.example',
    'orders@sunrise.example', 'noah@example.com', 'elena@example.com', 'events@ow.example']);
  const SEED_SKUS = new Set(['WC-SOLO', 'WC-START', 'WC-PRO', 'WC-STUDIO', 'PL-STD', 'PL-PREM', 'PL-SITE', 'CK-CUP', 'CK-8', 'CK-WED', 'CK-MUF12', 'CK-CONS']);
  const isSeedId = (id) => typeof id === 'string' && SEED_ID.test(id);
  const flagged = (x) => !!(x && (x.example === true || x.source === 'example' || isSeedId(x.id)));
  const isSeedCustomer = (c) => !!c && (c.example === true || (typeof c.id === 'string' && c.id.indexOf('ct_s_') === 0) || SEED_CUSTOMER_EMAILS.has(String(c.email || '').toLowerCase()));
  const isSeedProduct = (p) => !!p && (p.example === true || (SEED_SKUS.has(p.sku) && p.source !== 'square'));
  const isSeedSale = (s) => !!s && (flagged(s) || /^EXAMPLE-/.test(String(s.txnId || '')) || /EXAMPLE seed/.test(String(s.note || '')));
  const isSeedLog = (l) => !!l && /EXAMPLE/i.test(JSON.stringify(l));

  function drop(arr, pred, report, label) {
    if (!Array.isArray(arr)) return arr;
    const keep = arr.filter((x) => !pred(x));
    const n = arr.length - keep.length;
    if (n && report) report[label] = (report[label] || 0) + n;
    return keep;
  }

  /* Clean one business's stored data in place. Returns counts of removed records by kind. */
  function cleanBusiness(bizId, stores, report) {
    const r = report || {};
    const sq = stores.square && stores.square[bizId];
    if (sq) {
      sq.customers = drop(sq.customers, isSeedCustomer, r, 'contacts');
      sq.products = drop(sq.products, isSeedProduct, r, 'products');
      sq.sales = drop(sq.sales, isSeedSale, r, 'sales');
      sq.log = drop(sq.log, isSeedLog, r, 'import log');
    }
    const so = stores.social && stores.social[bizId];
    if (so) {
      so.posts = drop(so.posts, flagged, r, 'social posts');
      so.daily = drop(so.daily, flagged, r, 'social daily rows');
      so.engagement = drop(so.engagement, flagged, r, 'comments / DMs');
      so.log = drop(so.log, isSeedLog, r, 'import log');
      so.leads = drop(so.leads, flagged, r, 'social leads');
    }
    const cr = stores.crm && stores.crm[bizId];
    if (cr) {
      cr.leads = drop(cr.leads, flagged, r, 'leads');
      cr.tasks = drop(cr.tasks, flagged, r, 'follow-ups');
      cr.timeline = drop(cr.timeline, flagged, r, 'timeline entries');
      cr.segments = drop(cr.segments, flagged, r, 'segments');
      cr.sequences = drop(cr.sequences, flagged, r, 'sequences');
      cr.campaigns = drop(cr.campaigns, flagged, r, 'campaign drafts');
      if (Array.isArray(cr.owners)) cr.owners = Array.from(new Set(cr.owners.map((o) => (o === 'Gerard' ? 'Me' : o))));
      (cr.leads || []).forEach((l) => { if (l && l.owner === 'Gerard') l.owner = 'Me'; });
    }
    const wk = stores.work && stores.work[bizId];
    if (wk) {
      (wk.boards || []).forEach((b) => { b.items = drop(b.items, flagged, r, 'board items'); });
      wk.boards = drop(wk.boards, flagged, r, 'boards');
      wk.bookings = drop(wk.bookings, flagged, r, 'bookings');
      wk.bookingTypes = drop(wk.bookingTypes, flagged, r, 'booking types');
      wk.staff = drop(wk.staff, flagged, r, 'staff');
      // owner default: the prototype auto-set "Gerard"; live default is "Me"
      if (wk.me === 'Gerard' || (wk.people || []).includes('Gerard')) {
        if (wk.me === 'Gerard') wk.me = 'Me';
        wk.people = (wk.people || []).map((p) => (p === 'Gerard' ? 'Me' : p));
        renamePerson(wk, 'Gerard', 'Me');
        r.ownerRenamed = (r.ownerRenamed || 0) + 1;
      }
      wk.people = Array.from(new Set(wk.people || []));
    }
    return r;
  }

  function readStores() {
    const stores = {};
    DATA_STORES.forEach((n) => { stores[n] = getJSON(n, {}); });
    return stores;
  }
  function writeStores(stores) {
    DATA_STORES.forEach((n) => { if (stores[n] && typeof stores[n] === 'object') setJSON(n, stores[n]); });
  }

  /* Rename a person inside board item owner values, comments and activity stamps. */
  function renamePerson(wk, from, to) {
    (wk.boards || []).forEach((bd) => {
      const personCols = (bd.columns || []).filter((c) => c.type === 'person').map((c) => c.id);
      (bd.items || []).forEach((it) => {
        personCols.forEach((cid) => { if (it.values && it.values[cid] === from) it.values[cid] = to; });
        (it.comments || []).forEach((c) => { if (c && c.by === from) c.by = to; });
        (it.activity || []).forEach((a) => { if (a && a.by === from) a.by = to; });
      });
    });
  }

  /* Count stored records (data lists only; ignores stages / owners / settings) for one business. */
  const RECORD_LISTS = {
    square: ['customers', 'products', 'sales'],
    social: ['posts', 'daily', 'engagement', 'leads'],
    crm: ['leads', 'tasks', 'timeline', 'segments', 'sequences', 'campaigns'],
    work: ['bookings', 'bookingTypes', 'staff'],
  };
  function recordsLeft(bizId, stores) {
    let n = 0;
    Object.keys(RECORD_LISTS).forEach((s) => {
      const b = stores[s] && stores[s][bizId];
      if (!b) return;
      RECORD_LISTS[s].forEach((k) => { if (Array.isArray(b[k])) n += b[k].length; });
    });
    const wk = stores.work && stores.work[bizId];
    if (wk && Array.isArray(wk.boards)) wk.boards.forEach((bd) => { n += 1 + (bd.items || []).length; });
    return n;
  }

  /* Live-mode clean-up, run once per browser on the first v0.8.0 load (and harmlessly idempotent after). */
  const CLEAN_FLAG = 'live_clean_v080';
  function liveCleanup() {
    if (!LIVE) return null;
    const stores = readStores();
    const report = { removedBusinesses: [], removed: {}, at: new Date().toISOString() };
    const bizIds = new Set();
    DATA_STORES.forEach((n) => Object.keys(stores[n] || {}).forEach((id) => bizIds.add(id)));
    bizIds.forEach((id) => {
      if (RETIRED_BIZ_IDS.includes(id) || (!LIVE_BIZ_IDS.includes(id) && /^biz_/.test(id) && id !== 'biz_autoprod')) {
        // strip EXAMPLE records from the retired business first; keep it only if he created something there
        const r = {};
        cleanBusiness(id, stores, r);
        const rest = recordsLeft(id, stores);
        if (rest > 0) { report.retiredKept = report.retiredKept || {}; report.retiredKept[id] = rest; return; }
        DATA_STORES.forEach((n) => { if (stores[n] && stores[n][id] != null) delete stores[n][id]; });
        report.removedBusinesses.push(id);
        return;
      }
      cleanBusiness(id, stores, report.removed);
    });
    writeStores(stores);
    removeRaw('testlink');
    const prev = getJSON(CLEAN_FLAG, null);
    if (prev && prev.runs) { report.runs = prev.runs + 1; report.firstAt = prev.firstAt || prev.at; } else { report.runs = 1; report.firstAt = report.at; }
    setJSON(CLEAN_FLAG, report);
    return report;
  }

  /* Pre-clean copy of test-link-era data (old autoprod_hub_* keys, captured before any migration) so the
     clean-up can never lose something he typed, e.g. his own records under the retired Prepline business.
     backup.js moves this copy into the IndexedDB snapshot list. */
  const PRECLEAN = 'preclean_v080';
  const preclean = (() => {
    const s = ls(); if (!s || !LIVE) return null;
    try {
      if (s.getItem(key(PRECLEAN)) != null) return null; // already captured
      // only a browser that used the test link / prototype (old un-namespaced keys) gets a pre-clean copy
      const legacyPresent = Object.keys(LEGACY).some((n) => s.getItem(LEGACY[n]) != null);
      if (!legacyPresent) return null;
      const stores = {}; let found = false;
      DATA_STORES.forEach((n) => {
        const raw = s.getItem(LEGACY[n]) != null ? s.getItem(LEGACY[n]) : s.getItem(key(n));
        if (raw == null) return;
        found = true;
        try { stores[n] = JSON.parse(raw) || {}; } catch (e) { stores[n] = {}; }
      });
      if (!found) return null;
      const copy = { at: new Date().toISOString(), stores };
      s.setItem(key(PRECLEAN), JSON.stringify(copy));
      return copy;
    } catch (e) { return null; }
  })();

  /* ---------- v0.8.1: merge "A Cup of Cake by Pau" (biz_cake) + "Buynow" (biz_buynow) into Bypau ---------- */
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const lc = (s) => String(s == null ? '' : s).trim().toLowerCase();
  const digits = (s) => String(s || '').replace(/\D/g, '').replace(/^61/, '0');
  function fillBlanks(target, src) {
    Object.keys(src || {}).forEach((k) => {
      const a = target[k], b = src[k];
      if (Array.isArray(b)) { if (Array.isArray(a)) target[k] = a.concat(b.filter((x) => !a.some((y) => JSON.stringify(y) === JSON.stringify(x)))); else if (a == null) target[k] = clone(b); }
      else if (b && typeof b === 'object') { if (a && typeof a === 'object') fillBlanks(a, b); else if (a == null) target[k] = clone(b); }
      else if ((a === '' || a == null) && b !== '' && b != null) target[k] = b;
    });
  }
  /* Merge list `src` into list `dst` in place. keyFns: functions returning dedupe keys; remap collects old id -> kept id. */
  function mergeList(dst, src, keyFns, remap, report, label) {
    if (!Array.isArray(src)) return dst;
    dst = Array.isArray(dst) ? dst : [];
    const index = new Map();
    const keysOf = (x) => keyFns.flatMap((f) => { const k = f(x); return k ? [k] : []; });
    dst.forEach((x) => keysOf(x).forEach((k) => { if (!index.has(k)) index.set(k, x); }));
    src.forEach((x) => {
      const hit = keysOf(x).map((k) => index.get(k)).find(Boolean);
      if (hit) {
        if (remap && x && x.id && hit.id && x.id !== hit.id) remap[x.id] = hit.id;
        fillBlanks(hit, x);
        if (report) report[label + ' duplicates merged'] = (report[label + ' duplicates merged'] || 0) + 1;
      } else {
        const c = clone(x); dst.push(c);
        keysOf(c).forEach((k) => { if (!index.has(k)) index.set(k, c); });
        if (report) report[label + ' moved'] = (report[label + ' moved'] || 0) + 1;
      }
    });
    return dst;
  }
  const byId = (x) => (x && x.id) || '';
  const contactKeys = [(x) => byId(x) && 'id:' + x.id, (x) => x && x.squareId && 'sq:' + x.squareId,
    (x) => x && lc(x.email) && 'em:' + lc(x.email), (x) => x && digits(x.phone).length >= 8 && 'ph:' + digits(x.phone)];
  const productKeys = [(x) => byId(x) && 'id:' + x.id, (x) => x && x.squareToken && 'tok:' + x.squareToken, (x) => x && lc(x.sku) && 'sku:' + lc(x.sku)];
  const saleKeys = [(x) => byId(x) && 'id:' + x.id, (x) => x && x.txnId && 'txn:' + x.txnId];
  const socialPostKeys = [(x) => x && x.key && 'key:' + x.key, (x) => byId(x) && 'id:' + x.id];
  const dailyKeys = [(x) => x && 'd:' + x.platform + '|' + x.date];
  const nameKeys = [(x) => byId(x) && 'id:' + x.id, (x) => x && lc(x.name) && 'nm:' + lc(x.name)];
  const logKeys = [(x) => x && 'l:' + JSON.stringify(x)];

  function mergeSquare(dst, src, remap, report) {
    dst.customers = mergeList(dst.customers, src.customers, contactKeys, remap, report, 'contacts');
    dst.products = mergeList(dst.products, src.products, productKeys, remap, report, 'products');
    dst.sales = mergeList(dst.sales, src.sales, saleKeys, remap, report, 'sales');
    dst.log = mergeList(dst.log, src.log, logKeys, null, null);
  }
  function mergeSocial(dst, src, remap, report) {
    dst.posts = mergeList(dst.posts, src.posts, socialPostKeys, remap, report, 'social posts');
    dst.daily = mergeList(dst.daily, src.daily, dailyKeys, null, report, 'social daily rows');
    dst.engagement = mergeList(dst.engagement, src.engagement, [(x) => byId(x) && 'id:' + x.id], remap, report, 'comments / DMs');
    dst.leads = mergeList(dst.leads, src.leads, [(x) => byId(x) && 'id:' + x.id], remap, report, 'social leads');
    dst.log = mergeList(dst.log, src.log, logKeys, null, null);
    if (src.owners && typeof src.owners === 'object') { dst.owners = dst.owners || {}; Object.keys(src.owners).forEach((k) => { if (!dst.owners[k]) dst.owners[k] = src.owners[k]; }); }
  }
  function mergeCrm(dst, src, remap, report) {
    // stages: same stage ids in both (defaults); custom stages matched by id then name
    const stageRemap = {};
    (src.stages || []).forEach((s) => {
      const hit = (dst.stages || []).find((d) => d.id === s.id) || (dst.stages || []).find((d) => lc(d.name) === lc(s.name));
      if (hit) { if (hit.id !== s.id) stageRemap[s.id] = hit.id; } else { dst.stages = dst.stages || []; dst.stages.push(clone(s)); }
    });
    const srcLeads = clone(src.leads || []);
    srcLeads.forEach((l) => { if (stageRemap[l.stage]) l.stage = stageRemap[l.stage]; (l.history || []).forEach((h) => { if (stageRemap[h.stage]) h.stage = stageRemap[h.stage]; }); });
    dst.leads = mergeList(dst.leads, srcLeads, [(x) => byId(x) && 'id:' + x.id, (x) => x && lc(x.email) && 'em:' + lc(x.email),
      (x) => x && digits(x.phone).length >= 8 && 'ph:' + digits(x.phone)], remap, report, 'leads');
    ['tasks', 'timeline', 'fieldDefs', 'segments', 'sequences', 'campaigns'].forEach((k) => {
      dst[k] = mergeList(dst[k], src[k], [(x) => byId(x) && 'id:' + x.id], remap, report, 'crm ' + k);
    });
    dst.dismissed = mergeList(dst.dismissed, src.dismissed, [(x) => 'v:' + JSON.stringify(x)], null, null);
    dst.mergeLog = mergeList(dst.mergeLog, src.mergeLog, [(x) => 'v:' + JSON.stringify(x)], null, null);
    dst.owners = Array.from(new Set((dst.owners || []).concat(src.owners || [])));
    if (src.migrated) { dst.migrated = dst.migrated || {}; Object.keys(src.migrated).forEach((k) => { if (Array.isArray(src.migrated[k])) dst.migrated[k] = Array.from(new Set((dst.migrated[k] || []).concat(src.migrated[k]))); else if (dst.migrated[k] == null) dst.migrated[k] = src.migrated[k]; }); }
  }
  function mergeWork(dst, src, remap, report) {
    // boards: same id -> merge items/groups; otherwise keep both (rename on name clash)
    (src.boards || []).forEach((sb) => {
      dst.boards = dst.boards || [];
      const hit = dst.boards.find((d) => d.id === sb.id);
      if (hit) {
        hit.groups = mergeList(hit.groups, sb.groups, [(x) => byId(x) && 'id:' + x.id], null, null);
        hit.columns = mergeList(hit.columns, sb.columns, [(x) => byId(x) && 'id:' + x.id], null, null);
        hit.items = mergeList(hit.items, sb.items, [(x) => byId(x) && 'id:' + x.id], remap, report, 'board items');
      } else {
        const c = clone(sb);
        if (dst.boards.some((d) => lc(d.name) === lc(c.name))) c.name = c.name + ' (merged)';
        dst.boards.push(c);
        if (report) report['boards moved'] = (report['boards moved'] || 0) + 1;
      }
    });
    ['bookingTypes', 'staff', 'bookings'].forEach((k) => {
      dst[k] = mergeList(dst[k], src[k], [(x) => byId(x) && 'id:' + x.id], remap, report, k);
    });
    dst.people = Array.from(new Set((dst.people || []).concat(src.people || [])));
    if (!dst.me && src.me) dst.me = src.me;
  }
  /* Point references (contactId, leadId, …) at the kept record when a duplicate was merged away. */
  function applyRemap(obj, remap) {
    if (!obj || typeof obj !== 'object' || !Object.keys(remap).length) return;
    const REF = ['contactId', 'customerId', 'leadId', 'boardId', 'typeId', 'staffId', 'groupId', 'segmentId'];
    if (Array.isArray(obj)) { obj.forEach((x) => applyRemap(x, remap)); return; }
    Object.keys(obj).forEach((k) => {
      const v = obj[k];
      if (typeof v === 'string' && REF.includes(k) && remap[v]) obj[k] = remap[v];
      else if (v && typeof v === 'object') applyRemap(v, remap);
    });
  }
  function mergeBypau() {
    if (!LIVE) return null;
    const stores = readStores();
    const present = BYPAU_SOURCES.filter((id) => DATA_STORES.some((n) => stores[n] && stores[n][id] != null));
    if (!present.length) return null;
    const report = { mergedFrom: present, counts: {}, at: new Date().toISOString() };
    const remap = {};
    const mergers = { square: mergeSquare, social: mergeSocial, crm: mergeCrm, work: mergeWork };
    BYPAU_SOURCES.forEach((srcId) => {
      DATA_STORES.forEach((n) => {
        const st = stores[n]; if (!st || st[srcId] == null) return;
        if (n === 'ux') { if (st[BYPAU] == null) st[BYPAU] = st[srcId]; else fillBlanks(st[BYPAU], st[srcId]); delete st[srcId]; return; }
        if (st[BYPAU] == null) { st[BYPAU] = st[srcId]; delete st[srcId]; return; }   // first source: just move
        mergers[n](st[BYPAU], st[srcId], remap, report.counts);
        delete st[srcId];
      });
    });
    DATA_STORES.forEach((n) => { if (stores[n] && stores[n][BYPAU]) applyRemap(stores[n][BYPAU], remap); });
    report.remappedIds = Object.keys(remap).length;
    writeStores(stores);
    setJSON('bypau_merge_v081', report);
    return report;
  }

  migrateLegacyKeys();
  const startupMerge = LIVE ? mergeBypau() : null;
  const startupCleanup = liveCleanup();

  root.HubStore = {
    startupCleanup,
    startupMerge,
    buynowSample: BUYNOW_SAMPLE,
    cakeSample: CAKE_SAMPLE,
    mergeBypau,
    preclean: () => getJSON(PRECLEAN, null),
    clearPreclean: () => removeRaw(PRECLEAN),
    PREFIX, LEGACY, DATA_STORES, LIVE_BIZ_IDS, RETIRED_BIZ_IDS,
    live: LIVE, samples: !LIVE,
    key, getRaw, setRaw, removeRaw, getJSON, setJSON,
    migrateLegacyKeys, migratedKeys,
    prepareBusinesses, liveCleanup, cleanBusiness,
    readStores, writeStores,
    isSeed: { flagged, customer: isSeedCustomer, product: isSeedProduct, sale: isSeedSale },
  };
})(typeof window !== 'undefined' ? window : globalThis);
