/* Autoprod Hub — Bypau Growth (ube-cake upsell) · pure calculations, no DOM, no network.
   Everything is computed at runtime in the browser from the Bypau data already in this browser
   (pulled by "Sync now" from the Bypau Supabase project). Nothing here sends, posts or writes to Square.
   Product mapping follows saas/tools/bypau-ube-upsell.md (04/12/2026):
     wholes  = Ube Leche Flan Cake (5, 6 or 8 inch), Ube leche flan 8inch, Ube Leche Flan Chiffon Cake (5, 6 or 8 inch),
               Ube Leche Flan Cake (8 inch), Ube Macapuno Chiffon Cake ( 5 ,6 or 8 inch)
     related = slices ("SC - … (per slice)") and stall items (e.g. "Takam - …"), plus other cakes / flan items. */
(function (root) {
  'use strict';

  const TZ = 'Australia/Sydney';
  const LEAD_DAYS = 5;
  const LAPSED_DAYS = 60;
  const REMIND_AHEAD_DAYS = 21;
  const PICKUP_ADDRESS = '38 Cowper Street, Granville Place, Granville NSW 2142';
  const ORDER_LINK = 'https://bypau.square.site';
  const INSTAGRAM = '@acupofcakebypau';
  const CAKE = {
    leche: { key: 'leche', label: 'Ube Leche Flan cake', short: 'Ube Leche Flan' },
    maca: { key: 'maca', label: 'Ube Macapuno cake', short: 'Ube Macapuno' },
  };
  /* Aggregate baselines from the read-only sales analysis (04/12/2026). No customer data. */
  const BASELINE = {
    prepared: '04/12/2026',
    orders: 892, revenue: 96814.05, from: '08/10/2022', to: '26/11/2026',
    leche: { units: 247, revenue: 16195.47 },
    maca: { units: 70, revenue: 3908.04 },
    festive: { from: '2025-11-15', to: '2026-01-07', label: '15/11/2025–07/01/2026', lecheUnits: 14, macaUnits: 3, lecheRevenue: 1106.21, macaRevenue: 180.00 },
  };
  const COMPANIONS = [
    { key: 'delivery', label: 'Delivery', test: (n) => /^delivery\b/.test(n) || n === 'delivery' },
    { key: 'sansrival', label: 'Sansrival Yema-Polvoron', test: (n) => /sansrival/.test(n) && /yema|polvoron/.test(n) && !/slice/.test(n) },
    { key: 'brazo', label: 'Brazo de Mercedes', test: (n) => /brazo de merce/.test(n) },
    { key: 'yema', label: 'Yema Cake', test: (n) => /yema cake/.test(n) && !/sansrival|polvoron/.test(n) },
    { key: 'bravo', label: 'Mango Bravo', test: (n) => /mango bravo/.test(n) },
  ];
  const NOT_CAKE = ['cupcake', 'pancake', 'cleaning', 'contactor', 'pram', 'bassinet', 'linens', 'candle', 'delivery', 'flowers', 'fondant topper', 'edible image', 'topper (basic)'];
  const CAKE_HINTS = ['cake', 'chiffon', 'bravo', 'dulce de leche', 'sansrival', 'brazo', 'boucake', 'baptism', 'bapistm', 'personalised', 'personalized', 'number cake'];
  const STAGES = [['new', 'New'], ['baking', 'Baking'], ['ready', 'Ready'], ['collected', 'Collected']];

  /* ---------------- dates (Sydney calendar days as YYYY-MM-DD strings) ---------------- */
  const pad = (n) => String(n).padStart(2, '0');
  function sydneyToday(d) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d || new Date());
    const g = (t) => (parts.find((p) => p.type === t) || {}).value || '';
    return `${g('year')}-${g('month')}-${g('day')}`;
  }
  function toYmd(v) {
    if (!v) return '';
    const s = String(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) return s.slice(0, 10); // already Sydney wall time
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) { const [d, m, y] = s.split('/'); return `${y}-${m}-${d}`; }
    const t = new Date(s);
    if (isNaN(t)) { const m = /^(\d{4}-\d{2}-\d{2})/.exec(s); return m ? m[1] : ''; }
    return sydneyToday(t);
  }
  const utc = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const fromUtc = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const addDays = (ymd, n) => fromUtc(utc(ymd) + n * 864e5);
  const diffDays = (a, b) => Math.round((utc(a) - utc(b)) / 864e5); // a - b
  const dow = (ymd) => { const w = new Date(utc(ymd)).getUTCDay(); return w === 0 ? 7 : w; }; // 1 = Mon
  const mondayOf = (ymd) => addDays(ymd, 1 - dow(ymd));
  const dmy = (ymd) => { if (!ymd) return ''; const [y, m, d] = ymd.split('-'); return `${d}/${m}/${y}`; };
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dmyDow = (ymd) => DOW[dow(ymd) - 1] + ' ' + dmy(ymd);
  const money = (n) => 'A$' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const r2 = (n) => Math.round(n * 100) / 100;

  /* ---------------- product classification ---------------- */
  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  function classifyItem(name, variation) {
    const n = norm([name, variation].filter(Boolean).join(' '));
    if (!n) return 'other';
    const isSlice = /per slice/.test(n) || /\bslice\b/.test(n) || /^sc -/.test(n);
    const isStall = n.startsWith('takam') || n.includes('takam -');
    if (isStall) {
      if (/ube/.test(n) && /leche flan/.test(n)) return 'related_flan';
      if (/ube/.test(n) && /macapuno/.test(n)) return 'related_ube';
      if (/leche flan|\bflan\b/.test(n)) return 'related_flan';
      if (CAKE_HINTS.some((h) => n.includes(h))) return 'related_cake';
      return 'other';
    }
    const looksCake = /cake|chiffon|8inch/.test(n) || /\b[568]\s*-?\s*inch/.test(n);
    if (/ube/.test(n) && /leche flan/.test(n)) {
      if (isSlice) return 'slice_leche';
      return looksCake ? 'leche' : 'related_flan';
    }
    if (/ube/.test(n) && /macapuno/.test(n)) {
      if (isSlice) return 'slice_maca';
      return looksCake ? 'maca' : 'related_ube';
    }
    if (/ube/.test(n)) return 'related_ube';
    if (/leche flan|\bflan\b/.test(n)) return 'related_flan';
    if (NOT_CAKE.some((x) => n.includes(x)) && !/^delivery\b/.test(n)) return 'other';
    if (CAKE_HINTS.some((h) => n.includes(h))) return 'related_cake';
    return 'other';
  }
  function cleanItemName(n) {
    return String(n || '').replace(/^SC\s*-\s*/i, '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s*-\s*\$\d+(\.\d+)?\s*$/, '').replace(/\s+/g, ' ').trim() || 'our cakes';
  }
  const isWhole = (c) => c === 'leche' || c === 'maca';
  const isRelated = (c) => /^slice_|^related_/.test(c);
  function companionOf(name, variation) {
    const n = norm([name, variation].filter(Boolean).join(' '));
    const c = COMPANIONS.find((x) => x.test(n));
    return c ? c.key : '';
  }

  /* ---------------- normalise the Bypau business data ---------------- */
  function statusKind(s) {
    const v = norm(s);
    if (/cancel/.test(v)) return 'cancelled';
    if (/collected|complete/.test(v)) return 'completed';
    if (/draft/.test(v)) return 'draft';
    if (!v) return 'unknown';
    return 'open'; // pending, confirmed, in_production, ready, open
  }
  function itemRevenue(it) {
    const q = Number(it.qty) || 1;
    if (it.net != null && it.net !== '' && isFinite(it.net)) return Number(it.net);
    if (it.gross != null && it.gross !== '' && isFinite(it.gross)) return Number(it.gross);
    return null;
  }
  function normalise(b) {
    const customers = {};
    (b.customers || []).forEach((c) => {
      customers[c.id] = c;
      if (c.squareId) customers['sq:' + c.squareId] = c;
    });
    const orders = (b.sales || []).map((s) => {
      const created = toYmd(s.date || s.when);
      const pickup = toYmd(s.pickupAt);
      const items = (s.items || []).map((it) => {
        const cls = classifyItem(it.name, it.variation);
        return { name: it.name || 'Item', qty: Number(it.qty) || 1, revenue: itemRevenue(it), cls, companion: isWhole(cls) ? '' : companionOf(it.name, it.variation), modifiers: it.modifiers || '' };
      });
      let cust = null;
      if (s.contactId && customers[s.contactId]) cust = customers[s.contactId];
      else if (s.customerSquareId && customers['sq:' + s.customerSquareId]) cust = customers['sq:' + s.customerSquareId];
      const custKey = cust ? cust.id : (s.customerSquareId ? 'sq:' + s.customerSquareId : (s.contactId || ''));
      const custName = (cust && cust.name) || s.customerName || '';
      const notes = [s.note, s.notes].concat(items.map((i) => i.modifiers)).filter(Boolean).join(' · ');
      const leche = items.filter((i) => i.cls === 'leche').reduce((a, i) => a + i.qty, 0);
      const maca = items.filter((i) => i.cls === 'maca').reduce((a, i) => a + i.qty, 0);
      return {
        id: s.id, created, pickup, salesDay: pickup || created, status: s.status || '', kind: statusKind(s.status),
        total: s.total != null ? Number(s.total) : (s.gross != null ? Number(s.gross) : 0),
        items, custKey, custName, notes, synced: s.source === 'bypau-supabase' || !!s.bypauCloudId,
        ube: { leche, maca }, hasUbe: leche + maca > 0,
      };
    }).filter((o) => o.created || o.pickup);
    const syncedCount = orders.filter((o) => o.synced).length;
    return { orders, customers, syncedCount };
  }

  const isCompleted = (o) => o.kind === 'completed' || o.kind === 'unknown';
  const firstName = (n) => {
    const parts = String(n || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length > 1 && /^example$/i.test(parts[0])) parts.shift(); // EXAMPLE datasets: use the synthetic given name
    const t = parts[0] || '';
    if (!t || /@|\d/.test(t)) return 'there';
    return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() === t ? t : t.charAt(0).toUpperCase() + t.slice(1);
  };

  /* ---------------- festive windows ---------------- */
  function festiveWindow(today) {
    // Window runs 15 Nov to 7 Jan. Pick the one containing today, else the next one.
    const y = Number(today.slice(0, 4));
    const cands = [y - 1, y, y + 1].map((yy) => ({ from: `${yy}-11-15`, to: `${yy + 1}-01-07` }));
    const cur = cands.find((w) => today >= w.from && today <= w.to);
    if (cur) return Object.assign({ active: true }, cur);
    const next = cands.find((w) => w.from > today);
    return Object.assign({ active: false }, next);
  }
  function festiveRunRate() {
    const f = BASELINE.festive;
    const days = diffDays(f.to, f.from) + 1; // 54 days inclusive
    return {
      days,
      lecheUnits: f.lecheUnits * 7 / days, macaUnits: f.macaUnits * 7 / days,
      lecheRevenue: f.lecheRevenue * 7 / days, macaRevenue: f.macaRevenue * 7 / days,
    };
  }

  /* ---------------- 1. weekly snapshot ---------------- */
  function cakeTotals(orders, from, to, dayField) {
    const out = { leche: { units: 0, revenue: 0, orders: 0 }, maca: { units: 0, revenue: 0, orders: 0 }, orders: 0, revenue: 0 };
    orders.forEach((o) => {
      if (!isCompleted(o)) return;
      const d = o[dayField || 'salesDay'];
      if (!d || d < from || d > to) return;
      out.orders++; out.revenue += o.total || 0;
      ['leche', 'maca'].forEach((k) => {
        const its = o.items.filter((i) => i.cls === k);
        if (!its.length) return;
        out[k].orders++;
        its.forEach((i) => { out[k].units += i.qty; out[k].revenue += i.revenue || 0; });
      });
    });
    out.revenue = r2(out.revenue); out.leche.revenue = r2(out.leche.revenue); out.maca.revenue = r2(out.maca.revenue);
    return out;
  }
  function weeklySnapshot(orders, today, offsetWeeks) {
    const thisMon = mondayOf(today);
    const isMonday = dow(today) === 1;
    // Default: on a Monday the snapshot covers the week that just ended; otherwise the current week to date.
    const off = offsetWeeks || 0;
    let from, to, partial;
    if (isMonday && off === 0) { from = addDays(thisMon, -7); to = addDays(thisMon, -1); partial = false; }
    else { from = addDays(thisMon, off * 7); to = off === 0 ? today : addDays(from, 6); partial = off === 0; }
    const len = diffDays(to, from) + 1;
    const pFrom = addDays(from, -7), pTo = addDays(pFrom, len - 1);
    const lyFrom = addDays(from, -364), lyTo = addDays(lyFrom, len - 1);
    const cur = cakeTotals(orders, from, to);
    const prev = cakeTotals(orders, pFrom, pTo);
    const ly = cakeTotals(orders, lyFrom, lyTo);
    const fw = festiveWindow(today);
    const rr = festiveRunRate();
    const weeks = len / 7;
    const cakes = ['leche', 'maca'].map((k) => {
      const flags = [];
      if (cur[k].units < ly[k].units) flags.push({ kind: 'last_year', text: `Behind the same ${len === 7 ? 'week' : len + ' days'} last year (${ly[k].units} unit${ly[k].units === 1 ? '' : 's'})` });
      const bench = rr[k + 'Units'] * weeks;
      if (fw.active && cur[k].units < bench) flags.push({ kind: 'festive', text: `Behind the Dec 2025 festive run-rate (${bench.toFixed(1)} units per ${len === 7 ? 'week' : len + ' days'})` });
      return {
        key: k, label: CAKE[k].label,
        units: cur[k].units, revenue: cur[k].revenue,
        prevUnits: prev[k].units, prevRevenue: prev[k].revenue,
        lyUnits: ly[k].units, lyRevenue: ly[k].revenue,
        festiveWeeklyUnits: rr[k + 'Units'], festiveBenchUnits: bench,
        flags,
      };
    });
    return { from, to, len, partial, isMonday, prevFrom: pFrom, prevTo: pTo, lyFrom, lyTo, cakes, festive: fw, runRate: rr, allOrders: cur.orders };
  }

  /* ---------------- customers ---------------- */
  function customerIndex(orders) {
    const idx = {};
    orders.forEach((o) => {
      if (!o.custKey || o.kind === 'cancelled' || o.kind === 'draft') return;
      const c = idx[o.custKey] || (idx[o.custKey] = { key: o.custKey, name: '', orders: [], lecheOrders: 0, macaOrders: 0, related: {}, lastAny: '', lastUbe: '' });
      if (!c.name && o.custName) c.name = o.custName;
      c.orders.push(o);
      const d = o.salesDay;
      if (isCompleted(o)) {
        if (d > c.lastAny) c.lastAny = d;
        if (o.hasUbe && d > c.lastUbe) c.lastUbe = d;
        if (o.ube.leche) c.lecheOrders++;
        if (o.ube.maca) c.macaOrders++;
        o.items.forEach((i) => { if (isRelated(i.cls)) c.related[i.name] = (c.related[i.name] || 0) + i.qty; });
      }
    });
    return idx;
  }

  /* ---------------- pre-order cutoff ---------------- */
  function cutoff(today) {
    const y = Number(today.slice(0, 4));
    const xmas = `${y}-12-25`, xmasCut = addDays(xmas, -LEAD_DAYS);
    const nye = `${y}-12-31`, nyeCut = addDays(nye, -LEAD_DAYS);
    const options = [];
    if (today <= xmasCut) options.push({ for: 'Christmas Day', pickup: xmas, by: xmasCut });
    if (today <= nyeCut) options.push({ for: "New Year's Eve", pickup: nye, by: nyeCut });
    const earliest = addDays(today, LEAD_DAYS);
    let text;
    if (options.length) text = `order by ${dmy(options[0].by)} for ${options[0].for} pickup (${dmy(options[0].pickup)})`;
    else text = `earliest pickup is ${dmy(earliest)} (5+ days' notice)`;
    return { options, earliest, text };
  }

  /* ---------------- 2. win-back ---------------- */
  function cakePhrase(c) {
    if (c.lecheOrders && c.macaOrders) return { cake: 'both ube cakes (the Ube Leche Flan cake and the Ube Macapuno cake)', addon: '' };
    if (c.macaOrders) return { cake: 'Ube Macapuno cake', addon: 'Ube Leche Flan cake' };
    return { cake: 'Ube Leche Flan cake', addon: 'Ube Macapuno cake' };
  }
  function winbackDraftA(c, cut) {
    const p = cakePhrase(c);
    const addon = p.addon ? ` If you'd like to try something new, the ${p.addon} makes a lovely second cake for the table.` : '';
    return `Hi ${firstName(c.name)}, it's Bypau. Thank you for ordering our ${p.cake} before — we'd love to bake one for you again this Christmas.${addon} Pre-orders need at least 5 days' notice, so ${cut.text}. Pickup only at ${PICKUP_ADDRESS}. Order online: ${ORDER_LINK}`;
  }
  function winbackDraftB(c, cut) {
    const names = Object.keys(c.related);
    const slice = names.find((n) => /^slice_/.test(classifyItem(n)));
    if (slice) {
      return `Hi ${firstName(c.name)}, it's Bypau. You tried our Ube Leche Flan by the slice — the whole Ube Leche Flan cake (5, 6 or 8 inch) is the one people pre-order for celebrations, and the Ube Macapuno cake is a lovely lighter option. Pre-orders need at least 5 days' notice, so ${cut.text}. Pickup only at ${PICKUP_ADDRESS}. Order online: ${ORDER_LINK}`;
    }
    const liked = names[0] ? cleanItemName(names[0]) : 'our cakes';
    return `Hi ${firstName(c.name)}, it's Bypau. If you liked ${liked}, the Ube Leche Flan cake is the one people pre-order for celebrations, and the Ube Macapuno cake is a lighter alternative. Pre-orders need at least 5 days' notice, so ${cut.text}. Pickup only at ${PICKUP_ADDRESS}. Order online: ${ORDER_LINK}`;
  }
  function winback(orders, today) {
    const idx = customerIndex(orders);
    const cut = cutoff(today);
    const lapsedBefore = addDays(today, -LAPSED_DAYS); // last order on or before this = 60+ days
    const a = [], b = [];
    Object.values(idx).forEach((c) => {
      const boughtWhole = c.lecheOrders + c.macaOrders > 0;
      const relatedNames = Object.keys(c.related);
      if (boughtWhole) {
        if (c.lastAny && c.lastAny <= lapsedBefore) {
          a.push({ key: c.key, firstName: firstName(c.name), cakes: [c.lecheOrders ? 'Ube Leche Flan cake' : '', c.macaOrders ? 'Ube Macapuno cake' : ''].filter(Boolean), lastOrder: c.lastAny, daysSince: diffDays(today, c.lastAny), draft: winbackDraftA(c, cut), approval: "Needs Gerard's approval" });
        }
      } else if (relatedNames.length) {
        const slice = relatedNames.some((n) => /^slice_/.test(classifyItem(n)));
        b.push({ key: c.key, firstName: firstName(c.name), related: relatedNames, slice, lastOrder: c.lastAny, draft: winbackDraftB(c, cut), approval: "Needs Gerard's approval" });
      }
    });
    a.sort((x, y) => (x.lastOrder < y.lastOrder ? 1 : -1));
    b.sort((x, y) => (y.slice - x.slice) || (x.lastOrder < y.lastOrder ? 1 : -1));
    const guests = orders.filter((o) => !o.custKey && isCompleted(o) && o.hasUbe).length;
    return { a, b, cutoff: cut, lapsedBefore, guestUbeOrders: guests };
  }

  /* ---------------- 3. best-seller / stock planning ---------------- */
  function stockPlan(orders, today) {
    const fw = festiveWindow(today);
    const from28 = addDays(today, -27);
    const tally = {};
    const add = (name, key, q, rev, bucket) => {
      const t = tally[key] || (tally[key] = { key, name, cls: '', recent: 0, festiveLy: 0, revenueRecent: 0 });
      t[bucket] += q; if (bucket === 'recent') t.revenueRecent += rev || 0;
    };
    const festiveLy = { from: BASELINE.festive.from, to: BASELINE.festive.to };
    // scale: days elapsed of current festive window vs full window, for "festive so far" comparison
    orders.forEach((o) => {
      if (!isCompleted(o)) return;
      const d = o.salesDay;
      o.items.forEach((i) => {
        const comp = i.companion;
        const key = isWhole(i.cls) ? i.cls : (comp ? 'comp:' + comp : 'item:' + norm(i.name));
        const name = isWhole(i.cls) ? CAKE[i.cls].label : (comp ? COMPANIONS.find((c) => c.key === comp).label : i.name);
        if (d >= from28 && d <= today) add(name, key, i.qty, i.revenue, 'recent');
        if (d >= festiveLy.from && d <= festiveLy.to) add(name, key, i.qty, i.revenue, 'festiveLy');
        if (tally[key] && !tally[key].cls) tally[key].cls = i.cls;
      });
    });
    const rr = festiveRunRate();
    const horizonEnd = fw.to;
    const horizonDays = Math.max(0, diffDays(horizonEnd, today) + 1);
    const horizonWeeks = horizonDays / 7;
    const rows = Object.values(tally).map((t) => {
      const ube = t.key === 'leche' || t.key === 'maca';
      const comp = t.key.startsWith('comp:');
      const recentWeekly = t.recent / 4;
      const festiveWeekly = t.festiveLy / (rr.days / 7);
      let suggested = 0;
      if (horizonDays > 0) {
        suggested = Math.ceil(Math.max(recentWeekly, festiveWeekly) * horizonWeeks);
        if (ube || comp) suggested = Math.max(suggested, Math.ceil(festiveWeekly * horizonWeeks)); // bias: at least last festive pace
      }
      return Object.assign({}, t, { recentWeekly, festiveWeekly, suggested, ube, companion: comp, bias: ube ? 'Focus cake' : (comp ? 'Companion' : '') });
    });
    rows.sort((x, y) => (y.ube - x.ube) || (y.companion - x.companion) || (y.recent - x.recent) || (y.festiveLy - x.festiveLy));
    const top = rows.filter((r) => !r.ube && !r.companion).slice(0, 8);
    const focus = rows.filter((r) => r.ube || r.companion);
    // companions actually bought with the ube cakes (runtime affinity)
    const affinity = {};
    orders.forEach((o) => {
      if (!isCompleted(o) || !o.hasUbe) return;
      o.items.forEach((i) => { if (i.companion) affinity[i.companion] = (affinity[i.companion] || 0) + 1; });
    });
    return { rows: focus.concat(top), festive: fw, horizonDays, horizonEnd, affinity, window28From: from28 };
  }

  /* ---------------- 4. order pipeline ---------------- */
  function defaultStage(o) {
    const v = norm(o.status);
    if (/collected|complete/.test(v)) return 'collected';
    if (/ready/.test(v)) return 'ready';
    if (/production|baking/.test(v)) return 'baking';
    return 'new';
  }
  function pipeline(orders, today, localStages) {
    const fw = festiveWindow(today);
    const end = fw.to;
    const start = addDays(today, -1);
    const cards = [];
    orders.forEach((o) => {
      if (o.kind === 'cancelled' || o.kind === 'draft') return;
      const day = o.pickup || '';
      const open = o.kind === 'open';
      const inWindow = day && day >= start && day <= end;
      const recentCollected = o.kind === 'completed' && day && day >= addDays(today, -3) && day <= end;
      const openNoDate = open && !day && o.created >= addDays(today, -30);
      if (!(inWindow || recentCollected || openNoDate)) return;
      const stage = (localStages && localStages[o.id]) || defaultStage(o);
      cards.push({
        id: o.id, pickup: day, created: o.created, stage, localStage: !!(localStages && localStages[o.id]),
        ube: o.ube, hasUbe: o.hasUbe, firstName: o.custKey ? firstName(o.custName) : 'Guest',
        items: o.items.map((i) => `${i.qty} × ${i.name}`), status: o.status,
      });
    });
    cards.sort((x, y) => ((x.pickup || '9999') < (y.pickup || '9999') ? -1 : 1));
    // bake load per pickup day (only days that have ube pre-orders still to bake), today through the festive window end
    const days = [];
    for (let d = today; d <= end && days.length < 80; d = addDays(d, 1)) {
      const row = { day: d, leche: 0, maca: 0, orders: 0, leadOk: diffDays(d, today) >= LEAD_DAYS };
      cards.forEach((c) => { if (c.pickup === d && c.stage !== 'collected') { row.leche += c.ube.leche; row.maca += c.ube.maca; if (c.hasUbe) row.orders++; } });
      if (row.leche + row.maca > 0) days.push(row);
    }
    const weeks = [];
    for (let w = mondayOf(today); w <= end; w = addDays(w, 7)) {
      const wEnd = addDays(w, 6);
      const t = { from: w < today ? today : w, to: wEnd > end ? end : wEnd, leche: 0, maca: 0 };
      days.forEach((r) => { if (r.day >= w && r.day <= wEnd) { t.leche += r.leche; t.maca += r.maca; } });
      weeks.push(t);
    }
    const undated = cards.filter((c) => !c.pickup && c.hasUbe && c.stage !== 'collected').length;
    const totals = days.reduce((a, r) => ({ leche: a.leche + r.leche, maca: a.maca + r.maca }), { leche: 0, maca: 0 });
    return { cards, days, weeks, undated, totals, festive: fw, end };
  }

  /* ---------------- 5. birthday / repeat-date reminders ---------------- */
  const OCCASION = /\b(birthday|bday|b-day|anniversary|anniv|christening|baptism|debut|graduation|mother'?s day|father'?s day)\b/i;
  function nextOccurrence(monthDay, today) {
    const y = Number(today.slice(0, 4));
    for (const yy of [y, y + 1]) {
      let cand = `${yy}-${monthDay}`;
      if (monthDay === '02-29' && !isLeap(yy)) cand = `${yy}-02-28`;
      if (cand >= today) return cand;
    }
    return '';
  }
  const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  function mdDistance(md1, md2) {
    const a = diffDays('2001-' + md1, '2001-' + md2);
    return Math.min(Math.abs(a), 365 - Math.abs(a));
  }
  function reminders(orders, today, horizonDays) {
    const idx = customerIndex(orders);
    const horizon = horizonDays || 42;
    const out = [];
    Object.values(idx).forEach((c) => {
      const ubeOrders = c.orders.filter((o) => isCompleted(o) && o.hasUbe);
      if (!ubeOrders.length) return;
      const events = ubeOrders.map((o) => ({ day: o.salesDay, md: o.salesDay.slice(5), year: Number(o.salesDay.slice(0, 4)), cake: o.ube.leche && o.ube.maca ? 'both' : (o.ube.maca ? 'maca' : 'leche'), occasion: (OCCASION.exec(o.notes || '') || [])[1] || '' }));
      const seen = {};
      events.forEach((e) => {
        const recurring = events.some((f) => f.year !== e.year && mdDistance(f.md, e.md) <= 10);
        if (!recurring && !e.occasion) return;
        if (Object.keys(seen).some((md) => mdDistance(md, e.md) <= 10)) return; seen[e.md] = true;
        const next = nextOccurrence(e.md, today);
        if (!next) return;
        const inDays = diffDays(next, today);
        if (inDays > horizon) return;
        const years = Array.from(new Set(events.filter((f) => mdDistance(f.md, e.md) <= 10).map((f) => f.year))).sort();
        if (years.length && years[years.length - 1] >= Number(next.slice(0, 4))) return; // already ordered for this occurrence
        const cake = e.cake === 'both' ? 'leche' : e.cake;
        const other = cake === 'leche' ? 'maca' : 'leche';
        const occ = e.occasion ? e.occasion.toLowerCase().replace('bday', 'birthday').replace('b-day', 'birthday') : 'celebration';
        const orderBy = addDays(next, -LEAD_DAYS);
        const draft = `Hi ${firstName(c.name)}, it's Bypau. Your ${occ} is coming up around ${dmy(next)}. Last time you celebrated with our ${CAKE[cake].label}${e.cake === 'both' ? ' and Ube Macapuno cake' : ''} — we'd love to bake it for you again. Why not add the ${CAKE[other].label} as a second cake for the table? Pre-orders need at least 5 days' notice, so please order by ${dmy(orderBy)}. Pickup only at ${PICKUP_ADDRESS}. Order online: ${ORDER_LINK}`;
        out.push({ key: c.key, firstName: firstName(c.name), next, inDays, due: inDays <= REMIND_AHEAD_DAYS, occasion: occ, reason: recurring ? `Same customer ordered an ube cake around this date in ${years.join(' and ')}` : `Order note mentions a ${occ}`, cake, other, years, orderBy, draft, approval: "Needs Gerard's approval" });
      });
    });
    out.sort((x, y) => x.inDays - y.inDays);
    return out;
  }

  /* ---------------- 6. review requests ---------------- */
  function reviewRequests(orders, today) {
    const out = [];
    const from = addDays(today, -7);
    orders.forEach((o) => {
      if (!isCompleted(o) || !o.hasUbe) return;
      const picked = o.pickup || o.created;
      if (!picked || picked > today) return;
      const ask = addDays(picked, 1);
      if (ask < from || ask > today) return;
      const cake = o.ube.leche && o.ube.maca ? 'Ube Leche Flan cake and Ube Macapuno cake' : (o.ube.maca ? 'Ube Macapuno cake' : 'Ube Leche Flan cake');
      const fn = o.custKey ? firstName(o.custName) : 'there';
      const draft = `Hi ${fn}, thank you for choosing Bypau for your ${cake}! We hope everyone loved it. If you snapped a photo, we'd be thrilled if you shared it in a Google review or tagged us on Instagram (${INSTAGRAM}). It helps our small kitchen a lot.`;
      out.push({ id: o.id, picked, ask, dueToday: ask === today, firstName: fn, guest: !o.custKey, cake, usedPickupDate: !!o.pickup, draft, approval: "Needs Gerard's approval" });
    });
    out.sort((x, y) => (x.picked < y.picked ? 1 : -1));
    return out;
  }

  /* ---------------- 7. post ideas ---------------- */
  function postIdeas(orders, today) {
    const snap = weeklySnapshot(orders, today, 0);
    const [l, m] = snap.cakes;
    const lead = m.units > l.units ? 'maca' : 'leche';
    const other = lead === 'leche' ? 'maca' : 'leche';
    const plan = stockPlan(orders, today);
    const comps = Object.keys(plan.affinity).sort((a, b) => plan.affinity[b] - plan.affinity[a]).map((k) => COMPANIONS.find((c) => c.key === k).label);
    const compList = (comps.length ? comps : COMPANIONS.map((c) => c.label)).filter((n) => n !== 'Delivery').slice(0, 3);
    const fw = festiveWindow(today);
    const cut = cutoff(today);
    const soldLine = `Last week (${dmy(snap.from)}–${dmy(snap.to)}): ${l.units} Ube Leche Flan, ${m.units} Ube Macapuno.`;
    const ideas = [];
    if (fw.active || fw.from <= addDays(today, 21)) {
      ideas.push({ title: 'Christmas / New Year pre-order post', why: fw.active ? 'We are in the festive pre-order window (15 Nov – 7 Jan).' : 'The festive pre-order window opens ' + dmy(fw.from) + '.', caption: `Christmas pre-orders are open at Bypau 🎄💜 Lead with the ${CAKE[lead].label} as the celebration cake and offer the ${CAKE[other].label} as the lighter second cake — or take both as an ube pair. Pre-orders need at least 5 days' notice: ${cut.text}. Pickup only at ${PICKUP_ADDRESS}. Order online: ${ORDER_LINK}` });
    }
    ideas.push({ title: `Spotlight: ${CAKE[lead].label}`, why: `${CAKE[lead].short} ${m.units === l.units ? 'matched or led' : 'led'} ube-cake sales in the snapshot week.`, caption: `The ${CAKE[lead].label} — soft ube chiffon with ${lead === 'leche' ? 'a silky leche flan layer' : 'macapuno coconut strings'}. Made to order in 5, 6 or 8 inch, with 5+ days' notice. Pickup only in Granville. ${ORDER_LINK}` });
    ideas.push({ title: 'Side-by-side: flan vs macapuno', why: '12% of Macapuno orders in the analysis also had the Leche Flan cake — help people choose or take both.', caption: `Two ube favourites, one decision 💜 Ube Leche Flan cake or Ube Macapuno chiffon cake? Tell us your pick in the comments — or pre-order the pair. ${ORDER_LINK}` });
    ideas.push({ title: "People also add: companions", why: 'Companions bought with the ube cakes: ' + compList.join(', ') + '.', caption: `Make it a spread: add ${compList.join(', ')} to your ${CAKE[lead].label} pre-order. Orders need 5+ days' notice. ${ORDER_LINK}` });
    ideas.push({ title: 'Slice-to-whole step-up', why: 'Slice buyers are the warmest step-up to a whole cake.', caption: `Loved the Ube Leche Flan by the slice? Take the whole cake home for the weekend — 5, 6 or 8 inch, pre-order 5+ days ahead. ${ORDER_LINK}` });
    return { ideas: ideas.map((i) => Object.assign({ approval: "Needs Gerard's approval" }, i)), soldLine, lead, snapshot: snap };
  }

  /* ---------------- top-level ---------------- */
  function analyse(b, opts) {
    opts = opts || {};
    const today = opts.today || sydneyToday();
    const n = normalise(b || {});
    return {
      today,
      ordersTotal: n.orders.length,
      syncedCount: n.syncedCount,
      snapshot: weeklySnapshot(n.orders, today, opts.weekOffset || 0),
      winback: winback(n.orders, today),
      stock: stockPlan(n.orders, today),
      pipeline: pipeline(n.orders, today, opts.stages || {}),
      reminders: reminders(n.orders, today, opts.reminderHorizon),
      reviews: reviewRequests(n.orders, today),
      posts: postIdeas(n.orders, today),
      cutoff: cutoff(today),
    };
  }

  root.HubGrowth = {
    analyse, normalise, classifyItem, companionOf, weeklySnapshot, winback, stockPlan, pipeline, reminders, reviewRequests, postIdeas,
    cutoff, festiveWindow, festiveRunRate, sydneyToday, toYmd, addDays, diffDays, mondayOf, dow, dmy, dmyDow, money, firstName, statusKind,
    BASELINE, CAKE, COMPANIONS, STAGES, PICKUP_ADDRESS, ORDER_LINK, INSTAGRAM, LEAD_DAYS,
  };
})(typeof window !== 'undefined' ? window : globalThis);
