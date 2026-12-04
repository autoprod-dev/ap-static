/* Autoprod Hub v0.8.2 — business starter data (real, non-secret business facts only; no EXAMPLE records,
   no contacts, no sales). Loads after storage.js and before app.js so the app picks the seeded stores up.
   - Live mode only (?dev=samples keeps the prototype samples for tests).
   - Auto-applies ONCE per browser (flag aphub:starter_seed_v082) when the live store has none of his own
     records (empty businesses / starter structure only). Settings › "Load business starter data" re-applies
     it at any time. Both are idempotent and never overwrite or delete anything he created: starter boards,
     booking types and profile fields are added only when missing (matched by stable starter ids / names).
   - Privacy: no private hashed program links are bundled; private programs say "Open from your Launchpad".
     The Bypau pickup street address is not included (not published on bypau.square.site). */
(function (root) {
  'use strict';
  const HS = root.HubStore;
  if (!HS) return;
  const FLAG = 'starter_seed_v082';
  const PROFILES = 'profiles';      // aphub:profiles { bizId: {...} }
  const PROGRAMS = 'programs';      // aphub:programs [ ... ]

  const PROFILE_DATA = {
    biz_bypau: {
      name: 'Bypau',
      tagline: 'Classic Filipino cakes and home-made Filipino treats',
      kind: 'Cakes · online pre-order',
      facts: [
        ['Ordering', 'Online pre-order only'],
        ['Lead time', 'Book 5+ days ahead'],
        ['Availability', 'Limited spots'],
        ['Shop', 'No walk-in shop yet'],
        ['Pickup / delivery', 'Pick-up and delivery on pre-orders — Granville (map of location shown at checkout)'],
      ],
      links: [
        { label: 'Order online (Square)', url: 'https://bypau.square.site', kind: 'order' },
        { label: 'Order page', url: 'https://bypau.square.site/s/order', kind: 'order' },
      ],
      socials: [
        { platform: 'instagram', label: 'Instagram', handle: '@acupofcakebypau', url: 'https://www.instagram.com/acupofcakebypau/' },
        { platform: 'facebook', label: 'Facebook Page', handle: 'acupofcakebypau', url: 'https://www.facebook.com/acupofcakebypau' },
      ],
    },
    biz_wc: {
      name: 'WeightClass HQ',
      tagline: 'Fitness app for coaches and solo trainees',
      kind: 'Fitness app',
      facts: [
        ['Website', 'weightclassonline.com.au'],
        ['Program status', 'Live'],
      ],
      links: [
        { label: 'Website', url: 'https://www.weightclassonline.com.au', kind: 'website' },
      ],
      socials: [
        { platform: 'x', label: 'X', handle: '@WeightClassHQ', url: 'https://x.com/WeightClassHQ' },
        { platform: 'instagram', label: 'Instagram', handle: '@weightclasshq', url: 'https://www.instagram.com/weightclasshq/' },
        { platform: 'youtube', label: 'YouTube', handle: '@autoprodhq', url: 'https://www.youtube.com/@autoprodhq' },
        { platform: 'facebook', label: 'Facebook Page', handle: '', url: '' },
      ],
    },
    biz_autoprod: {
      name: 'Autoprod',
      tagline: 'Programs company — every program, one tap away',
      kind: 'Programs company',
      facts: [
        ['Business email', 'autoprod.help@gmail.com'],
      ],
      links: [
        { label: 'Email', url: 'mailto:autoprod.help@gmail.com', kind: 'email' },
      ],
      socials: [],
    },
  };

  // From Launchpad programs.json (read 4 Dec 2026). Private (hashed ap-static) links are deliberately not bundled.
  const PROGRAM_LIST = [
    { id: 'weightclass', name: 'WeightClass HQ', description: 'Fitness app for coaches and solo trainees (v1.23.39): food logging, Snap meals, team challenges, an opt-in client Feed and verified coach ratings.',
      status: 'Live', category: 'Business', version: 'v1.23.39', url: 'https://www.weightclassonline.com.au', icon: '💪' },
    { id: 'prepline-2027', name: 'Prepline 2027', description: 'New Prepline interface, with a universal importer and one-page checklist prints.',
      status: 'Live', category: 'Work & Kitchen', version: '', url: 'https://autoprod-dev.github.io/prepline-2027/', icon: '✨' },
    { id: 'proximity', name: 'Proximity', description: 'Flags only research-backed 90%+ picks, with the predicted winner in gold for Ladbrokes. Live AU odds, a daily lucky pick, tracked calls and a local bet ledger.',
      status: 'Live', category: 'Money & Home', version: 'v9.1.1', url: 'https://autoprod-dev.github.io/proximity/', icon: '🎯' },
    { id: 'ward-run', name: 'Fluid Run', description: 'Phone app for the daily fluid run: ward lists, trolleys, stock and Sales data.',
      status: 'Live', category: 'Work & Kitchen', version: 'v1.10.2', url: '', icon: '📦' },
    { id: 'achiever', name: 'Achiever', description: 'Speak or type a goal and get a step-by-step plan that favours the highest chance of success and the shortest realistic time.',
      status: 'Live', category: 'Tools', version: 'v1.2.0', url: '', icon: '🏆' },
    { id: 'dairy-stocktake', name: 'Stocktake', description: 'Photo or video the coolroom or shelves; AI reads labels and counts stock. Exports an Excel or PDF stocktake sheet.',
      status: 'Prototype', category: 'Work & Kitchen', version: 'v1.3.2', url: '', icon: '🧊' },
  ];

  const STATUS_LABELS = [
    { id: 'lb_todo', name: 'Not started', color: '#64748b' }, { id: 'lb_doing', name: 'Working on it', color: '#b45309' },
    { id: 'lb_stuck', name: 'Stuck', color: '#be123c' }, { id: 'lb_done', name: 'Done', color: '#047857', done: true },
  ];
  const PROG_STATUS_LABELS = [
    { id: 'lb_live', name: 'Live', color: '#047857', done: true }, { id: 'lb_proto', name: 'Prototype', color: '#b45309' },
    { id: 'lb_test', name: 'Test', color: '#1d4ed8' }, { id: 'lb_planned', name: 'Planned', color: '#64748b' },
  ];
  const columns = (statusLabels) => [
    { id: 'c_status', type: 'status', title: 'Status', labels: statusLabels },
    { id: 'c_owner', type: 'person', title: 'Owner' },
    { id: 'c_due', type: 'date', title: 'Due date' },
    { id: 'c_text', type: 'text', title: 'Notes' },
    { id: 'c_tags', type: 'tags', title: 'Tags' },
  ];
  const now = () => new Date().toISOString().slice(0, 16);

  function board(id, name, color, groups, items, statusLabels) {
    return { id, name, starter: true, createdAt: now(), color, columns: columns(statusLabels || STATUS_LABELS),
      groups: groups.map((g, i) => ({ id: id + '_g' + (i + 1), name: g, color })),
      items: items.map((it, i) => ({ id: id + '_i' + (i + 1), groupId: id + '_g' + (it.g || 1), name: it.name, values: it.values || {},
        starter: true, createdAt: now(), subtasks: [], checklist: [], comments: [], activity: [] })) };
  }

  const BOARDS = {
    biz_bypau: [board('bd_starter_bypau_orders', 'Bypau orders', '#b45309', ['Order rules', 'Orders'], [
      { g: 1, name: 'Online pre-order only', values: { c_text: 'Orders are taken online at bypau.square.site (pre-orders only).' } },
      { g: 1, name: 'Book 5+ days ahead', values: { c_text: 'Booking lead time: at least 5 days before the pickup / delivery date.' } },
      { g: 1, name: 'Limited spots', values: { c_text: 'Limited number of orders per day — close a date when it is full.' } },
      { g: 1, name: 'No walk-in shop', values: { c_text: 'No physical shop yet. Pick-up and delivery on pre-orders, Granville (map shown at checkout).' } },
    ])],
    biz_autoprod: [board('bd_starter_programs', 'Programs', '#6d28d9', ['Programs'],
      PROGRAM_LIST.map((p) => ({ g: 1, name: p.name, values: { c_status: p.status === 'Live' ? 'lb_live' : p.status === 'Prototype' ? 'lb_proto' : 'lb_test',
        c_text: [p.version, p.category, p.description].filter(Boolean).join(' · ') } })), PROG_STATUS_LABELS)],
    biz_wc: [board('bd_starter_wc_content', 'WeightClass HQ content & marketing', '#f97316', ['Ideas', 'Planned', 'Published'], [
      { g: 1, name: 'Content ideas for X @WeightClassHQ', values: { c_text: 'Collect post ideas here.' } },
      { g: 1, name: 'Content ideas for Instagram @weightclasshq', values: { c_text: 'Collect post and reel ideas here.' } },
      { g: 1, name: 'Content ideas for YouTube @autoprodhq', values: { c_text: 'Collect video ideas here.' } },
    ])],
  };

  const BOOKING_TYPES = {
    biz_bypau: [{ id: 'bt_starter_bypau_pickup', name: 'Pre-order pickup (Granville)', duration: 15, buffer: 0, price: 0, color: '#b45309',
      notes: 'Pre-orders only · book 5+ days ahead · limited spots', starter: true }],
  };

  const STARTER_STAGES = [
    { id: 'st_new', name: 'New', kind: 'open', prob: 10 }, { id: 'st_contacted', name: 'Contacted', kind: 'open', prob: 20 },
    { id: 'st_qualified', name: 'Qualified', kind: 'open', prob: 50 }, { id: 'st_won', name: 'Won', kind: 'won', prob: 100 },
    { id: 'st_lost', name: 'Lost', kind: 'lost', prob: 0 },
  ];

  function isStarter(x) { return !!(x && (x.starter === true || /^bd_starter_|^bt_starter_/.test(String(x.id || '')))); }

  /* Does the live store hold any of his own records (ignoring starter structure)? */
  function hasOwnRecords() {
    const stores = HS.readStores();
    let n = 0;
    ['square', 'social', 'crm'].forEach((s) => {
      Object.keys(stores[s] || {}).forEach((biz) => {
        const b = stores[s][biz]; if (!b || typeof b !== 'object') return;
        Object.keys(b).forEach((k) => { if (Array.isArray(b[k]) && !['stages', 'owners'].includes(k)) n += b[k].filter((x) => !isStarter(x)).length; });
      });
    });
    Object.keys(stores.work || {}).forEach((biz) => {
      const w = stores.work[biz]; if (!w) return;
      (w.boards || []).forEach((bd) => { if (!isStarter(bd)) n += 1; n += (bd.items || []).filter((x) => !isStarter(x)).length; });
      n += (w.bookings || []).length;
      n += (w.bookingTypes || []).filter((x) => !isStarter(x)).length;
      n += (w.staff || []).length;
    });
    return n > 0;
  }

  function apply() {
    const report = { boards: 0, bookingTypes: 0, stages: 0, profiles: 0, programs: 0 };
    const stores = HS.readStores();
    stores.work = stores.work || {}; stores.crm = stores.crm || {};
    Object.keys(BOARDS).forEach((biz) => {
      const w = (stores.work[biz] = stores.work[biz] || { v: 1, me: 'Me', people: ['Me'], boards: [], bookingTypes: [], staff: [], bookings: [], seeded: false });
      w.boards = Array.isArray(w.boards) ? w.boards : [];
      BOARDS[biz].forEach((sb) => {
        if (!w.boards.some((b) => b.id === sb.id || String(b.name).toLowerCase() === sb.name.toLowerCase())) { w.boards.push(JSON.parse(JSON.stringify(sb))); report.boards++; }
      });
      w.bookingTypes = Array.isArray(w.bookingTypes) ? w.bookingTypes : [];
      (BOOKING_TYPES[biz] || []).forEach((bt) => {
        if (!w.bookingTypes.some((t) => t.id === bt.id || String(t.name).toLowerCase() === bt.name.toLowerCase())) { w.bookingTypes.push(JSON.parse(JSON.stringify(bt))); report.bookingTypes++; }
      });
    });
    ['biz_wc', 'biz_bypau', 'biz_autoprod'].forEach((biz) => {
      const c = (stores.crm[biz] = stores.crm[biz] || {});
      if (!Array.isArray(c.stages) || !c.stages.length) { c.stages = JSON.parse(JSON.stringify(STARTER_STAGES)); report.stages++; }
    });
    HS.writeStores(stores);
    // profiles + programs: fill missing fields only
    const prof = HS.getJSON(PROFILES, {}) || {};
    Object.keys(PROFILE_DATA).forEach((biz) => {
      const cur = prof[biz] || {};
      Object.keys(PROFILE_DATA[biz]).forEach((k) => { if (cur[k] == null || (Array.isArray(cur[k]) && !cur[k].length)) cur[k] = JSON.parse(JSON.stringify(PROFILE_DATA[biz][k])); });
      if (!prof[biz]) report.profiles++;
      prof[biz] = cur;
    });
    HS.setJSON(PROFILES, prof);
    const progs = HS.getJSON(PROGRAMS, null);
    if (!Array.isArray(progs) || !progs.length) { HS.setJSON(PROGRAMS, JSON.parse(JSON.stringify(PROGRAM_LIST))); report.programs = PROGRAM_LIST.length; }
    else {
      PROGRAM_LIST.forEach((p) => { if (!progs.some((x) => x.id === p.id)) { progs.push(JSON.parse(JSON.stringify(p))); report.programs++; } });
      HS.setJSON(PROGRAMS, progs);
    }
    return report;
  }

  let startup = null;
  if (HS.live) {
    const flag = HS.getJSON(FLAG, null);
    if (!flag) {
      const empty = !hasOwnRecords();
      if (empty) startup = apply();
      HS.setJSON(FLAG, { at: new Date().toISOString(), autoApplied: empty, report: startup });
    }
  }

  /* Display data: bundled defaults, with anything stored (and edited) on top. Display never depends on the
     seed having been applied, so a browser with his own records (no auto-seed) still shows profiles/programs. */
  function profilesForDisplay() {
    const stored = HS.getJSON(PROFILES, {}) || {}; const out = {};
    Object.keys(PROFILE_DATA).forEach((biz) => { out[biz] = Object.assign(JSON.parse(JSON.stringify(PROFILE_DATA[biz])), stored[biz] || {}); });
    Object.keys(stored).forEach((biz) => { if (!out[biz]) out[biz] = stored[biz]; });
    return out;
  }
  function programsForDisplay() {
    const stored = HS.getJSON(PROGRAMS, null);
    if (!Array.isArray(stored) || !stored.length) return JSON.parse(JSON.stringify(PROGRAM_LIST));
    const out = stored.slice();
    PROGRAM_LIST.forEach((p) => { if (!out.some((x) => x.id === p.id)) out.push(JSON.parse(JSON.stringify(p))); });
    return out;
  }

  root.HubStarter = { apply, hasOwnRecords, startup, profiles: profilesForDisplay, programs: programsForDisplay,
    storedProfiles: () => HS.getJSON(PROFILES, {}) || {},
    defaults: { profiles: PROFILE_DATA, programs: PROGRAM_LIST }, flag: FLAG };
})(window);
