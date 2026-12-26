/* Autoprod Hub — local prototype. Seed data is sample; Square CSV and social-export imports, and CRM / pipeline / follow-up / marketing-draft data, are real and kept in this browser. No live APIs. */
(function () {
  'use strict';
  const VERSION = '1.0.2';

  /** Demo tenant (multi-tenant SaaS shape). One account owns many businesses. */
  const TENANT = {
    id: 'ten_demo_001',
    name: 'Demo Agency Account',
    plan: 'pro',
    planLabel: 'Pro',
    status: 'trialing',
    trialDaysLeft: 12,
    seats: 5,
    seatsUsed: 3,
    businessesLimit: 5,
    whiteLabel: false,
    billingCurrency: 'aud',
  };

  const PLANS = [
    {
      id: 'starter', name: 'Starter', price: 79, cycle: 'mo',
      blurb: 'One business. CRM, calendar, products, basic dashboard.',
      features: ['1 business', 'Customers + leads', 'Calendar & bookings', 'Product catalogue', 'Email support'],
      businesses: 1, seats: 2, whiteLabel: false,
    },
    {
      id: 'pro', name: 'Pro', price: 149, cycle: 'mo', current: true,
      blurb: 'Multi-business toggle. Social, team chat, AI hooks.',
      features: ['Up to 5 businesses', 'Social monitoring (sample in v0.1)', 'Team chat', 'Leads pipeline', 'Square CSV import (live sync later)', 'AI team hooks'],
      businesses: 5, seats: 10, whiteLabel: false,
    },
    {
      id: 'business', name: 'Business', price: 249, cycle: 'mo',
      blurb: 'Unlimited businesses, white-label, website + AI control.',
      features: ['Unlimited businesses', 'White-label branding', 'Website integration', 'Full AI team control', 'Priority support', 'Roles & permissions'],
      businesses: Infinity, seats: 25, whiteLabel: true,
    },
  ];

  const BUSINESSES = [
    {
      id: 'biz_wc',
      name: 'WeightClass HQ',
      kind: 'Fitness SaaS',
      colour: '#0ea5e9',
      stats: { revenue: 4280, orders: 37, leads: 18, bookings: 12, engagement: '4.2%' },
      social: {
        x: { views: 12400, engagement: '3.8%', leads: 6 },
        instagram: { views: 8600, engagement: '5.1%', leads: 4 },
        facebook: { views: 3100, engagement: '2.4%', leads: 2 },
        youtube: { views: 19200, engagement: '6.0%', leads: 3 },
        reddit: { views: 5400, engagement: '7.2%', leads: 3 },
      },
      channels: [
        { id: 'general', name: '# general' },
        { id: 'bookings', name: '# bookings' },
        { id: 'orders', name: '# orders' },
      ],
      messages: {
        general: [
          { who: 'Alex (ops)', when: 'Yesterday 4:12 pm', text: 'Trial funnel looks healthy this week. Keep the social panel open on Mondays.' },
          { who: 'Sam (coach success)', when: 'Today 8:05 am', text: 'Two coaches asked about the What’s New for v1.23. I’ll reply after standup.' },
          { who: 'You', when: 'Today 8:11 am', text: 'Noted — leave the numbers as sample until the collector finishes.', me: true },
        ],
        bookings: [
          { who: 'Alex (ops)', when: 'Mon 2:40 pm', text: 'Onboarding call with Coach Mira locked for Thursday 10:00.' },
          { who: 'You', when: 'Mon 2:44 pm', text: 'Add a reminder 1 hour before.', me: true },
        ],
        orders: [
          { who: 'Sam (coach success)', when: 'Tue 11:20 am', text: 'Three Pro upgrades pending card — Stripe portal links sent.' },
        ],
      },
      bookings: [
        { day: 4, title: 'Coach Mira onboarding', time: '10:00', remind: true },
        { day: 5, title: 'Social stats review', time: '09:30', remind: true },
        { day: 8, title: 'Product walkthrough', time: '14:00', remind: false },
        { day: 12, title: 'Monthly coaching sync', time: '11:00', remind: true },
        { day: 18, title: 'Content batch plan', time: '16:00', remind: false },
      ],
      leads: {
        new: [
          { name: 'Jordan Lee', source: 'Instagram bio', signal: 'Visited pricing ×3' },
          { name: 'Casey Ng', source: 'X reply', signal: 'Asked about client limits' },
        ],
        warm: [
          { name: 'Riley Santos', source: 'YouTube', signal: 'Started trial yesterday' },
          { name: 'Morgan Blake', source: 'Referral', signal: 'Booked demo' },
        ],
        won: [
          { name: 'Avery Chen', source: 'Facebook', signal: 'Pro plan · active' },
        ],
        lost: [
          { name: 'Quinn Park', source: 'Reddit', signal: 'Chose competitor' },
        ],
      },
      customers: [
        { name: 'Avery Chen', email: 'avery@example.com', phone: '0400 000 101', notes: 'Pro plan · loves PB wall', last: '2 Dec 2026' },
        { name: 'Harper Diaz', email: 'harper@example.com', phone: '0400 000 102', notes: 'Starter · onboarding week 1', last: '1 Dec 2026' },
        { name: 'Reese Kim', email: 'reese@example.com', phone: '0400 000 103', notes: 'Studio · 2 coaches', last: '28 Nov 2026' },
        { name: 'Taylor Brooks', email: 'taylor@example.com', phone: '0400 000 104', notes: 'Trial ending in 3 days', last: '30 Nov 2026' },
      ],
      products: [
        { name: 'Solo plan', price: 24.9, cat: 'Subscription', sku: 'WC-SOLO' },
        { name: 'Starter plan', price: 44.9, cat: 'Subscription', sku: 'WC-START' },
        { name: 'Pro plan', price: 89.9, cat: 'Subscription', sku: 'WC-PRO' },
        { name: 'Studio plan', price: 149.9, cat: 'Subscription', sku: 'WC-STUDIO' },
      ],
      website: { url: 'https://www.weightclassonline.com.au', status: 'Live (external)', note: 'Public site stays separate; Hub will later sync trials and pricing CTAs.' },
    },
    {
      id: 'biz_prepline',
      name: 'Prepline',
      kind: 'Kitchen ops',
      colour: '#047857',
      stats: { revenue: 1860, orders: 54, leads: 9, bookings: 7, engagement: '3.1%' },
      social: {
        x: { views: 2200, engagement: '2.1%', leads: 1 },
        instagram: { views: 4100, engagement: '4.0%', leads: 3 },
        facebook: { views: 1800, engagement: '1.8%', leads: 1 },
        youtube: { views: 900, engagement: '3.2%', leads: 0 },
        reddit: { views: 600, engagement: '5.0%', leads: 1 },
      },
      channels: [
        { id: 'general', name: '# general' },
        { id: 'bookings', name: '# demos' },
        { id: 'orders', name: '# licences' },
      ],
      messages: {
        general: [
          { who: 'Jamie (product)', when: 'Yesterday 1:05 pm', text: 'Section 1 allocator demo went well. Send the trial codes from Hub once that module is live.' },
          { who: 'You', when: 'Yesterday 1:12 pm', text: 'Keep licences listed under Products for now.', me: true },
        ],
        bookings: [
          { who: 'Jamie (product)', when: 'Today 7:50 am', text: 'Kitchen walkthrough Friday 9:30 — need prep list sample.' },
        ],
        orders: [
          { who: 'Alex (ops)', when: 'Mon 5:00 pm', text: 'Two Premium licences renew next week.' },
        ],
      },
      bookings: [
        { day: 3, title: 'Kitchen walkthrough', time: '09:30', remind: true },
        { day: 6, title: 'Licence renewals', time: '10:00', remind: true },
        { day: 11, title: 'Allocator feedback', time: '15:00', remind: false },
        { day: 20, title: 'Ops monthly review', time: '13:00', remind: true },
      ],
      leads: {
        new: [
          { name: 'Northside Catering', source: 'Website form', signal: 'Asked about multi-site' },
        ],
        warm: [
          { name: 'Harbour Bistro Group', source: 'Instagram', signal: 'Booked demo' },
          { name: 'Central Prep Co', source: 'Referral', signal: 'Trial code issued' },
        ],
        won: [
          { name: 'Lakeview Kitchen', source: 'Facebook', signal: 'Premium · active' },
        ],
        lost: [],
      },
      customers: [
        { name: 'Lakeview Kitchen', email: 'ops@lakeview.example', phone: '02 9000 0101', notes: 'Premium · 1 site', last: '29 Nov 2026' },
        { name: 'Harbour Bistro Group', email: 'it@harbour.example', phone: '02 9000 0102', notes: 'Trial · 3 kitchens', last: '2 Dec 2026' },
        { name: 'Central Prep Co', email: 'admin@centralprep.example', phone: '02 9000 0103', notes: 'Standard · renewing', last: '20 Nov 2026' },
      ],
      products: [
        { name: 'Prepline Standard', price: 49, cat: 'Licence', sku: 'PL-STD' },
        { name: 'Prepline Premium', price: 99, cat: 'Licence', sku: 'PL-PREM' },
        { name: 'Extra site add-on', price: 29, cat: 'Add-on', sku: 'PL-SITE' },
      ],
      website: { url: '(demo site)', status: 'Placeholder', note: 'Website panel will embed booking widgets and licence signup.' },
    },
    {
      id: 'biz_bypau',
      name: 'Bypau',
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
    },
  ];

  /* v0.8.0: live mode (default) has no EXAMPLE seed data; ?dev=samples restores the sample businesses for tests. */
  const HS = window.HubStore;
  const LIVE = !HS || HS.live;
  if (HS && HS.samples) {
    // samples mode (?dev=samples, regression tests): show the old sample businesses separately, as before v0.8.1
    const cake = BUSINESSES.find((b) => b.id === 'biz_bypau');
    if (cake) {
      cake.id = 'biz_cake'; cake.name = 'A Cup of Cake by Pau';
      // built-in sample lists were emptied for live; bring the originals back for samples mode
      const orig = HS.cakeSample && HS.cakeSample();
      if (orig) ['customers', 'products', 'leads', 'bookings', 'messages', 'stats', 'social'].forEach((k) => { if (orig[k] != null) cake[k] = JSON.parse(JSON.stringify(orig[k])); });
    }
    if (!BUSINESSES.some((b) => b.id === 'biz_buynow')) BUSINESSES.push(HS.buynowSample());
  }
  if (HS) {
    const prepared = HS.prepareBusinesses(BUSINESSES).slice();
    BUSINESSES.length = 0;
    prepared.forEach((b) => BUSINESSES.push(b));
  }

  let state = {
    bizId: BUSINESSES[0].id,
    view: 'dashboard',
    channel: 'general',
    calMonth: 11, // Dec 2026 (0-indexed)
    calYear: 2026,
    customerQuery: '',
    productForm: false,
    salesQuery: '',
    sq: { files: [], tables: [], preview: null, result: null, error: '' },
    soc: freshSoc(),
  };

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n, cur = 'A$') => cur + Number(n).toLocaleString('en-AU', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const biz = () => BUSINESSES.find((b) => b.id === state.bizId) || BUSINESSES[0];


  /* ---------- local persistence for imported data (browser localStorage, per business) ---------- */
  const STORE_KEY = 'autoprod_hub_square_v1';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  let store = {};
  try { store = JSON.parse(HS.getRaw('square')) || {}; } catch (e) { store = {}; }
  const SEED = {};
  /* v0.6.0: sample customers get a stable id so boards, bookings and the CRM can link to them (Square-imported contacts already have one) */
  const ensureIds = (b) => (b.customers || []).forEach((c) => { if (!c.id) c.id = 'ct_s_' + window.HubCRM.hash(b.id + '|' + (c.email || c.name || '')); });
  BUSINESSES.forEach((b) => {
    ensureIds(b);
    SEED[b.id] = clone({ customers: b.customers, products: b.products });
    b.sales = [];
    b.importLog = [];
    const st = store[b.id];
    if (st) { b.customers = st.customers || []; b.products = st.products || []; b.sales = st.sales || []; b.importLog = st.log || []; ensureIds(b); }
  });
  function persist(b) {
    store[b.id] = { customers: b.customers, products: b.products, sales: b.sales, log: b.importLog };
    if (!HS.setRaw('square', JSON.stringify(store))) toast('Could not save in this browser (storage full or blocked)');
  }
  function resetBiz(b) {
    delete store[b.id];
    HS.setRaw('square', JSON.stringify(store));
    b.customers = clone(SEED[b.id].customers); b.products = clone(SEED[b.id].products); b.sales = []; b.importLog = [];
  }
  /* ---------- social imports (v0.4.0): per-business data kept in this browser, separate key from the Square store ---------- */
  const SOC_KEY = 'autoprod_hub_social_v1';
  let socStore = {};
  try { socStore = JSON.parse(HS.getRaw('social')) || {}; } catch (e) { socStore = {}; }
  const emptySoc = () => ({ posts: [], daily: [], engagement: [], owners: {}, leads: [], log: [] });
  BUSINESSES.forEach((b) => { b.socialData = Object.assign(emptySoc(), socStore[b.id] || {}); });
  function persistSoc(b) {
    socStore[b.id] = b.socialData;
    if (!HS.setRaw('social', JSON.stringify(socStore))) toast('Could not save social data in this browser (storage full or blocked)');
  }
  /* ---------- CRM (v0.5.0): pipeline, timeline notes, follow-ups, marketing drafts — per business, own localStorage key ---------- */
  const CRM_KEY = 'autoprod_hub_crm_v1';
  const C = window.HubCRM;
  let crmStore = {};
  try { crmStore = JSON.parse(HS.getRaw('crm')) || {}; } catch (e) { crmStore = {}; }
  function persistCrm(b) {
    crmStore[b.id] = b.crm;
    if (!HS.setRaw('crm', JSON.stringify(crmStore))) toast('Could not save CRM data in this browser (storage full or blocked)');
  }
  /* Build / upgrade a business's CRM data: v0.4.0 social promotions and the sample leads move into the pipeline once. */
  function crmInit(b) {
    b.crm = C.normaliseCrm(crmStore[b.id]);
    const example = Object.keys(b.leads).some((k) => (b.leads[k] || []).length);
    const ctx = { legacyLeads: b.leads, socLeads: (b.socialData && b.socialData.leads) || [], customers: b.customers, bizName: b.name };
    let ch = !crmStore[b.id];
    if (C.migrate(b.crm, ctx)) ch = true;
    if (example && !LIVE && C.seedExamples(b.crm, ctx)) ch = true;
    if (C.reconcile(b.crm, b.customers)) ch = true;
    if (ch) persistCrm(b);
  }
  function resetCrm(b) {
    delete crmStore[b.id];
    HS.setRaw('crm', JSON.stringify(crmStore));
    crmInit(b);
  }
  function freshSoc() {
    return { tab: 'dashboard', tables: [], files: [], preview: null, result: null, error: '', inferred: {}, platform: 'all', range: 0, metric: 'exposure', topBy: 'engagements', feedPlatform: 'all', feedFilter: 'all', feedQuery: '', feedMore: false, liveOpen: '', focus: '' };
  }
  const socHas = (b) => !!(b.socialData && (b.socialData.posts.length || b.socialData.daily.length || b.socialData.engagement.length));

  const aud = (n) => (n == null ? '—' : (n < 0 ? '−' : '') + 'A$' + Math.abs(n).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const fmtWhen = (iso) => {
    if (!iso) return '';
    const m = String(iso).match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/);
    return m ? window.HubSquare.formatDateAU(m[1]) + (m[2] ? ' ' + m[2] : '') : iso;
  };

  /* v0.6.0: toasts go through a queue (toast.js) so they stack and never overlap */
  let toastQ = null;
  function toast(msg) {
    if (!toastQ) toastQ = window.HubToast.mount(document, { max: 3, duration: 3200 });
    toastQ.push(msg);
  }

  BUSINESSES.forEach(crmInit);

  function sampleBadge() {
    return LIVE ? '<span class="badge info">Private · this browser</span>' : '<span class="badge sample">Example data</span>';
  }

  function renderNav() {
    $$('.nav-btn').forEach((btn) => {
      const on = btn.getAttribute('data-nav') === state.view;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const planEl = $('#sidebar-plan');
    if (planEl) planEl.textContent = LIVE ? 'Private · this browser' : TENANT.planLabel + ' (sample)';
  }

  function fillBizSelect() {
    const sel = $('#biz-select');
    sel.innerHTML = BUSINESSES.map((b) =>
      `<option value="${esc(b.id)}" ${b.id === state.bizId ? 'selected' : ''}>${esc(b.name)}</option>`
    ).join('');
  }

  function head(title, sub, badge) {
    return `<div class="view-head">
      <div>
        <h2>${esc(title)}</h2>
        <p class="sub">${sub}</p>
      </div>
      ${badge || sampleBadge()}
    </div>`;
  }

  function socEngStat(b, s) {
    if (socHas(b)) {
      const st = window.HubSocial.platformStats(b.socialData, null);
      let e = 0, d = 0;
      Object.keys(st).forEach((p) => { if (st[p].rate != null) { e += st[p].rate; d++; } });
      if (d) return `<div class="stat" data-kind="engagement"><p class="label">Engagement (social imports)</p><p class="value">${(e / d * 100).toFixed(1)}%</p><p class="delta up">avg across ${d} platform${d === 1 ? '' : 's'}</p></div>`;
    }
    return `<div class="stat" data-kind="engagement"><p class="label">Engagement</p><p class="value">${LIVE ? '—' : esc(s.engagement)}</p><p class="delta up">${LIVE ? 'import social exports' : 'social blend · sample'}</p></div>`;
  }

  function crmDashTiles(b) {
    const r = C.report(b.crm), tl = C.taskLists(b.crm.tasks);
    return `<div class="stat" data-kind="pipeline"><p class="label">Pipeline value (open leads)</p><p class="value">${aud(r.pipeline)}</p><p class="delta flat">${r.open} open · weighted ${aud(r.weighted)}</p></div>
        <div class="stat" data-kind="followups"><p class="label">Follow-ups</p><p class="value">${tl.overdue.length} overdue</p><p class="delta ${tl.overdue.length ? 'down' : 'flat'}">${tl.today.length} due today (Sydney time)</p></div>`;
  }

  function viewDashboard() {
    const b = biz();
    const s = b.stats;
    const sqSales = b.sales || [];
    const sqNet = sqSales.reduce((a, x) => a + (x.net != null ? x.net : 0), 0);
    return `
      ${head('Dashboard', `<strong>${esc(b.name)}</strong> · ${esc(b.kind)}${LIVE ? '' : ' · tenant <code>' + esc(TENANT.id) + '</code>'}`)}
      ${window.HubBackup ? window.HubBackup.reminder() : ''}
      ${window.HubUX ? window.HubUX.home(b) : `<p class="note">Quick glance for this business. Swap businesses from the header — every module updates.</p>`}
      <div class="grid-stats">
        ${sqSales.length ? `
        <div class="stat" data-kind="sales"><p class="label">Net sales (Square import)</p><p class="value">${aud(sqNet)}</p><p class="delta up">all imported sales</p></div>
        <div class="stat" data-kind="orders"><p class="label">Orders / sales</p><p class="value">${sqSales.length}</p><p class="delta flat">from Square CSV</p></div>` : `
        <div class="stat" data-kind="sales"><p class="label">${LIVE ? 'Net sales' : 'Revenue (sample)'}</p><p class="value">${money(LIVE ? 0 : s.revenue)}</p><p class="delta up">${LIVE ? 'import Square sales to fill this' : 'this month · example'}</p></div>
        <div class="stat" data-kind="orders"><p class="label">Orders / sales</p><p class="value">${LIVE ? 0 : s.orders}</p><p class="delta flat">${LIVE ? 'no sales imported yet' : 'sample'}</p></div>`}
        <div class="stat" data-kind="leads"><p class="label">Open leads</p><p class="value">${LIVE ? C.report(b.crm).open : s.leads}</p><p class="delta up">${LIVE ? 'in the pipeline' : 'pipeline · sample figure'}</p></div>
        ${crmDashTiles(b)}
        <div class="stat" data-kind="bookings"><p class="label">Bookings</p><p class="value">${LIVE ? ((b.work && b.work.bookings) || []).filter((x) => x.status !== 'cancelled').length : s.bookings}</p><p class="delta flat">${LIVE ? 'booked' : 'this month'}</p></div>
        ${socEngStat(b, s)}
      </div>
      ${window.HubViz ? window.HubViz.charts(b) : ''}
      ${LIVE ? '' : `<details class="collapse">
        <summary>What “multi-tenant” means here</summary>
        <div class="body">
          You are inside one <strong>account</strong> (tenant). That account holds several <strong>businesses</strong>.
          A paying SaaS customer gets their own account with isolated data. Plans (Starter / Pro / Business)
          control how many businesses, seats and white-label options they get. See Account / plan.
        </div>
      </details>`}`;
  }

  /* ===================== Social (v0.4.0) ===================== */
  const SOC_COLOUR = { x: '#111827', instagram: '#c026d3', facebook: '#2563eb', youtube: '#dc2626' };
  const SOC_LIVE = {
    x: { name: 'X', needs: 'an X API access token (a developer app with read access to your posts and DMs)', where: 'developer.x.com' },
    instagram: { name: 'Instagram', needs: 'a Meta access token for your Instagram professional account (via a Meta app linked to your Facebook Page)', where: 'developers.facebook.com' },
    facebook: { name: 'Facebook Page', needs: 'a Meta Page access token (via a Meta app) with permission to read Page insights, comments and messages', where: 'developers.facebook.com' },
    youtube: { name: 'YouTube', needs: 'a Google OAuth connection for the YouTube Analytics and Data APIs for your channel', where: 'console.cloud.google.com' },
  };
  const SOC_HOW = {
    x: [
      ['Post performance (CSV)', 'Open <strong>analytics.x.com</strong> (X Premium or an Ads account) › Tweets (Posts) tab › pick the date range › <em>Export data</em> › <em>By Tweet</em>. Gives impressions, engagements, likes, replies, reposts per post.'],
      ['Daily metrics (CSV)', 'Same page › <em>Export data</em> › <em>By day</em>. Gives impressions, engagements and new follows per day.'],
      ['Posts and DMs (JSON)', 'X › Settings › Your account › <em>Download an archive of your data</em> (takes a day or so). Unzip, then add <code>data/tweets.js</code>, <code>data/direct-messages.js</code> and <code>data/account.js</code> (account.js only supplies your account ID and @handle).'],
    ],
    instagram: [
      ['Post performance (CSV)', 'Meta Business Suite (<strong>business.facebook.com</strong>, on a computer) › pick your Instagram account › Insights › Content › <em>Export data</em> › Posts (or Reels) › CSV › set the dates › Generate › Download.'],
      ['Followers / reach over time (CSV)', 'Meta Business Suite › Insights › Audience or Results › <em>Export data</em> for the chart (Followers, Follows, Reach, Views). The file has a title line then <code>Date,Primary</code> — the Hub reads the metric from the title.'],
      ['Messages and comments (JSON)', 'Instagram › Settings › Accounts Centre › Your information and permissions › <em>Download your information</em> › Instagram account › choose <strong>JSON</strong>, All time. Unzip and add the files under <code>your_instagram_activity/messages/inbox/&lt;thread&gt;/message_1.json</code>. Comments in this download are ones <em>you</em> made.'],
    ],
    facebook: [
      ['Post performance (CSV)', 'Meta Business Suite › pick your Facebook Page › Insights › Content › <em>Export data</em> › Posts (or Reels) › CSV › dates › Generate › Download. Keep the Page and Instagram files separate.'],
      ['Followers / reach over time (CSV)', 'Meta Business Suite › Insights › Audience or Results › <em>Export data</em> for the chart (Follows, Reach, Views). Same “title line + Date,Primary” layout as Instagram.'],
      ['Comments and Messenger (JSON)', 'Facebook › Settings › Accounts Centre › <em>Download your information</em> › Facebook › JSON. Add <code>comments_and_reactions/comments.json</code> (comments you made) and message threads (<code>message_1.json</code>).'],
    ],
    youtube: [
      ['Video performance + daily (CSV)', 'YouTube Studio › Analytics › <em>Advanced mode</em> › pick the date range › the download arrow (top right) › <em>Comma separated values (.csv)</em>. It arrives as a .zip — unzip and add <code>Table data.csv</code> (one row per video) and <code>Chart data.csv</code> (daily). The Hub skips the “Total” row.'],
      ['Comments', 'YouTube Studio has no export for comments on your videos. Copy the ones you want to follow up into the Comments &amp; messages CSV template below. (Google Takeout’s comments file only lists comments <em>you</em> wrote.)'],
    ],
  };

  const socPlatTag = (p) => `<span class="soc-plat" style="--pc:${SOC_COLOUR[p] || '#64748b'}">${esc(window.HubSocial.platLabel(p))}</span>`;
  const nfmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-AU', { maximumFractionDigits: 1 }));
  const pct = (r) => (r == null ? '—' : (r * 100).toFixed(1) + '%');
  const socRange = (b) => (state.soc.range ? window.HubSocial.rangeFor(b.socialData, state.soc.range) : null);

  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  const shortDate = (iso) => { const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? (+m[3]) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] : iso; };

  /* Inline SVG line chart (no CDN). list: [{platform, points:[{date,value}], note}] */
  function socChart(list, metric) {
    const data = list.filter((s) => s.points.length);
    if (!data.length) return '<p class="muted small" data-chart-empty>No data for this metric in the selected range.</p>';
    const W = 760, H = 280, L = 56, R = 16, T = 14, B = 34;
    const day = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
    const all = data.reduce((a, s) => a.concat(s.points), []);
    let x0 = Math.min(...all.map((p) => day(p.date))), x1 = Math.max(...all.map((p) => day(p.date)));
    if (x0 === x1) { x0 -= 864e5; x1 += 864e5; }
    const vmax = Math.max(...all.map((p) => p.value)), vmin = Math.min(...all.map((p) => p.value));
    let y0 = 0, y1 = niceMax(vmax);
    if (metric === 'followers' || vmin < 0) { const pad = (vmax - vmin) * 0.12 || 1; y0 = Math.floor(vmin - pad); y1 = Math.ceil(vmax + pad); }
    const X = (iso) => L + ((day(iso) - x0) / (x1 - x0)) * (W - L - R);
    const Y = (v) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
    let g = '';
    for (let i = 0; i <= 4; i++) {
      const v = y0 + ((y1 - y0) * i) / 4, y = Y(v);
      g += `<line x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="grid"/><text x="${L - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="axis">${esc(nfmt(Math.round(v)))}</text>`;
    }
    for (let i = 0; i <= 5; i++) {
      const ms = x0 + ((x1 - x0) * i) / 5, iso = new Date(ms).toISOString().slice(0, 10);
      g += `<text x="${(L + ((W - L - R) * i) / 5).toFixed(1)}" y="${H - 10}" text-anchor="${i === 0 ? 'start' : i === 5 ? 'end' : 'middle'}" class="axis">${esc(shortDate(iso))}</text>`;
    }
    const lines = data.map((s) => {
      const c = SOC_COLOUR[s.platform] || '#64748b';
      const d = s.points.map((p, i) => (i ? 'L' : 'M') + X(p.date).toFixed(1) + ' ' + Y(p.value).toFixed(1)).join(' ');
      const dots = s.points.length <= 70 ? s.points.map((p) => `<circle cx="${X(p.date).toFixed(1)}" cy="${Y(p.value).toFixed(1)}" r="2.6" fill="${c}"><title>${esc(window.HubSocial.platLabel(s.platform))} · ${esc(window.HubSquare.formatDateAU(p.date))}: ${esc(nfmt(p.value))}</title></circle>`).join('') : '';
      return `<path d="${d}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" data-series="${s.platform}"/>${dots}`;
    }).join('');
    const legend = data.map((s) => `<span class="soc-leg"><i style="background:${SOC_COLOUR[s.platform]}"></i>${esc(window.HubSocial.platLabel(s.platform))}${s.note ? ` <span class="muted">(${esc(s.note)})</span>` : ''}</span>`).join('');
    return `<div class="soc-legend">${legend}</div>
      <svg class="soc-chart" id="soc-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend chart">${g}${lines}</svg>`;
  }

  function socPlatformCard(st, sd) {
    const p = st.platform;
    const folText = st.followers != null
      ? `<strong>${nfmt(st.followers)}</strong> followers${st.followersChange != null ? ` <span class="delta ${st.followersChange >= 0 ? 'up' : 'down'}">${st.followersChange >= 0 ? '+' : ''}${nfmt(st.followersChange)}</span>` : ''}`
      : st.followersChange != null ? `<strong>${st.followersChange >= 0 ? '+' : ''}${nfmt(st.followersChange)}</strong> net new ${p === 'youtube' ? 'subscribers' : 'followers'}` : '<span class="muted">No follower data</span>';
    return `<div class="platform soc-card" data-plat-card="${p}" style="--pc:${SOC_COLOUR[p]}">
      <h3>${socPlatTag(p)}</h3>
      <p class="m">${nfmt(st.exposure)}</p><p class="k">views / reach · ${st.exposureFrom === 'daily' ? 'daily export' : 'post export'}</p>
      <p class="k" style="margin-top:8px">${folText}</p>
      <p class="k"><strong>${nfmt(st.engagements)}</strong> engagements${st.rate != null ? ' · <strong>' + pct(st.rate) + '</strong> rate' : ''}</p>
      <p class="k">${st.posts} posts${st.likes || st.comments || st.shares ? ` · ${nfmt(st.likes)} likes · ${nfmt(st.comments)} comments · ${nfmt(st.shares)} shares` : ''}</p>
    </div>`;
  }

  function socDashboard(b) {
    const H = window.HubSocial, sd = b.socialData, sc = state.soc;
    if (!socHas(b)) {
      return `<div class="card soc-empty">${window.HubArt ? `<div class="art" aria-hidden="true">${HubArt.svg('social')}</div>` : ''}<h3 class="card-title">No social data imported for ${esc(b.name)} yet</h3>
        <p class="small muted">Download an analytics export from X, Meta Business Suite (Instagram / Facebook Page) or YouTube Studio, then drop it into <strong>Import exports</strong>. The dashboard fills in straight away. Nothing is connected live.</p>
        <div class="row-btns"><button type="button" class="btn primary" data-action="soc-tab" data-tab="import">Import exports</button></div></div>
        ${LIVE ? '' : `<p class="note">Below are the older <strong>EXAMPLE</strong> placeholder numbers for ${esc(b.name)} — not real data.</p>
        <div class="platform-grid">
        ${[['X', b.social.x], ['Instagram', b.social.instagram], ['Facebook', b.social.facebook], ['YouTube', b.social.youtube], ['Reddit', b.social.reddit]].map(([name, m]) => `
          <div class="platform"><h3>${esc(name)}</h3><p class="m">${Number(m.views).toLocaleString('en-AU')}</p><p class="k">views · EXAMPLE</p>
          <p class="k" style="margin-top:8px"><strong>${esc(m.engagement)}</strong> engagement</p><p class="k"><strong>${m.leads}</strong> attributed leads</p></div>`).join('')}
        </div>`}`;
    }
    const range = socRange(b);
    const stats = H.platformStats(sd, range);
    const plats = H.PLAT_ORDER.filter((p) => stats[p] && (sc.platform === 'all' || sc.platform === p));
    const tot = plats.reduce((a, p) => { const s = stats[p]; a.exp += s.exposure; a.eng += s.engagements; a.fol += s.followers || 0; a.posts += s.posts; return a; }, { exp: 0, eng: 0, fol: 0, posts: 0 });
    const ser = plats.map((p) => H.series(sd, p, sc.metric, range));
    if (sc.metric === 'followers' && ser.some((x) => x.points.length && !x.note) && ser.some((x) => x.note)) {
      /* mixed totals and net-change series: put them on the same footing */
      ser.forEach((x) => { if (x.points.length) { const b0 = x.note ? 0 : x.points[0].value; x.points = x.points.map((q) => ({ date: q.date, value: q.value - b0 })); x.note = 'change since start of data'; } });
    }
    const top = H.topPosts(sd, { by: sc.topBy, n: 10, platform: sc.platform === 'all' ? '' : sc.platform, range });
    const latest = H.latestDate(sd);
    const sel = (key, opts) => `<select data-soc-filter="${key}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(sc[key]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    return `
      <div class="soc-filters">
        <label>Platform ${sel('platform', [['all', 'All platforms']].concat(H.PLAT_ORDER.filter((p) => stats[p] || sc.platform === p).map((p) => [p, H.platLabel(p)])))}</label>
        <label>Period ${sel('range', [[0, 'All imported data'], [30, 'Last 30 days of data'], [90, 'Last 90 days of data']])}</label>
        <span class="small muted">Data to ${esc(window.HubSquare.formatDateAU(latest))}${range && range.from ? ' · showing from ' + esc(window.HubSquare.formatDateAU(range.from)) : ''}</span>
      </div>
      <div class="grid-stats soc-totals">
        <div class="stat"><p class="label">Views / reach</p><p class="value" id="soc-tot-exp">${nfmt(tot.exp)}</p><p class="delta flat">combined</p></div>
        <div class="stat"><p class="label">Engagements</p><p class="value">${nfmt(tot.eng)}</p><p class="delta flat">likes, comments, shares…</p></div>
        <div class="stat"><p class="label">Followers (where exported)</p><p class="value">${tot.fol ? nfmt(tot.fol) : '—'}</p><p class="delta flat">latest totals</p></div>
        <div class="stat"><p class="label">Posts</p><p class="value">${tot.posts}</p><p class="delta flat">in period</p></div>
      </div>
      <div class="platform-grid" id="soc-platform-cards">${plats.map((p) => socPlatformCard(stats[p], sd)).join('') || '<p class="muted small">No data for this selection.</p>'}</div>
      <div class="card" style="margin-top:12px">
        <div class="sq-file-head"><h3 class="card-title" style="margin:0">Trend</h3>
          <label class="small muted">Metric ${sel('metric', [['exposure', 'Views / reach'], ['engagements', 'Engagements'], ['followers', 'Followers']])}</label></div>
        ${socChart(ser, sc.metric)}
        <p class="hint">Daily figures from the daily exports; where a platform only has a post export the line is built from post dates. Followers: the total where the export gives one; if platforms differ, all are shown as change since the start of their data.</p>
      </div>
      <div class="card">
        <div class="sq-file-head"><h3 class="card-title" style="margin:0">Top posts</h3>
          <label class="small muted">Rank by ${sel('topBy', [['engagements', 'Engagements'], ['exposure', 'Views / reach'], ['likes', 'Likes'], ['comments', 'Comments'], ['shares', 'Shares']])}</label></div>
        <div class="table-wrap"><table class="data" id="soc-top"><thead><tr><th>Platform</th><th>Published</th><th>Post</th><th class="num">Views / reach</th><th class="num">Likes</th><th class="num">Comments</th><th class="num">Shares</th><th class="num">Engagements</th></tr></thead><tbody>
          ${top.map((p) => `<tr><td>${socPlatTag(p.platform)}</td><td>${esc(fmtWhen(p.date + (p.time ? 'T' + p.time : '')))}</td>
            <td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(H.clip(p.text || p.id || '(no text)', 46))}</a>` : esc(H.clip(p.text || p.id || '(no text)', 46))}${p.type ? ` <span class="muted small">${esc(p.type)}</span>` : ''}</td>
            <td class="num">${nfmt(H.exposure(p) || null)}</td><td class="num">${nfmt(p.likes)}</td><td class="num">${nfmt(p.comments)}</td><td class="num">${nfmt(p.shares)}</td><td class="num"><strong>${nfmt(H.eng(p))}</strong></td></tr>`).join('') || '<tr><td colspan="8">No posts in this selection.</td></tr>'}
        </tbody></table></div>
      </div>`;
  }

  /* ---- connections + live placeholders ---- */
  function socConnections(b) {
    const H = window.HubSocial, sd = b.socialData, sc = state.soc;
    const live = sc.liveOpen && SOC_LIVE[sc.liveOpen];
    return `
      <div class="platform-grid soc-conns" id="soc-conns">
        ${H.PLAT_ORDER.map((p) => {
          const posts = sd.posts.filter((x) => x.platform === p).length, days = sd.daily.filter((x) => x.platform === p).length, msgs = sd.engagement.filter((x) => x.platform === p).length;
          const last = (sd.log || []).filter((l) => (l.platforms || []).includes(p)).slice(-1)[0];
          return `<div class="platform soc-conn" data-conn="${p}" style="--pc:${SOC_COLOUR[p]}">
            <h3>${socPlatTag(p)}</h3>
            <p class="k">${posts || days || msgs ? `<strong>${posts}</strong> posts · <strong>${days}</strong> daily rows · <strong>${msgs}</strong> comments / DMs` : 'Not connected — no exports imported yet'}</p>
            <p class="k">${last ? 'Last import ' + esc((window.HubCRM && window.HubCRM.fmtLoose(window.HubCRM.sydneyNow(new Date(last.at)), false)) || window.HubSquare.formatDateAU(String(last.at).slice(0, 10))) : 'File import · no login needed'}</p>
            <div class="row-btns" style="margin-top:8px">
              <button type="button" class="btn sky" data-action="soc-import-for" data-plat="${p}">Import export</button>
              <button type="button" class="btn ghost" data-action="soc-live" data-plat="${p}">Connect live</button>
            </div></div>`;
        }).join('')}
      </div>
      ${live ? `<div class="card soc-live" id="soc-live" role="status">
        <h3 class="card-title">Connect ${esc(live.name)} live — not available in this prototype</h3>
        <p class="small">A live connection would need <strong>${esc(live.needs)}</strong>, created in your account on ${esc(live.where)}. That token is <strong>not requested, entered or stored here</strong>, and nothing is connected to your ${esc(live.name)} account.</p>
        <p class="small muted">When live sync is built, the token will be added once, server-side (as a secret on the backend) — never typed into this page. Until then, import your exports: they work the same and need no login.</p>
        <div class="row-btns"><button type="button" class="btn primary" data-action="soc-import-for" data-plat="${sc.liveOpen}">Import ${esc(live.name)} exports instead</button><button type="button" class="btn ghost" data-action="soc-live" data-plat="">Close</button></div>
      </div>` : ''}`;
  }

  /* ---- import tab ---- */
  const SOC_COLS = {
    posts: [['Platform', (r) => window.HubSocial.platLabel(r.platform)], ['Published', (r) => fmtWhen(r.date + (r.time ? 'T' + r.time : ''))], ['Post', (r) => window.HubSocial.clip(r.text || r.id, 50)], ['Type', (r) => r.type], ['Views', (r) => nfmt(r.views)], ['Impr.', (r) => nfmt(r.impressions)], ['Reach', (r) => nfmt(r.reach)], ['Likes', (r) => nfmt(r.likes)], ['Comments', (r) => nfmt(r.comments)], ['Shares', (r) => nfmt(r.shares)]],
    daily: [['Platform', (r) => window.HubSocial.platLabel(r.platform)], ['Date', (r) => fmtWhen(r.date)], ['Followers', (r) => nfmt(r.followers)], ['New followers', (r) => nfmt(r.followersNet)], ['Views', (r) => nfmt(r.views)], ['Impr.', (r) => nfmt(r.impressions)], ['Reach', (r) => nfmt(r.reach)], ['Engagements', (r) => nfmt(r.engagements)]],
    engagement: [['Platform', (r) => window.HubSocial.platLabel(r.platform)], ['Type', (r) => (r.kind === 'dm' ? 'DM' : 'Comment')], ['Direction', (r) => (r.dir === 'in' ? 'Received' : 'Sent')], ['From', (r) => r.author], ['Date', (r) => fmtWhen(r.date + (r.time ? 'T' + r.time : ''))], ['Message', (r) => window.HubSocial.clip(r.text, 70)]],
    owner: [['Platform', (r) => window.HubSocial.platLabel(r.platform)], ['Account ID', (r) => r.accountId], ['Handle', (r) => r.username]],
  };

  function socRecompute() {
    const sc = state.soc, b = biz(), H = window.HubSocial;
    const items = sc.tables.map((t) => ({ name: t.name, src: t.src, platform: t.platform || '', kind: t.kind || '', metric: t.metric || '' }));
    const r = H.analyseAll(items, b.socialData.owners);
    sc.files = r.analyses; sc.inferred = r.owners;
    if (!sc.files.some((a) => a.kind && a.records.length && !a.needsPlatform && !a.needsMetric)) { sc.preview = null; return; }
    const trial = clone(b.socialData);
    sc.preview = H.applyImport(trial, sc.files);
  }

  function socFileCard(a, i) {
    const H = window.HubSocial, t = state.soc.tables[i];
    const cols = a.kind ? SOC_COLS[a.kind] : [];
    const found = a.mapping.filter((m) => m.found), missing = a.mapping.filter((m) => !m.found);
    const isTable = t.src.type === 'table';
    const recv = a.kind === 'engagement' ? a.records.filter((r) => r.dir === 'in').length : 0;
    return `
      <div class="card sq-file soc-file" data-soc-file="${i}">
        <div class="sq-file-head">
          <div><strong>${esc(a.filename)}</strong>
            ${a.kind ? `<span class="badge ok">${esc(a.kindLabel)}${a.detected.kind ? ' · auto-detected' : ''}</span>` : '<span class="badge sample">Not recognised</span>'}
            ${a.platform ? `${socPlatTag(a.platform)}${a.detected.platform ? ' <span class="muted small">auto-detected</span>' : ''}` : (a.kind && a.kind !== 'owner' ? '<span class="badge sample">Choose platform</span>' : '')}</div>
          <div class="row-btns">
            ${isTable ? `<label class="small muted">Treat as
              <select data-soc-kind="${i}"><option value="">Auto-detect</option>${H.KIND_ORDER.map((k) => `<option value="${k}" ${t.kind === k ? 'selected' : ''}>${esc(H.KIND_LABEL[k])}</option>`).join('')}</select></label>` : ''}
            <label class="small muted">Platform
              <select data-soc-plat="${i}"><option value="">Auto-detect</option>${H.PLAT_ORDER.map((p) => `<option value="${p}" ${t.platform === p ? 'selected' : ''}>${esc(H.platLabel(p))}</option>`).join('')}</select></label>
            ${a.metric !== undefined && (a.needsMetric || a.metric) ? `<label class="small muted">Metric
              <select data-soc-metric="${i}"><option value="">Auto-detect</option>${Object.keys(H.METRIC_LABEL).map((k) => `<option value="${k}" ${(t.metric || a.metric) === k ? 'selected' : ''}>${esc(H.METRIC_LABEL[k])}</option>`).join('')}</select></label>` : ''}
            <button type="button" class="btn ghost" data-action="soc-remove" data-i="${i}">Remove</button>
          </div>
        </div>
        <p class="small muted">${a.rowCount} rows · <strong>${a.records.length}</strong> ready to import · ${a.skipped.length} skipped${a.kind === 'engagement' ? ` · ${recv} received, ${a.records.length - recv} sent` : ''}${a.range ? ' · ' + esc(fmtWhen(a.range.from)) + ' to ' + esc(fmtWhen(a.range.to)) : ''}${a.dateNote ? ' · ' + esc(a.dateNote) : ''}</p>
        ${a.warnings.length ? `<ul class="sq-warn small">${a.warnings.slice(0, 6).map((w) => `<li>${esc(w)}</li>`).join('')}${a.warnings.length > 6 ? `<li>…and ${a.warnings.length - 6} more</li>` : ''}</ul>` : ''}
        ${a.skipped.length ? `<details class="collapse"><summary>${a.skipped.length} skipped row${a.skipped.length === 1 ? '' : 's'}</summary><div class="body small">${a.skipped.slice(0, 10).map((s) => `Row ${s.line}: ${esc(s.why)}`).join('<br>')}</div></details>` : ''}
        ${a.kind && a.records.length ? `
        <details class="collapse" open><summary>First ${a.preview.length} rows</summary>
          <div class="table-wrap"><table class="data sq-preview"><thead><tr>${cols.map((c) => `<th>${esc(c[0])}</th>`).join('')}</tr></thead>
          <tbody>${a.preview.map((r) => `<tr>${cols.map((c) => `<td>${esc(c[1](r) == null ? '' : c[1](r))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        </details>` : ''}
        ${a.mapping.length ? `<details class="collapse"><summary>Field mapping (${found.length} of ${a.mapping.length} columns found)</summary>
          <div class="table-wrap"><table class="data sq-map"><thead><tr><th>Hub field</th><th>Column in your file</th></tr></thead><tbody>
            ${found.map((m) => `<tr><td>${esc(m.label)}</td><td><code>${esc(m.columns.join(' + '))}</code></td></tr>`).join('')}
            ${missing.map((m) => `<tr class="muted"><td>${esc(m.label)}</td><td>not in this file</td></tr>`).join('')}
          </tbody></table></div></details>` : ''}
      </div>`;
  }

  function socImpactRow(label, r) {
    if (!r) return '';
    return `<tr><td>${label}</td><td class="num">${r.added}</td><td class="num">${r.updated}</td><td class="num">${r.unchanged}</td></tr>`;
  }

  function socImport(b) {
    const H = window.HubSocial, sc = state.soc, sd = b.socialData, p = sc.preview, res = sc.result;
    const ready = !!p;
    const ago = (iso) => { try { return window.HubCRM.fmtAt(window.HubCRM.sydneyNow(new Date(iso))); } catch (e) { return iso; } };
    const owners = Object.assign({}, sc.inferred || {}, sd.owners || {});
    return `
      <div class="card">
        <h3 class="card-title">Import social exports <span class="muted small">(files you download yourself)</span></h3>
        <p class="small muted">Everything goes into <strong>${esc(b.name)}</strong> only. Drop in several files at once: the Hub works out the platform and file type from the columns, shows a preview, and importing the same file again never duplicates (posts match on post ID, daily rows on platform + date, comments / DMs on ID or author + time + text).
          Times that come with a timezone (X, ISO) are shown in Sydney time. Nothing is sent anywhere.</p>
        <div class="sq-drop" id="soc-drop" tabindex="0">
          <p><strong>Drop export files here</strong> or choose them${sc.focus ? ` — <span class="small">for ${esc(H.platLabel(sc.focus))}</span>` : ''}:</p>
          <input type="file" id="soc-file" accept=".csv,.json,.js,.txt,text/csv,application/json" multiple>
          <p class="small muted">CSV from X Analytics, Meta Business Suite, YouTube Studio · JSON / .js from the X, Instagram and Facebook data downloads · or the comments &amp; DMs template CSV.</p>
        </div>
        ${sc.error ? `<p class="note warn" role="alert">${esc(sc.error)}</p>` : ''}
        <details class="collapse"><summary>Your name on each platform (optional — separates your own messages from received ones)</summary>
          <div class="body small">
            <p>Data downloads include both sides of a conversation. Say which name is yours so only <em>received</em> messages reach the Leads feed. Instagram / Facebook: your account name as it appears in the export. X: read from <code>account.js</code> automatically (or type your numeric account ID). Not a password or token.</p>
            <div class="fields">
              ${['x', 'instagram', 'facebook'].map((pl) => `<label for="own-${pl}">${esc(H.platLabel(pl))}</label><input id="own-${pl}" data-soc-owner="${pl}" value="${esc(owners[pl] || '')}" placeholder="${pl === 'x' ? 'Account ID (optional)' : 'Account name (optional)'}">`).join('')}
            </div>
          </div>
        </details>
      </div>
      ${sc.files.map(socFileCard).join('')}
      ${sc.files.length && !ready ? '<div class="row-btns"><button type="button" class="btn ghost" data-action="soc-clear">Clear files</button></div>' : ''}
      ${ready ? `
      <div class="card" id="soc-impact">
        <h3 class="card-title">What will happen in ${esc(b.name)}</h3>
        <div class="table-wrap"><table class="data"><thead><tr><th></th><th class="num">New</th><th class="num">Updated</th><th class="num">Unchanged (already imported)</th></tr></thead><tbody>
          ${socImpactRow('Posts / videos', p.posts)}${socImpactRow('Daily metric rows', p.daily)}${socImpactRow('Comments &amp; DMs', p.engagement)}
        </tbody></table></div>
        <div class="row-btns">
          <button type="button" class="btn primary" id="soc-go" data-action="soc-import">Import into ${esc(b.name)}</button>
          <button type="button" class="btn ghost" data-action="soc-clear">Clear files</button>
        </div>
      </div>` : ''}
      ${res ? `
      <div class="card sq-done" id="soc-result" role="status">
        <h3 class="card-title">Import finished</h3>
        <p class="small">${[res.posts && `Posts: <strong>${res.posts.added}</strong> new, ${res.posts.updated} updated, ${res.posts.unchanged} unchanged`,
          res.daily && `Daily rows: <strong>${res.daily.added}</strong> new, ${res.daily.updated} updated, ${res.daily.unchanged} unchanged`,
          res.engagement && `Comments &amp; DMs: <strong>${res.engagement.added}</strong> new, ${res.engagement.updated} updated, ${res.engagement.unchanged} unchanged`].filter(Boolean).join(' · ') || 'Nothing new to import.'}</p>
        <div class="row-btns"><button type="button" class="btn" data-action="soc-tab" data-tab="dashboard">View dashboard</button><button type="button" class="btn" data-action="soc-tab" data-tab="feed">View engagement feed</button></div>
      </div>` : ''}
      <div class="card">
        <h3 class="card-title">How to download each export</h3>
        ${H.PLAT_ORDER.map((pl) => `<details class="collapse" ${sc.focus === pl ? 'open' : ''}><summary>${esc(H.platLabel(pl))}</summary><div class="body small"><ol class="sq-steps">${SOC_HOW[pl].map(([t, d]) => `<li><strong>${esc(t)}</strong> — ${d}</li>`).join('')}</ol></div></details>`).join('')}
        <details class="collapse"><summary>Comments &amp; DMs template (CSV) — for received comments the apps can’t export</summary><div class="body small">
          Columns: <code>Platform, Type, Direction, From, Email, Phone, Message, Date, On post, ID</code> (Platform = X / Instagram / Facebook / YouTube; Type = comment or dm; Direction = in or out). See <code>samples/social/comments-and-dms-EXAMPLE.csv</code>.</div></details>
        <p class="hint">Menu names change between versions — look for the label with the same meaning. Columns are matched by name, so renamed or extra columns are fine. Dates are read as dd/mm/yyyy unless the file clearly uses mm/dd.</p>
      </div>
      <div class="card">
        <h3 class="card-title">Social import history · ${esc(b.name)}</h3>
        ${(sd.log || []).length ? `<ul class="small">${sd.log.slice().reverse().slice(0, 8).map((l) => `<li>${esc(ago(l.at))} — ${esc(l.summary)}</li>`).join('')}</ul>` : '<p class="small muted">Nothing imported yet for this business.</p>'}
        <div class="row-btns"><button type="button" class="btn ghost" data-action="soc-reset">Remove all social data for this business</button></div>
        <p class="hint">Stored in this browser only (localStorage), separate from the Square data, until the Supabase backend is wired up.</p>
      </div>`;
  }

  /* ---- engagement feed (used on Social › feed and on Leads) ---- */
  function socFeedItems(b) {
    const H = window.HubSocial, sc = state.soc, sd = b.socialData;
    const q = sc.feedQuery.trim().toLowerCase();
    return sd.engagement.filter((e) => e.dir === 'in')
      .filter((e) => sc.feedPlatform === 'all' || e.platform === sc.feedPlatform)
      .filter((e) => sc.feedFilter === 'all' || (sc.feedFilter === 'comment' && e.kind === 'comment') || (sc.feedFilter === 'dm' && e.kind === 'dm')
        || (sc.feedFilter === 'intent' && H.intentOf(e)) || (sc.feedFilter === 'new' && !crmLeadFor(b, e.key)))
      .filter((e) => !q || [e.author, e.text, e.postRef, e.email].join(' ').toLowerCase().includes(q))
      .sort((a, c) => ((c.date + (c.time || '')) > (a.date + (a.time || '')) ? 1 : -1));
  }
  const crmLeadFor = (b, key) => b.crm.leads.find((l) => l.engKey === key);
  const socInCrm = (b, key) => b.customers.some((c) => c.socialRef === key || (c.socialRefs || []).includes(key));

  function socFeed(b) {
    const H = window.HubSocial, sc = state.soc, sd = b.socialData;
    const allIn = sd.engagement.filter((e) => e.dir === 'in');
    if (!allIn.length) return `<div class="card" id="soc-feed"><h3 class="card-title">Leads &amp; engagement feed · ${esc(b.name)}</h3>
      <p class="small muted">No received comments or DMs imported yet. Add an X archive <code>direct-messages.js</code>, an Instagram / Messenger <code>message_1.json</code>, or the Comments &amp; DMs template CSV on <strong>Social › Import exports</strong>.</p>
      <div class="row-btns"><button type="button" class="btn sky" data-action="soc-goto-import">Import exports</button></div></div>`;
    const items = socFeedItems(b);
    const shown = sc.feedMore ? items : items.slice(0, 30);
    const sent = sd.engagement.length - allIn.length;
    const sel = (key, opts) => `<select data-soc-filter="${key}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(sc[key]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    return `<div class="card" id="soc-feed">
      <h3 class="card-title">Leads &amp; engagement feed · ${esc(b.name)}</h3>
      <p class="small muted">Received comments and DMs from your imports (${allIn.length}${sent ? `; ${sent} sent by you are not shown` : ''}). Promote one to the Leads pipeline or add the person to Customers (CRM) — each is added once.</p>
      <div class="soc-filters">
        <input id="feed-search" type="search" placeholder="Search name or message…" value="${esc(sc.feedQuery)}">
        <label>${sel('feedPlatform', [['all', 'All platforms']].concat(H.PLAT_ORDER.map((p) => [p, H.platLabel(p)])))}</label>
        <label>${sel('feedFilter', [['all', 'Everything'], ['comment', 'Comments'], ['dm', 'DMs'], ['intent', 'Buying signals / contact details'], ['new', 'Not yet in Leads']])}</label>
      </div>
      <div class="feed-list" id="soc-feed-list">
        ${shown.map((e) => {
          const lead = crmLeadFor(b, e.key), inCrm = socInCrm(b, e.key), intent = H.intentOf(e);
          return `<div class="feed-item" data-feed="${esc(e.key)}">
            <div class="feed-top">${socPlatTag(e.platform)} <span class="badge muted">${e.kind === 'dm' ? 'DM' : 'Comment'}</span>${intent ? ` <span class="badge ${intent === 'Question' ? 'info' : 'ok'}">${esc(intent)}</span>` : ''}
              <strong>${esc(e.author || 'Unknown')}</strong> <span class="muted small">${esc(fmtWhen(e.date + (e.time ? 'T' + e.time : '')))}${e.postRef ? ' · on “' + esc(H.clip(e.postRef, 50)) + '”' : ''}</span></div>
            <p class="feed-text">${esc(e.text)}</p>
            ${e.email || e.phone ? `<p class="small muted">${e.email ? esc(e.email) : ''}${e.email && e.phone ? ' · ' : ''}${e.phone ? esc(e.phone) : ''}</p>` : ''}
            <div class="row-btns">
              ${lead ? `<span class="badge ok">In Leads · ${esc(C.stageName(b.crm, lead.stage))}</span>` : `<button type="button" class="btn sky" data-action="soc-promote" data-key="${esc(e.key)}">Promote to lead</button>`}
              ${inCrm ? '<span class="badge ok">In Customers</span>' : `<button type="button" class="btn" data-action="soc-crm" data-key="${esc(e.key)}">Add to CRM</button>`}
            </div></div>`;
        }).join('') || '<p class="muted small">No messages match these filters.</p>'}
      </div>
      ${items.length > shown.length ? `<div class="row-btns"><button type="button" class="btn ghost" data-action="soc-more">Show all ${items.length}</button></div>` : ''}
      <p class="hint">${items.length} of ${allIn.length} shown · tagged by platform · linked to ${esc(b.name)}.</p>
    </div>`;
  }

  function viewSocial() {
    const b = biz(), sc = state.soc, has = socHas(b);
    const tabs = [['dashboard', 'Dashboard'], ['import', 'Import exports'], ['feed', 'Leads & engagement feed']];
    return `
      ${head('Social & marketing', `Connections and analytics for <strong>${esc(b.name)}</strong>`, has ? '<span class="badge info">Imported exports · private to this browser</span>' : sampleBadge())}
      <p class="note">Connect by importing the files each platform lets you download — no passwords, no tokens, nothing published. “Connect live” (API) comes later.</p>
      ${socConnections(b)}
      <div class="soc-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="soc-tab ${sc.tab === k ? 'on' : ''}" aria-selected="${sc.tab === k}" data-action="soc-tab" data-tab="${k}">${l}${k === 'feed' && has ? ` <span class="count">${b.socialData.engagement.filter((e) => e.dir === 'in').length}</span>` : ''}</button>`).join('')}</div>
      ${sc.tab === 'import' ? socImport(b) : sc.tab === 'feed' ? socFeed(b) : socDashboard(b)}
      <div class="card" style="margin-top:12px">
        <h3 class="card-title">Marketing actions</h3>
        <div class="row-btns">
          <button type="button" class="btn primary" data-action="toast" data-msg="Campaign builder — placeholder for later.">Draft campaign</button>
          <button type="button" class="btn" data-action="toast" data-msg="Content calendar — placeholder.">Content calendar</button>
        </div>
        <p class="hint">Nothing is published from the Hub. Posting needs live connections, which are not part of this prototype.</p>
      </div>`;
  }

  function wireFeed() {
    const fs = $('#feed-search');
    if (!fs) return;
    fs.addEventListener('input', () => {
      state.soc.feedQuery = fs.value;
      const pos = fs.selectionStart;
      render();
      const again = $('#feed-search');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
  }

  async function socAddFiles(fileList) {
    const sc = state.soc, H = window.HubSocial;
    sc.error = ''; sc.result = null;
    for (const f of [...fileList]) {
      try {
        if (!/\.(csv|txt|json|js)$/i.test(f.name)) { sc.error = f.name + ' is not a CSV, JSON or .js export file' + (/\.zip$/i.test(f.name) ? ' — unzip it first and add the files inside.' : '.'); continue; }
        const text = window.HubSquare.decodeBuffer(await f.arrayBuffer());
        const src = H.readSource(text, f.name);
        if (src.type === 'error') { sc.error = f.name + ': ' + src.error; continue; }
        sc.tables.push({ name: f.name, src, platform: '', kind: '', metric: '' });
      } catch (err) { sc.error = 'Could not read ' + f.name + ': ' + err.message; }
    }
    socRecompute();
    render();
  }

  /* Find or create the CRM contact for a received comment / DM (matched by earlier link, then by email). */
  function socEnsureContact(b, e) {
    const H = window.HubSocial, key = e.key;
    let c = b.customers.find((x) => x.socialRef === key || (x.socialRefs || []).includes(key));
    if (c) return { c, created: false, matched: false };
    const tags = [H.platLabel(e.platform), 'Social'];
    c = e.email ? b.customers.find((x) => x.email && x.email.toLowerCase() === e.email.toLowerCase()) : null;
    if (c) { c.tags = Array.from(new Set((c.tags || []).concat(tags))); c.socialRefs = (c.socialRefs || []).concat(key); persist(b); return { c, created: false, matched: true }; }
    c = { id: 'cust_soc_' + H.hash(key), name: e.author || 'Unknown (' + H.platLabel(e.platform) + ')', email: e.email || '', phone: e.phone || '', company: '', tags, source: 'social', socialRef: key, socialRefs: [key],
      notes: H.platLabel(e.platform) + (e.kind === 'dm' ? ' DM' : ' comment') + ': “' + H.clip(e.text, 140) + '”', last: window.HubSquare.formatDateAU(e.date) };
    b.customers.push(c); persist(b);
    return { c, created: true, matched: false };
  }
  function socPromote(key) {
    const b = biz(), H = window.HubSocial;
    const e = b.socialData.engagement.find((x) => x.key === key);
    if (!e || crmLeadFor(b, key)) return;
    const { c } = socEnsureContact(b, e);
    C.addLead(b.crm, { id: 'ld_sl_' + H.hash(key), name: e.author || c.name, contactId: c.id, platform: e.platform, source: 'social', sourceDetail: H.platLabel(e.platform) + (e.kind === 'dm' ? ' DM' : ' comment'), signal: H.clip(e.text, 110), email: e.email || c.email || '', phone: e.phone || c.phone || '', engKey: key, stage: b.crm.stages[0].id });
    persistCrm(b);
    toast('Promoted to Leads (' + b.crm.stages[0].name + ') and linked to a CRM contact');
  }
  function socToCrm(key) {
    const b = biz(), e = b.socialData.engagement.find((x) => x.key === key);
    if (!e || socInCrm(b, key)) return;
    const r = socEnsureContact(b, e);
    toast(r.matched ? 'Matched existing contact ' + r.c.name + ' — tagged' : 'Added to Customers (CRM)');
  }

  function viewChat() {
    const b = biz();
    const ch = state.channel;
    const msgs = (b.messages[ch] || []);
    return `
      ${head('Team chat', `Channels for <strong>${esc(b.name)}</strong> · bookings, orders, day-to-day`)}
      <div class="chat-layout">
        <div class="channels">
          ${b.channels.map((c) => `
            <button type="button" class="channel ${c.id === ch ? 'on' : ''}" data-action="channel" data-id="${esc(c.id)}">${esc(c.name)}</button>
          `).join('')}
        </div>
        <div class="chat-pane">
          <div class="chat-msgs">
            ${msgs.map((m) => `
              <div class="msg ${m.me ? 'me' : ''}">
                <div><span class="who">${esc(m.who)}</span><span class="when">${esc(m.when)}</span></div>
                <div class="bubble">${esc(m.text)}</div>
              </div>`).join('') || '<p class="muted small">No messages in this channel.</p>'}
          </div>
          <form class="chat-compose" data-action="chat-send">
            <input name="text" placeholder="Message the team (stays local in this prototype)…" autocomplete="off">
            <button class="btn primary" type="submit">Send</button>
          </form>
        </div>
      </div>
      <p class="hint">v0.1 stores new messages in memory only for this session.</p>`;
  }

  function viewCalendar() {
    const b = biz();
    const y = state.calYear, m = state.calMonth;
    const first = new Date(y, m, 1);
    const startDow = (first.getDay() + 6) % 7; // Mon=0
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const today = new Date();
    const isThisMonth = today.getFullYear() === y && today.getMonth() === m;
    const monthName = first.toLocaleString('en-AU', { month: 'long', year: 'numeric' });
    const byDay = {};
    // v0.6.0: the built-in sample reminders are December 2026 examples; real bookings come from Bookings (work-bookings-ui.js)
    const samples = !LIVE && y === 2026 && m === 11 ? b.bookings : [];
    const real = window.HubWorkUI && window.HubWorkUI.calendarEvents ? window.HubWorkUI.calendarEvents(b, y, m) : [];
    const all = samples.concat(real);
    all.forEach((ev) => {
      (byDay[ev.day] || (byDay[ev.day] = [])).push(ev);
    });
    const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    let cells = '';
    for (let i = 0; i < startDow; i++) cells += `<div class="cal-cell out"></div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const evs = byDay[d] || [];
      const todayCls = isThisMonth && d === today.getDate() ? ' today' : '';
      const has = evs.length ? ' has-evt' : '';
      cells += `<div class="cal-cell${todayCls}${has}"><div class="d">${d}</div>${
        evs.map((e) => e.booking
          ? `<button type="button" class="cal-evt bk" data-wk="open-booking" data-id="${esc(e.id)}" title="${esc(e.time + ' · ' + e.staff)}">${esc(e.time.slice(0, 5))} ${esc(e.title)}</button>`
          : `<span class="cal-evt${e.remind ? ' remind' : ''}" title="${esc(e.time)}">${esc(e.title)}</span>`).join('')
      }</div>`;
    }
    const list = all.slice().sort((a, c) => a.day - c.day || String(a.time).localeCompare(String(c.time)));
    return `
      ${head('Calendar', `Bookings & reminders · <strong>${esc(b.name)}</strong> · bookings come from <button type="button" class="link-btn" data-nav="bookings">Bookings</button> (Sydney time)`)}
      <div class="cal-toolbar">
        <button type="button" class="btn" data-action="cal-prev">←</button>
        <h3>${esc(monthName)}</h3>
        <button type="button" class="btn" data-action="cal-next">→</button>
        <button type="button" class="btn ghost" data-action="cal-today">Today</button>
      </div>
      <div class="cal-grid">
        ${dows.map((d) => `<div class="cal-dow">${d}</div>`).join('')}
        ${cells}
      </div>
      <div class="card cal-list">
        <h3 class="card-title">This month</h3>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Date</th><th>Time</th><th>Booking</th><th>Reminder</th></tr></thead>
            <tbody>
              ${list.map((e) => `<tr${e.booking ? ` data-booking="${esc(e.id)}"` : ''}>
                <td>${esc((window.HubCRM && window.HubCRM.fmtDate(y + '-' + String(m + 1).padStart(2, '0') + '-' + String(e.day).padStart(2, '0'))) || (String(e.day).padStart(2, '0') + '/' + String(m + 1).padStart(2, '0') + '/' + y))}</td>
                <td>${esc(e.time)}</td>
                <td>${e.booking ? `<button type="button" class="link-btn" data-wk="open-booking" data-id="${esc(e.id)}">${esc(e.title)}</button> <span class="muted small">with ${esc(e.staff)}</span>${e.example ? ' <span class="badge sample">EXAMPLE</span>' : ''}` : esc(e.title)}</td>
                <td>${e.booking ? '<span class="pill blue">Booking</span>' : e.remind ? '<span class="pill amber">On</span>' : '<span class="pill">Off</span>'}</td>
              </tr>`).join('') || '<tr><td colspan="4">No bookings</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  const squareBadge = (list) => (list.some((x) => x.source === 'square')
    ? '<span class="badge info">Includes Square import</span>' : sampleBadge());

  function viewProducts() {
    const b = biz();
    return `
      ${head('Products', `Catalogue for <strong>${esc(b.name)}</strong> · Square-style`, squareBadge(b.products))}
      <div class="row-btns">
        <button type="button" class="btn primary" data-action="toggle-product-form">${state.productForm ? 'Close form' : 'Add product'}</button>
        <button type="button" class="btn sky" data-nav="integrations">Import from Square (CSV)</button>
      </div>
      <p class="note">Import your Square <strong>Item library</strong> CSV on the Integrations screen. Live sync with the Square API comes later.</p>
      ${state.productForm ? `
        <div class="card">
          <h3 class="card-title">New product</h3>
          <form class="fields" data-action="add-product">
            <label>Name</label><input name="name" required placeholder="Product name">
            <label>Price (AUD)</label><input name="price" type="number" step="0.01" min="0" required placeholder="0.00">
            <label>Category</label><input name="cat" placeholder="e.g. Cakes">
            <label>SKU</label><input name="sku" placeholder="Optional">
            <button class="btn primary" type="submit">Save (local sample)</button>
          </form>
        </div>` : ''}
      <div class="product-grid">
        ${b.products.map((p) => `
          <div class="product">
            <h3>${esc(p.name)}</h3>
            <p class="cat">${esc(p.cat)} · ${esc(p.sku || 'no SKU')}${p.source === 'square' ? ' · <span class="tag">Square</span>' : ''}</p>
            <p class="price">${p.priceVariable ? 'Variable' : money(p.price)}</p>
            ${p.qty != null ? `<p class="muted small">In stock: ${esc(p.qty)}</p>` : ''}
          </div>`).join('') || '<p class="muted">No products yet.</p>'}
      </div>`;
  }

  function saleItemsText(s) {
    if (!s.items || !s.items.length) return '<span class="muted">No item detail</span>';
    const t = s.items.slice(0, 3).map((i) => `${esc(i.qty)}× ${esc(i.name)}${i.variation && !/^regular$/i.test(i.variation) ? ' (' + esc(i.variation) + ')' : ''}`).join(', ');
    return t + (s.items.length > 3 ? ` +${s.items.length - 3} more` : '');
  }

  function viewSales() {
    const b = biz();
    const all = (b.sales || []).slice().sort((x, y) => String(y.when || y.date).localeCompare(String(x.when || x.date)));
    const q = state.salesQuery.trim().toLowerCase();
    const cname = (s) => { const c = b.customers.find((x) => x.id === s.contactId); return c ? c.name : (s.customerName || ''); };
    const rows = all.filter((s) => !q || [s.txnId, cname(s), (s.items || []).map((i) => i.name).join(' '), s.tender, s.location].join(' ').toLowerCase().includes(q));
    const sumOf = (k) => all.reduce((a, s) => a + (s[k] != null ? s[k] : 0), 0);
    const linked = all.filter((s) => s.contactId).length;
    const net = all.some((s) => s.net != null) ? sumOf('net') : null;
    return `
      ${head('Sales', `Orders &amp; payments for <strong>${esc(b.name)}</strong>`, '<span class="badge info">Square import</span>')}
      ${all.length ? `
      <div class="grid-stats">
        <div class="stat"><p class="label">Sales imported</p><p class="value" id="sales-count">${all.length}</p><p class="delta flat">transactions</p></div>
        <div class="stat"><p class="label">Gross sales</p><p class="value">${aud(sumOf('gross'))}</p><p class="delta flat">Square export</p></div>
        <div class="stat"><p class="label">Net sales</p><p class="value">${aud(net)}</p><p class="delta flat">after discounts</p></div>
        <div class="stat"><p class="label">Linked to contacts</p><p class="value">${linked}/${all.length}</p><p class="delta flat">by Square customer ID or name</p></div>
      </div>
      <div class="search-row"><input id="sales-search" type="search" placeholder="Search customer, item, transaction ID…" value="${esc(state.salesQuery)}"></div>
      <div class="table-wrap">
        <table class="data" id="sales-table">
          <thead><tr><th>Date</th><th>Customer</th><th>Items</th><th class="num">Gross</th><th class="num">Net</th><th class="num">Collected</th><th>Channel</th><th>Transaction</th></tr></thead>
          <tbody>
            ${rows.slice(0, 200).map((s) => `<tr>
              <td>${esc(fmtWhen(s.when || s.date))}</td>
              <td>${s.contactId ? `<strong>${esc(cname(s))}</strong>` : (esc(cname(s)) || '<span class="muted">Walk-in / none</span>')}</td>
              <td>${saleItemsText(s)}</td>
              <td class="num">${aud(s.gross)}</td><td class="num">${aud(s.net)}</td><td class="num">${aud(s.total)}</td>
              <td>${esc(s.tender || s.channel || '')}${s.eventType && s.eventType !== 'Payment' ? ` <span class="tag">${esc(s.eventType)}</span>` : ''}</td>
              <td><code>${esc(s.txnId)}</code></td>
            </tr>`).join('') || '<tr><td colspan="8">No matches</td></tr>'}
          </tbody>
        </table>
      </div>
      <p class="hint">${rows.length} of ${all.length} sales${rows.length > 200 ? ' · showing the latest 200' : ''}. Amounts in AUD from your Square CSV exports.</p>`
      : `<div class="placeholder">${window.HubArt ? `<div class="art" aria-hidden="true">${HubArt.svg('sales')}</div>` : ''}<p><strong>No sales yet for ${esc(b.name)}.</strong></p>
         <p class="muted">Import the Square <em>Transactions</em> and <em>Item sales detail</em> exports on the Integrations screen.</p>
         <p><button type="button" class="btn primary" data-nav="integrations">Go to Square import</button></p></div>`}`;
  }

  /* ---------- Integrations: Square CSV import ---------- */
  const SQ_COLS = {
    customers: [['Name', (r) => r.name], ['Email', (r) => r.email], ['Phone', (r) => r.phone], ['Company', (r) => r.company], ['Visits', (r) => r.visits], ['Spend', (r) => r.totalSpend != null ? aud(r.totalSpend) : ''], ['Square ID', (r) => r.squareId]],
    items: [['Item', (r) => r.name], ['SKU', (r) => r.sku], ['Category', (r) => r.category], ['Price', (r) => r.priceVariable ? 'Variable' : aud(r.price)], ['Qty', (r) => r.qty], ['Token', (r) => r.token]],
    transactions: [['Date', (r) => fmtWhen(r.date + (r.time ? 'T' + r.time.slice(0, 5) : ''))], ['Transaction ID', (r) => r.txnId], ['Gross', (r) => aud(r.gross)], ['Net', (r) => aud(r.net)], ['Collected', (r) => aud(r.total)], ['Customer', (r) => r.customerName || r.customerId]],
    itemsales: [['Date', (r) => fmtWhen(r.date + (r.time ? 'T' + r.time.slice(0, 5) : ''))], ['Transaction ID', (r) => r.txnId], ['Item', (r) => r.item + (r.pricePoint ? ' (' + r.pricePoint + ')' : '')], ['Qty', (r) => r.qty], ['Gross', (r) => aud(r.gross)], ['Customer', (r) => r.customerName || r.customerId]],
  };

  function sqRecompute() {
    const sq = state.sq, b = biz();
    sq.files = sq.tables.map((t) => window.HubSquare.analyse(t.table, t.name, t.force));
    if (!sq.files.some((a) => a.kind && a.records.length)) { sq.preview = null; return; }
    const trial = clone({ customers: b.customers, products: b.products, sales: b.sales });
    sq.preview = window.HubSquare.applyImport(trial, sq.files);
  }

  function sqFileCard(a, i) {
    const H = window.HubSquare;
    const cols = a.kind ? SQ_COLS[a.kind] : [];
    const found = a.mapping.filter((m) => m.found), missing = a.mapping.filter((m) => !m.found);
    return `
      <div class="card sq-file" data-sq-file="${i}">
        <div class="sq-file-head">
          <div>
            <strong>${esc(a.filename)}</strong>
            ${a.kind ? `<span class="badge ok">${esc(a.kindLabel)}${a.detected ? ' · auto-detected' : ''}</span>` : '<span class="badge sample">Not recognised</span>'}
          </div>
          <div class="row-btns">
            <label class="small muted">Treat as
              <select data-sq-kind="${i}">
                <option value="">Auto-detect</option>
                ${H.KIND_ORDER.map((k) => `<option value="${k}" ${state.sq.tables[i].force === k ? 'selected' : ''}>${esc(H.KIND_LABEL[k])}</option>`).join('')}
              </select>
            </label>
            <button type="button" class="btn ghost" data-action="sq-remove" data-i="${i}">Remove</button>
          </div>
        </div>
        <p class="small muted">${a.rowCount} rows · <strong>${a.records.length}</strong> ready to import · ${a.skipped.length} skipped${a.dateNote ? ' · ' + esc(a.dateNote) : ''}</p>
        ${a.warnings.length ? `<ul class="sq-warn small">${a.warnings.slice(0, 6).map((w) => `<li>${esc(w)}</li>`).join('')}${a.warnings.length > 6 ? `<li>…and ${a.warnings.length - 6} more</li>` : ''}</ul>` : ''}
        ${a.skipped.length ? `<details class="collapse"><summary>${a.skipped.length} skipped row${a.skipped.length === 1 ? '' : 's'}</summary><div class="body small">${a.skipped.slice(0, 10).map((s) => `Row ${s.line}: ${esc(s.why)}`).join('<br>')}</div></details>` : ''}
        ${a.kind ? `
        <details class="collapse" open><summary>First ${a.preview.length} rows</summary>
          <div class="table-wrap"><table class="data sq-preview">
            <thead><tr>${cols.map((c) => `<th>${esc(c[0])}</th>`).join('')}</tr></thead>
            <tbody>${a.preview.map((r) => `<tr>${cols.map((c) => `<td>${esc(c[1](r) == null ? '' : c[1](r))}</td>`).join('')}</tr>`).join('')}</tbody>
          </table></div>
        </details>
        <details class="collapse"><summary>Field mapping (${found.length} of ${a.mapping.length} columns found)</summary>
          <div class="table-wrap"><table class="data sq-map">
            <thead><tr><th>Hub field</th><th>Square column in your file</th></tr></thead>
            <tbody>
              ${found.map((m) => `<tr><td>${esc(m.label)}</td><td><code>${esc(m.columns.join(' + '))}</code></td></tr>`).join('')}
              ${missing.map((m) => `<tr class="muted"><td>${esc(m.label)}</td><td>${m.req ? '<strong>not found (needed)</strong>' : 'not in this file'}</td></tr>`).join('')}
            </tbody>
          </table></div>
        </details>` : ''}
      </div>`;
  }

  function sqImpactRow(label, r, extra) {
    if (!r) return '';
    return `<tr><td>${label}</td><td class="num">${r.added}</td><td class="num">${r.updated || 0}</td>${extra}<td class="num">${r.unchanged || 0}</td></tr>`;
  }

  /* v0.8.0: live-link status per business. Nothing is connected live; CSV / export imports work today with no tokens. */
  const LIVE_LINKS = [
    { key: 'square', name: 'Square', needs: 'a Square Developer app and a production access token (read scopes for customers, items, orders, payments and bookings), kept on a small server / Edge Function — never in this page.' },
    { key: 'meta', name: 'Facebook Page + Instagram', needs: 'a Facebook Page with a linked Instagram professional account, a Meta app, and a Page access token with read permissions for Page and Instagram insights, comments and messages. Some permissions need Meta App Review.' },
    { key: 'x', name: 'X', needs: 'an X developer account on pay-per-use credits (reads are charged per post / mention / DM event) and a server to hold the keys.' },
    { key: 'youtube', name: 'YouTube', needs: 'a Google Cloud project with the YouTube Data API and YouTube Analytics API enabled, and an OAuth client the channel owner signs in with.' },
  ];
  function liveLinksCard() {
    return `<div class="card" id="live-links">
      <h3 class="card-title">Live links · status per business</h3>
      <p class="small muted">Live connections are not set up. Until they are, use the file imports below — they work today and need no tokens or passwords.</p>
      <div class="table-wrap"><table class="data" id="live-links-table">
        <thead><tr><th>Business</th>${LIVE_LINKS.map((l) => `<th>${esc(l.name)}</th>`).join('')}</tr></thead>
        <tbody>${BUSINESSES.map((b) => `<tr data-biz="${esc(b.id)}"><td><strong>${esc(b.name)}</strong></td>${LIVE_LINKS.map((l) => `<td data-label="${esc(l.name)}"><span class="pill amber">Not connected</span></td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <details class="collapse"><summary>What a live link would need</summary><div class="body"><ul class="small">${LIVE_LINKS.map((l) => `<li><strong>${esc(l.name)}</strong> — ${esc(l.needs)}</li>`).join('')}</ul></div></details>
    </div>`;
  }

  function viewIntegrations() {
    const b = biz();
    const sq = state.sq;
    const p = sq.preview, res = sq.result;
    const ready = sq.files.some((a) => a.kind && a.records.length);
    const ago = (iso) => { try { return window.HubCRM.fmtAt(window.HubCRM.sydneyNow(new Date(iso))); } catch (e) { return iso; } };
    return `
      ${head('Integrations', `Bring data into <strong>${esc(b.name)}</strong>`, '<span class="badge info">CSV import · no login needed</span>')}
      ${liveLinksCard()}
      <div class="card">
        <h3 class="card-title">Square import <span class="muted small">(Dashboard CSV exports)</span></h3>
        <p class="small muted">Everything you import goes into <strong>${esc(b.name)}</strong> only — switch business in the header first if this is the wrong one.
          Importing the same file again is safe: records are matched, not duplicated. Customers are tagged <span class="tag">Square</span>.</p>
        <div class="sq-drop" id="sq-drop" tabindex="0">
          <p><strong>Drop Square CSV files here</strong> or choose them:</p>
          <input type="file" id="sq-file" accept=".csv,text/csv" multiple>
          <p class="small muted">Customers · Item library · Transactions · Item sales detail. You can add several at once.</p>
        </div>
        ${sq.error ? `<p class="note warn" role="alert">${esc(sq.error)}</p>` : ''}
      </div>
      ${sq.files.map(sqFileCard).join('')}
      ${sq.files.length && !ready ? '<div class="row-btns"><button type="button" class="btn ghost" data-action="sq-clear">Clear files</button></div>' : ''}
      ${ready && p ? `
      <div class="card" id="sq-impact">
        <h3 class="card-title">What will happen in ${esc(b.name)}</h3>
        <div class="table-wrap"><table class="data">
          <thead><tr><th></th><th class="num">New</th><th class="num">Updated</th><th class="num">Matched to existing contacts / products</th><th class="num">Unchanged</th></tr></thead>
          <tbody>
            ${sqImpactRow('Customers (CRM contacts)', p.customers, `<td class="num">${p.customers ? p.customers.matchedExisting : ''}</td>`)}
            ${sqImpactRow('Products', p.products, `<td class="num">${p.products ? p.products.matchedExisting : ''}</td>`)}
            ${sqImpactRow('Sales', p.sales, '<td class="num">—</td>')}
          </tbody>
        </table></div>
        <p class="small muted">${p.lines ? `${p.lines.lines} item lines on ${p.lines.salesWithItems} sales · ` : ''}${p.link ? `${p.link.linked} of ${p.link.total} sales linked to a customer` : ''}</p>
        <div class="row-btns">
          <button type="button" class="btn primary" id="sq-go" data-action="sq-import">Import into ${esc(b.name)}</button>
          <button type="button" class="btn ghost" data-action="sq-clear">Clear files</button>
        </div>
      </div>` : ''}
      ${res ? `
      <div class="card sq-done" id="sq-result" role="status">
        <h3 class="card-title">Import finished</h3>
        <p class="small">${[res.customers && `Customers: <strong>${res.customers.added}</strong> new, ${res.customers.updated + res.customers.matchedExisting} updated, ${res.customers.unchanged} unchanged`,
          res.products && `Products: <strong>${res.products.added}</strong> new, ${res.products.updated + res.products.matchedExisting} updated, ${res.products.unchanged} unchanged`,
          res.sales && `Sales: <strong>${res.sales.added}</strong> new, ${res.sales.updated} updated, ${res.sales.unchanged} unchanged`].filter(Boolean).join(' · ')}</p>
        <div class="row-btns">
          <button type="button" class="btn" data-nav="customers">View customers</button>
          <button type="button" class="btn" data-nav="products">View products</button>
          <button type="button" class="btn" data-nav="sales">View sales</button>
        </div>
      </div>` : ''}
      <div class="card">
        <h3 class="card-title">How to export from Square Dashboard</h3>
        <ol class="small sq-steps">
          <li><strong>Customers</strong> — Customers › Customer directory › Directory › <em>Import/Export</em> › Export customers (CSV).</li>
          <li><strong>Item library</strong> — Items &amp; services › Items › Item library › <em>Actions</em> › Export library › choose CSV.</li>
          <li><strong>Transactions</strong> — Payments &amp; invoices › Transactions › set the date range › <em>Export</em> › Generate <em>Transactions CSV</em>.</li>
          <li><strong>Item sales detail</strong> — same Transactions page (same date range) › <em>Export</em> › Generate <em>Items Detail CSV</em>. (Also available at Reports › Sales › Item sales › Export › Detail CSV.)</li>
        </ol>
        <p class="hint">Menu names vary slightly between Square accounts. Big exports may download as a .zip split into several CSVs — unzip them and add all the CSVs. Import Customers first, then Items, Transactions and Item details — the Hub orders them for you if you add them together.</p>
      </div>
      <div class="card">
        <h3 class="card-title">Import history · ${esc(b.name)}</h3>
        ${(b.importLog || []).length ? `<ul class="small">${b.importLog.slice().reverse().slice(0, 8).map((l) => `<li>${esc(ago(l.at))} — ${esc(l.summary)}</li>`).join('')}</ul>` : '<p class="small muted">Nothing imported yet for this business.</p>'}
        <div class="row-btns">
          <button type="button" class="btn ghost" data-action="sq-reset">${LIVE ? 'Clear imported Square data for this business' : 'Reset this business to sample data'}</button>
        </div>
        <p class="hint">Imported data is stored in this browser only (localStorage) until the Supabase backend is wired up. Live Square API sync (bookings, payments) needs a Square access token and is not part of this CSV import.</p>
      </div>`;
  }

  function viewWebsite() {
    const b = biz();
    return `
      ${head('Website integration', esc(b.name))}
      <div class="placeholder">
        <h3>${esc(b.website.status)}</h3>
        <p>URL: <strong>${esc(b.website.url)}</strong></p>
        <p style="margin-top:10px">${esc(b.website.note)}</p>
        <div class="row-btns" style="justify-content:center;margin-top:14px">
          <button type="button" class="btn primary" data-action="toast" data-msg="Website connect — placeholder. Will use embed tokens per tenant.">Connect site</button>
          <button type="button" class="btn" data-action="toast" data-msg="Widget builder — placeholder.">Booking widget</button>
        </div>
      </div>
      <details class="collapse">
        <summary>Planned capabilities</summary>
        <div class="body">
          Embed booking and lead forms, sync products to an online storefront, attribute website trials
          back into Leads, and let the AI team update copy with approval. Per-tenant domains for white-label (Business plan).
        </div>
      </details>`;
  }

  function viewAi() {
    return `
      ${head('AI team control', `Operate ${esc(biz().name)} without juggling every bot`)}
      <p class="note">Idea: one Hub for your Autoprod bots instead of connecting each tool one by one.</p>
      <div class="grid-stats">
        <div class="stat"><p class="label">Bots linked</p><p class="value">0</p><p class="delta flat">placeholder</p></div>
        <div class="stat"><p class="label">Auto tasks</p><p class="value">—</p><p class="delta flat">not live</p></div>
        <div class="stat"><p class="label">Approvals waiting</p><p class="value">0</p><p class="delta flat">sample</p></div>
      </div>
      <div class="placeholder">
        <h3>Connect your AI team</h3>
        <p>Later: grant bots scoped access to this tenant (social, calendar, leads, customers) with approval gates for posts and spends.</p>
        <div class="row-btns" style="justify-content:center;margin-top:14px">
          <button type="button" class="btn primary" data-action="toast" data-msg="Bot connector — not wired in v0.1.">Add bot</button>
        </div>
      </div>
      <details class="collapse">
        <summary>Why this matters for SaaS</summary>
        <div class="body">
          Clients buy Hub, then optionally attach Autoprod (or their own) agents under role-based permissions.
          Data stays inside their tenant. Your bots talk to one API instead of HighLevel + Monday + Square separately.
        </div>
      </details>`;
  }

  function viewAccount() {
    return `
      ${head(LIVE ? 'Settings' : 'Account & plan', LIVE ? 'Backup and storage for <strong>Autoprod Hub</strong> on this device' : 'Multi-tenant SaaS controls · sample tenant')}
      ${window.HubBackup ? window.HubBackup.panel() : ''}
${LIVE ? `<div class="card"><h3 class="card-title">Billing</h3><p class="small">Stripe is <strong>off</strong> (disconnected). Nothing is charged.</p></div>` : `      <div class="card">
        <h3 class="card-title">Current account</h3>
        <p class="small muted">Tenant ID <code>${esc(TENANT.id)}</code> · status
          <span class="pill amber">${esc(TENANT.status)}</span>
          · ${TENANT.trialDaysLeft} days left on trial (sample)</p>
        <p><strong>${esc(TENANT.name)}</strong> · plan <span class="badge plan">${esc(TENANT.planLabel)}</span></p>
        <p class="small muted">Seats ${TENANT.seatsUsed}/${TENANT.seats} · businesses ${BUSINESSES.length} / ${TENANT.businessesLimit}</p>
        <div class="row-btns">
          <button type="button" class="btn primary" data-action="stripe-checkout" data-plan="${esc(TENANT.plan)}">Upgrade with Stripe</button>
          <button type="button" class="btn" data-action="stripe-portal">Customer portal</button>
        </div>
        <p class="hint">Buttons call the same pattern as WeightClass HQ (checkout session → portal). <strong>No live keys in v0.1</strong> — see <code>stripe/STRIPE.md</code>.</p>
      </div>
      <h3 style="margin:8px 0 10px;font-size:16px">Plans</h3>
      <div class="plan-cards">
        ${PLANS.map((p) => `
          <div class="plan-card ${p.current ? 'current' : ''}">
            ${p.current ? '<span class="badge plan">Current (sample)</span>' : ''}
            <h3>${esc(p.name)}</h3>
            <p class="muted small">${esc(p.blurb)}</p>
            <p class="price">A$${p.price}<span class="muted small">/${p.cycle}</span></p>
            <ul>${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
            <div class="row-btns">
              <button type="button" class="btn ${p.current ? '' : 'primary'}" data-action="stripe-checkout" data-plan="${esc(p.id)}" ${p.current ? 'disabled' : ''}>
                ${p.current ? 'Selected' : 'Choose ' + esc(p.name)}
              </button>
            </div>
          </div>`).join('')}
      </div>
      <div class="card">
        <h3 class="card-title">Backend status (stage 1)</h3>
        <p class="small muted">Mode: <strong>${esc((window.AUTOPROD_HUB_CONFIG&&window.AUTOPROD_HUB_CONFIG.mode)||'local-seed')}</strong>
          · Supabase ${ (window.AUTOPROD_HUB_CONFIG&&window.AUTOPROD_HUB_CONFIG.configured) ? '<span class="pill green">configured</span>' : '<span class="pill amber">not configured — using local seed</span>' }
          · Stripe ${ (window.AUTOPROD_HUB_STRIPE&&window.AUTOPROD_HUB_STRIPE.configured)||(window.AUTOPROD_HUB_CONFIG&&window.AUTOPROD_HUB_CONFIG.configured) ? '<span class="pill green">ready</span>' : '<span class="pill amber">stub</span>' }</p>
        <p class="hint">Data lives in schema <code>hub</code> on the shared WC HQ Supabase project (see <code>saas/docs/SEPARATION.md</code>). Stripe is built but <strong>disconnected</strong> until product sign-off.</p>
      </div>
      <div class="card" style="margin-top:12px">
        <h3 class="card-title">Sellable multi-tenant checklist</h3>
        <div class="tenant-box">
          <div class="tenant-item"><strong>Auth</strong> Email / magic link or OAuth per tenant (Supabase Auth, same as WC HQ).</div>
          <div class="tenant-item"><strong>Data isolation</strong> Every row tagged with account_id; RLS so tenants never see each other.</div>
          <div class="tenant-item"><strong>Billing</strong> Stripe Checkout + Customer Portal + webhooks (mirror WC HQ billing function).</div>
          <div class="tenant-item"><strong>Roles</strong> Owner / admin / member / AI-bot scopes per business.</div>
          <div class="tenant-item"><strong>White-label</strong> Business plan: custom logo, colours, optional custom domain.</div>
          <div class="tenant-item"><strong>Square</strong> OAuth per tenant to import catalogue &amp; orders (not in v0.1).</div>
        </div>
      </div>`}

      ${LIVE ? '' : '<p class="hint"><a href="landing.html">Open the public landing + pricing page</a> · see also PRICING.md and stripe/STRIPE.md</p>'}`;
  }

  const views = {
    dashboard: viewDashboard,
    social: viewSocial,
    chat: viewChat,
    calendar: viewCalendar,
    products: viewProducts,
    sales: viewSales,
    integrations: viewIntegrations,
    website: viewWebsite,
    ai: viewAi,
    account: viewAccount,
  };

  function render() {
    fillBizSelect();
    renderNav();
    const main = $('#main');
    main.innerHTML = (views[state.view] || viewDashboard)();
    wireSales();
    wireFeed();
    // wire search
    const search = $('#cust-search');
    if (search) {
      search.addEventListener('input', () => {
        state.customerQuery = search.value;
        // light re-render without losing focus: update tbody only would be nicer; full render ok for v0.1
        const pos = search.selectionStart;
        render();
        const again = $('#cust-search');
        if (again) { again.focus(); again.setSelectionRange(pos, pos); }
      });
    }
  }

  function wireSales() {
    const ss = $('#sales-search');
    if (!ss) return;
    ss.addEventListener('input', () => {
      state.salesQuery = ss.value;
      const pos = ss.selectionStart;
      render();
      const again = $('#sales-search');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
  }

  async function sqAddFiles(fileList) {
    const sq = state.sq;
    sq.error = ''; sq.result = null;
    const H = window.HubSquare;
    for (const f of [...fileList]) {
      try {
        if (!/\.(csv|txt)$/i.test(f.name) && f.type && !/csv|text/.test(f.type)) { sq.error = f.name + ' is not a CSV file. Use the CSV option when exporting from Square.'; continue; }
        const text = H.decodeBuffer(await f.arrayBuffer());
        const table = H.readTable(text);
        if (!table.headers.length) { sq.error = f.name + ' is empty.'; continue; }
        sq.tables.push({ name: f.name, table, force: '' });
      } catch (err) { sq.error = 'Could not read ' + f.name + ': ' + err.message; }
    }
    sq.tables.forEach((t) => { if (!t.force) delete t.force; });
    sqRecompute();
    render();
  }

  function onAction(e) {
    const t = e.target.closest('[data-action]');
    if (!t) return;
    const action = t.getAttribute('data-action');
    if (action === 'toast') {
      toast(t.getAttribute('data-msg') || 'Placeholder');
      return;
    }
    if (action === 'channel') {
      state.channel = t.getAttribute('data-id');
      render();
      return;
    }
    if (action === 'cal-prev') {
      state.calMonth -= 1;
      if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
      render();
      return;
    }
    if (action === 'cal-next') {
      state.calMonth += 1;
      if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
      render();
      return;
    }
    if (action === 'cal-today') {
      const n = new Date();
      state.calMonth = n.getMonth();
      state.calYear = n.getFullYear();
      render();
      return;
    }
    if (action === 'toggle-product-form') {
      state.productForm = !state.productForm;
      render();
      return;
    }
    if (action === 'sq-remove') {
      state.sq.tables.splice(+t.getAttribute('data-i'), 1);
      sqRecompute(); render();
      return;
    }
    if (action === 'sq-clear') {
      state.sq = { files: [], tables: [], preview: null, result: null, error: '' };
      render();
      return;
    }
    if (action === 'sq-import') {
      const b = biz();
      const files = state.sq.files.filter((a) => a.kind && a.records.length);
      if (!files.length) return;
      const res = window.HubSquare.applyImport(b, files);
      const bits = [];
      if (res.customers) bits.push(res.customers.added + ' customers new');
      if (res.products) bits.push(res.products.added + ' products new');
      if (res.sales) bits.push(res.sales.added + ' sales new');
      b.importLog = (b.importLog || []).concat([{ at: new Date().toISOString(), summary: files.map((a) => a.filename).join(', ') + ' → ' + (bits.join(', ') || 'no new records') }]);
      persist(b);
      state.sq = { files: [], tables: [], preview: null, result: res, error: '' };
      toast('Imported into ' + b.name);
      render();
      return;
    }
    if (action === 'sq-reset') {
      const b = biz();
      if (!window.confirm(LIVE ? 'Clear imported Square customers, products and sales for ' + b.name + ' from this browser? A snapshot is saved first so you can undo from Settings › Backup.' : 'Reset ' + b.name + ' to its starting sample data? Imported Square customers, products and sales for this business will be removed from this browser.')) return;
      resetBiz(b);
      if (C.reconcile(b.crm, b.customers)) persistCrm(b);
      state.sq = { files: [], tables: [], preview: null, result: null, error: '' };
      toast(b.name + ' reset');
      render();
      return;
    }
    if (action === 'soc-tab') { state.soc.tab = t.getAttribute('data-tab'); render(); return; }
    if (action === 'soc-import-for') { state.soc.tab = 'import'; state.soc.focus = t.getAttribute('data-plat') || ''; render(); const d = $('#soc-drop'); if (d) d.scrollIntoView({ block: 'center' }); return; }
    if (action === 'soc-goto-import') { state.view = 'social'; state.soc.tab = 'import'; render(); return; }
    if (action === 'soc-live') { const p = t.getAttribute('data-plat'); state.soc.liveOpen = state.soc.liveOpen === p ? '' : p; render(); return; }
    if (action === 'soc-remove') { state.soc.tables.splice(+t.getAttribute('data-i'), 1); socRecompute(); render(); return; }
    if (action === 'soc-clear') { Object.assign(state.soc, { tables: [], files: [], preview: null, result: null, error: '', inferred: {} }); render(); return; }
    if (action === 'soc-more') { state.soc.feedMore = true; render(); return; }
    if (action === 'soc-promote') { socPromote(t.getAttribute('data-key')); render(); return; }
    if (action === 'soc-crm') { socToCrm(t.getAttribute('data-key')); render(); return; }
    if (action === 'soc-import') {
      const b = biz(), H = window.HubSocial;
      const files = state.soc.files.filter((a) => a.kind && a.records.length && !a.needsPlatform && !a.needsMetric);
      if (!files.length) return;
      const res = H.applyImport(b.socialData, files);
      Object.keys(state.soc.inferred || {}).forEach((k) => { if (state.soc.inferred[k] && !b.socialData.owners[k]) b.socialData.owners[k] = state.soc.inferred[k]; });
      const bits = [];
      if (res.posts) bits.push(res.posts.added + ' posts new');
      if (res.daily) bits.push(res.daily.added + ' daily rows new');
      if (res.engagement) bits.push(res.engagement.added + ' comments/DMs new');
      b.socialData.log = (b.socialData.log || []).concat([{ at: new Date().toISOString(), platforms: Object.keys(res.byPlatform), summary: files.map((a) => a.filename).join(', ') + ' → ' + (bits.join(', ') || 'no new records') }]);
      persistSoc(b);
      Object.assign(state.soc, { tables: [], files: [], preview: null, result: res, error: '', inferred: {} });
      toast('Social data imported into ' + b.name);
      render();
      return;
    }
    if (action === 'soc-reset') {
      const b = biz();
      if (!window.confirm('Remove all imported social data (posts, daily metrics, comments/DMs and promoted social leads) for ' + b.name + ' from this browser? Customers and pipeline leads in the CRM are kept.')) return;
      b.socialData = emptySoc(); persistSoc(b);
      state.soc = Object.assign(freshSoc(), { tab: 'import' });
      toast('Social data removed for ' + b.name);
      render();
      return;
    }
    if (action === 'stripe-checkout') {
      // Mirror WC HQ: POST billing {action:'checkout', plan, cycle} → redirect to session.url
      const plan = t.getAttribute('data-plan') || 'pro';
      if (window.AutoprodHubBilling) {
        window.AutoprodHubBilling.checkout({ plan, cycle: 'monthly' });
      } else {
        toast('Stripe checkout stub: plan=' + plan + ' · keys not configured (see stripe/STRIPE.md)');
      }
      return;
    }
    if (action === 'stripe-portal') {
      if (window.AutoprodHubBilling) {
        window.AutoprodHubBilling.portal();
      } else {
        toast('Stripe portal stub · keys not configured (see stripe/STRIPE.md)');
      }
      return;
    }
  }

  document.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      state.view = nav.getAttribute('data-nav');
      render();
      return;
    }
    onAction(e);
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t && t.id === 'soc-file') { socAddFiles(t.files); return; }
    if (t && t.hasAttribute) {
      const sc = state.soc;
      const idx = (a) => +t.getAttribute(a);
      if (t.hasAttribute('data-soc-plat')) { sc.tables[idx('data-soc-plat')].platform = t.value; socRecompute(); render(); return; }
      if (t.hasAttribute('data-soc-kind')) { sc.tables[idx('data-soc-kind')].kind = t.value; socRecompute(); render(); return; }
      if (t.hasAttribute('data-soc-metric')) { sc.tables[idx('data-soc-metric')].metric = t.value; socRecompute(); render(); return; }
      if (t.hasAttribute('data-soc-filter')) { const k = t.getAttribute('data-soc-filter'); sc[k] = (k === 'range') ? +t.value : t.value; if (k === 'feedPlatform' || k === 'feedFilter') sc.feedMore = false; render(); return; }
      if (t.hasAttribute('data-soc-owner')) { const b = biz(); const v = t.value.trim(); if (v) b.socialData.owners[t.getAttribute('data-soc-owner')] = v; else delete b.socialData.owners[t.getAttribute('data-soc-owner')]; persistSoc(b); socRecompute(); render(); return; }
    }
    if (t && t.id === 'sq-file') { sqAddFiles(t.files); return; }
    if (t && t.hasAttribute && t.hasAttribute('data-sq-kind')) {
      const i = +t.getAttribute('data-sq-kind');
      state.sq.tables[i].force = t.value || '';
      if (!t.value) delete state.sq.tables[i].force;
      sqRecompute(); render();
    }
  });
  const dropZone = (e) => e.target.closest && e.target.closest('#sq-drop, #soc-drop');
  document.addEventListener('dragover', (e) => { const d = dropZone(e); if (d) { e.preventDefault(); d.classList.add('over'); } });
  document.addEventListener('dragleave', (e) => { const d = dropZone(e); if (d) d.classList.remove('over'); });
  document.addEventListener('drop', (e) => {
    const d = dropZone(e);
    if (!d) return;
    e.preventDefault(); d.classList.remove('over');
    if (e.dataTransfer && e.dataTransfer.files.length) (d.id === 'soc-drop' ? socAddFiles : sqAddFiles)(e.dataTransfer.files);
  });

  document.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-action]');
    if (!form) return;
    e.preventDefault();
    const action = form.getAttribute('data-action');
    if (action === 'chat-send') {
      const input = form.querySelector('input[name="text"]');
      const text = (input && input.value || '').trim();
      if (!text) return;
      const b = biz();
      const list = b.messages[state.channel] || (b.messages[state.channel] = []);
      list.push({ who: 'You', when: 'Just now', text, me: true });
      input.value = '';
      render();
      return;
    }
    if (action === 'add-product') {
      const fd = new FormData(form);
      const name = String(fd.get('name') || '').trim();
      const price = parseFloat(fd.get('price'));
      const cat = String(fd.get('cat') || 'General').trim() || 'General';
      const sku = String(fd.get('sku') || 'NEW').trim() || 'NEW';
      if (!name || !(price >= 0)) return;
      biz().products.push({ name, price, cat, sku });
      if (store[state.bizId]) persist(biz());
      state.productForm = false;
      toast('Product saved locally (sample only)');
      render();
    }
  });

  $('#biz-select').addEventListener('change', (e) => {
    state.bizId = e.target.value;
    state.channel = 'general';
    state.customerQuery = '';
    state.productForm = false;
    state.salesQuery = '';
    state.sq = { files: [], tables: [], preview: null, result: null, error: '' };
    state.soc = freshSoc();
    (window.HubApp.onBizChange || []).forEach((fn) => fn());
    render();
    toast('Switched to ' + biz().name);
  });

  window.HubApp = { squareBadge, views, state, biz, esc, aud, money, head, toast, sampleBadge, fmtWhen, persist, persistSoc, persistCrm, resetCrm, crmInit, socFeed, socPlatTag, crmLeadFor, render, onBizChange: [], BUSINESSES };

  // samples mode (?dev=samples, local tests only): show the prototype banner again
  if (!LIVE) {
    const banner = document.createElement('div');
    banner.className = 'sample-banner'; banner.setAttribute('role', 'status');
    banner.textContent = 'Prototype · sample data is labelled EXAMPLE · Square CSV and social-export imports, leads, follow-ups, marketing drafts, boards and bookings are your real data, kept in this browser · nothing is live';
    // v1.0.2: the v1 shell has no .shell element, so fall back to the v1 app root (then body)
    const shell = document.querySelector('.shell') || document.getElementById('app') || document.body;
    if (shell === document.body) document.body.insertBefore(banner, document.body.firstChild);
    else shell.parentNode.insertBefore(banner, shell);
  } else {
    document.documentElement.setAttribute('data-hub-mode', 'live');
  }

  function checkHubVersion() {
    try {
      fetch('version.json', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((j) => {
        if (!j || !j.version || String(j.version) === String(VERSION)) return;
        if (document.getElementById('hub-version-banner')) return;
        const b = document.createElement('div');
        b.id = 'hub-version-banner';
        b.setAttribute('role', 'status');
        b.style.cssText = 'position:sticky;top:0;z-index:80;background:#1e3a5f;color:#fff;padding:10px 14px;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;font:15px/1.3 system-ui,sans-serif';
        b.innerHTML = '<span>New version, tap to reload</span> <button type="button" class="btn" id="hub-version-reload" style="background:#fff;color:#1e3a5f;border:0;border-radius:8px;padding:6px 12px;font-weight:600;cursor:pointer">Reload</button>';
        const shell = document.querySelector('.v1-frame, .shell') || document.body;
        shell.parentNode.insertBefore(b, shell);
        const btn = document.getElementById('hub-version-reload');
        if (btn) btn.addEventListener('click', () => {
          const u = new URL(location.href);
          u.searchParams.set('hubv', String(j.version));
          location.replace(u.pathname + u.search + u.hash);
        });
      }).catch(() => { /* offline or missing version.json */ });
    } catch (e) { /* ignore */ }
  }

  // boot
  console.info('Autoprod Hub v' + VERSION + ' · tenant', TENANT.id);
  render();
  checkHubVersion();
})();
