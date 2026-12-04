/* Autoprod Hub — bundle-only first-load seed for the private phone test.
   Not part of the v0.7.0 repo tag. Adds labelled EXAMPLE sales, social posts
   and comments/DMs so a fresh browser can open Sales, Social and the Leads
   engagement feed. Skips any business that already has imported data.
   Does not request or store tokens. Nothing is sent. */
(function () {
  'use strict';
  const A = window.HubApp;
  if (!A || !A.BUSINESSES) return;
  const FLAG = 'autoprod_hub_testlink_seeded_v1';
  try { if (localStorage.getItem(FLAG) === '1') return; } catch (e) { /* continue */ }

  const today = (window.HubCRM && window.HubCRM.sydneyToday)
    ? window.HubCRM.sydneyToday()
    : new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const addDays = (iso, n) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + n));
    return dt.toISOString().slice(0, 10);
  };
  const isExampleBiz = (b) => Object.keys(b.leads || {}).some((k) => (b.leads[k] || []).length);

  function seedSales(b) {
    if ((b.sales || []).length) return false;
    const names = (b.customers || []).map((c) => c.name).filter(Boolean);
    const products = (b.products || []).slice(0, 4);
    if (!products.length) return false;
    const rows = [
      { ago: 1, time: '10:14', i: 0, qty: 1 },
      { ago: 2, time: '15:42', i: 1, qty: 1 },
      { ago: 5, time: '09:05', i: 2, qty: 1 },
      { ago: 8, time: '13:20', i: 0, qty: 2 },
      { ago: 12, time: '11:08', i: 3 % Math.max(products.length, 1), qty: 1 },
    ];
    b.sales = rows.map((r, n) => {
      const p = products[r.i % products.length];
      const gross = Math.round((p.price || 0) * r.qty * 100) / 100;
      const tax = Math.round(gross * 0.1 * 100) / 100;
      const net = Math.round((gross - tax) * 100) / 100;
      const date = addDays(today, -r.ago);
      const cust = names[n % Math.max(names.length, 1)] || '';
      const contact = (b.customers || []).find((c) => c.name === cust);
      return {
        id: 'sale_ex_' + b.id + '_' + n,
        txnId: 'EXAMPLE-' + b.id.slice(-4) + '-' + (1001 + n),
        source: 'example',
        paymentId: '',
        date, time: r.time, tz: 'Australia/Sydney',
        when: date + 'T' + r.time,
        gross, discounts: 0, serviceCharges: 0, net, tax, tip: 0, refunds: 0,
        total: gross, fees: 0, netTotal: net,
        tender: 'EXAMPLE card', cardBrand: '', eventType: 'Payment', status: 'Complete',
        location: 'EXAMPLE', channel: 'EXAMPLE',
        note: 'EXAMPLE sample sale — not a real payment',
        customerSquareId: '', customerName: cust,
        contactId: contact ? contact.id : '',
        items: [{ name: p.name, variation: '', qty: r.qty, category: p.cat || '', sku: p.sku || '', modifiers: '', gross, discounts: 0, net, tax, token: '', type: '' }],
        partial: false,
        example: true,
      };
    });
    b.importLog = b.importLog || [];
    b.importLog.push({ when: today + 'T08:00', source: 'EXAMPLE seed (private test)', added: b.sales.length, note: 'Sample sales labelled EXAMPLE' });
    if (typeof A.persist === 'function') A.persist(b);
    return true;
  }

  function seedSocial(b) {
    const sd = b.socialData || (b.socialData = { posts: [], daily: [], engagement: [], owners: {}, leads: [], log: [] });
    if ((sd.posts && sd.posts.length) || (sd.daily && sd.daily.length) || (sd.engagement && sd.engagement.length)) return false;
    const plat = [
      { p: 'instagram', text: '[EXAMPLE] Saturday specials are up — pop in or DM us to book.', views: 2400, reach: 1800, likes: 126, comments: 14, shares: 9 },
      { p: 'x', text: '[EXAMPLE] A quick look at what’s new this week. Questions welcome.', views: 3100, impressions: 3100, likes: 48, comments: 7, shares: 11 },
      { p: 'facebook', text: '[EXAMPLE] Thanks for a busy month — here’s what’s coming next.', views: 960, reach: 820, likes: 37, comments: 6, shares: 4 },
      { p: 'youtube', text: '[EXAMPLE] Walkthrough: getting started in five minutes.', views: 1520, likes: 61, comments: 9, shares: 3, watchHours: 18 },
    ];
    sd.posts = plat.map((x, i) => ({
      platform: x.p,
      id: 'ex_post_' + b.id + '_' + x.p,
      date: addDays(today, -(3 + i * 2)),
      time: '09:30',
      text: x.text,
      url: '',
      type: 'Post',
      views: x.views || null,
      reach: x.reach || null,
      impressions: x.impressions || null,
      likes: x.likes,
      comments: x.comments,
      shares: x.shares,
      saves: null,
      clicks: null,
      engagements: (x.likes || 0) + (x.comments || 0) + (x.shares || 0),
      follows: null,
      watchHours: x.watchHours || null,
      example: true,
      key: 'ex|' + b.id + '|' + x.p,
    }));
    const startFol = { instagram: 840, x: 620, facebook: 410, youtube: 290 };
    sd.daily = [];
    ['instagram', 'x', 'facebook', 'youtube'].forEach((p) => {
      let fol = startFol[p];
      for (let i = 13; i >= 0; i--) {
        const date = addDays(today, -i);
        const views = 40 + ((i * 17 + p.length * 11) % 80);
        const engagements = 3 + (i % 7);
        const net = (i % 4 === 0) ? 1 : (i % 5 === 0 ? -0 : 0);
        fol += net;
        sd.daily.push({
          platform: p, date,
          followers: fol, followersNet: net,
          views, reach: Math.round(views * 0.8), impressions: views,
          engagements, likes: Math.max(1, engagements - 1), comments: i % 3 === 0 ? 1 : 0, shares: 0,
          posts: i % 4 === 0 ? 1 : 0, clicks: null, watchHours: null, example: true,
        });
      }
    });
    sd.engagement = [
      { platform: 'instagram', kind: 'comment', dir: 'in', author: 'Sam P. (EXAMPLE)', text: 'Love this — how much is the weekly option? [EXAMPLE]', date: addDays(today, -1), time: '11:04', url: '', postRef: 'Saturday specials', email: '', phone: '', id: 'ex_eng_1_' + b.id, example: true },
      { platform: 'x', kind: 'dm', dir: 'in', author: 'Riley (EXAMPLE)', text: 'Hi, can I book a time next week? [EXAMPLE]', date: addDays(today, -2), time: '16:22', url: '', postRef: '', email: 'riley@example.com', phone: '', id: 'ex_eng_2_' + b.id, example: true },
      { platform: 'facebook', kind: 'comment', dir: 'in', author: 'Jordan Lee (EXAMPLE)', text: 'Do you have anything on Saturday morning? [EXAMPLE]', date: addDays(today, -3), time: '09:18', url: '', postRef: 'busy month', email: '', phone: '', id: 'ex_eng_3_' + b.id, example: true },
    ];
    sd.log = [{ when: today + 'T08:00', source: 'EXAMPLE seed (private test)', added: sd.posts.length, note: 'Sample social data labelled EXAMPLE' }];
    if (typeof A.persistSoc === 'function') A.persistSoc(b);
    return true;
  }

  let did = false;
  A.BUSINESSES.forEach((b) => {
    if (!isExampleBiz(b)) return; // Buynow stays empty, as in v0.7.0
    if (seedSales(b)) did = true;
    if (seedSocial(b)) did = true;
  });
  try { localStorage.setItem(FLAG, '1'); } catch (e) { /* ignore */ }
  if (did && typeof A.render === 'function') A.render();
})();
