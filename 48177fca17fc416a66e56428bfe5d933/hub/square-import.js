/* Autoprod Hub — Square CSV import engine (no network, no credentials).
   Reads the standard Square Dashboard CSV exports, auto-detects which export it is,
   maps columns tolerantly (AU locale: dd/mm/yyyy, A$ amounts) and merges the rows into a
   business's customers / products / sales without creating duplicates.
   Pure functions on plain objects, so it runs in the browser and in Node tests. */
(function (root) {
  'use strict';

  const KIND_LABEL = {
    customers: 'Customers export',
    items: 'Item library export',
    transactions: 'Transactions export',
    itemsales: 'Item sales detail export',
  };
  /* Import order matters: contacts first so sales can link to them. */
  const KIND_ORDER = ['customers', 'items', 'transactions', 'itemsales'];

  /* ---------- CSV ---------- */
  function decodeBuffer(buf) {
    const u8 = new Uint8Array(buf);
    let enc = 'utf-8';
    if (u8[0] === 0xff && u8[1] === 0xfe) enc = 'utf-16le';
    else if (u8[0] === 0xfe && u8[1] === 0xff) enc = 'utf-16be';
    return new TextDecoder(enc).decode(u8);
  }

  function detectDelimiter(text) {
    const first = text.split(/\r?\n/, 1)[0] || '';
    let best = ',', bestN = -1;
    [',', ';', '\t'].forEach((d) => {
      let n = 0, q = false;
      for (const ch of first) { if (ch === '"') q = !q; else if (ch === d && !q) n++; }
      if (n > bestN) { best = d; bestN = n; }
    });
    return best;
  }

  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const d = detectDelimiter(text);
    const rows = [];
    let row = [], field = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
        } else field += ch;
      } else if (ch === '"') q = true;
      else if (ch === d) { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        rows.push(row); row = [];
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  }

  const norm = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  /* ---------- value parsing (AU-friendly) ---------- */
  function parseMoney(v) {
    if (v == null) return null;
    let s = String(v).trim();
    if (!s || /^(variable|n\/a|-|—)$/i.test(s)) return null;
    let neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-\s*(a?\$)/i.test(s) || /-$/.test(s);
    s = s.replace(/[A-Za-z$€£\s()]/g, '').replace(/^-|-$/g, '');
    if (!s) return null;
    const lastC = s.lastIndexOf(','), lastD = s.lastIndexOf('.');
    if (lastC > -1 && lastD > -1) {
      s = lastC > lastD ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (lastC > -1) {
      s = /,\d{1,2}$/.test(s) && (s.match(/,/g) || []).length === 1 ? s.replace(',', '.') : s.replace(/,/g, '');
    }
    const n = parseFloat(s);
    if (isNaN(n)) return null;
    return Math.round((neg ? -n : n) * 100) / 100;
  }

  function parseNumber(v) {
    if (v == null) return null;
    const s = String(v).trim().replace(/,/g, '');
    if (!s || /^(no|n\/a|-)$/i.test(s)) return null;
    const n = parseFloat(s);
    return isNaN(n) ? null : n;
  }

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const pad = (n) => String(n).padStart(2, '0');

  function splitDateTime(v) {
    const s = String(v == null ? '' : v).trim();
    const m = s.match(/^(.*?)[\sT]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?)\s*(?:Z|[+-]\d{2}:?\d{2})?$/i);
    return m && /\d/.test(m[1]) ? { date: m[1].trim(), time: m[2] } : { date: s, time: '' };
  }

  function parseTime(v) {
    const m = String(v || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?\.?m?\.?$/i);
    if (!m) return '';
    let h = +m[1];
    if (m[4]) { const pm = m[4].toLowerCase() === 'p'; if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
    if (h > 23 || +m[2] > 59) return '';
    return pad(h) + ':' + m[2] + ':' + pad(m[3] || 0);
  }

  /* Guess whether slashed dates in a file are dd/mm or mm/dd. Australian default = dd/mm. */
  function detectDateOrder(values) {
    let dmy = false, mdy = false;
    values.forEach((v) => {
      const m = splitDateTime(v).date.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-]\d{2,4}$/);
      if (!m) return;
      if (+m[1] > 12) dmy = true;
      if (+m[2] > 12) mdy = true;
    });
    if (dmy && !mdy) return { order: 'dmy', ambiguous: false };
    if (mdy && !dmy) return { order: 'mdy', ambiguous: false };
    return { order: 'dmy', ambiguous: !dmy && !mdy };
  }

  /* -> 'YYYY-MM-DD' or '' */
  function parseDate(v, order) {
    const s = splitDateTime(v).date;
    if (!s) return '';
    let m = s.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/);
    if (m) return valid(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
    if (m) {
      let a = +m[1], b = +m[2], y = +m[3];
      if (y < 100) y += 2000;
      return (order === 'mdy') ? valid(y, a, b) : valid(y, b, a);
    }
    m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([A-Za-z]{3,})\.?,?[\s\-]+(\d{2,4})$/);
    if (m) { const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()); if (mi > -1) return valid(+m[3] < 100 ? +m[3] + 2000 : +m[3], mi + 1, +m[1]); }
    m = s.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/);
    if (m) { const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); if (mi > -1) return valid(+m[3], mi + 1, +m[2]); }
    return '';
  }
  function valid(y, mo, d) {
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return '';
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCMonth() !== mo - 1) return '';
    return y + '-' + pad(mo) + '-' + pad(d);
  }

  function formatDateAU(iso) {
    /* v0.6.1: always dd/mm/yyyy, never the browser locale or a month name. */
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    return m[3] + '/' + m[2] + '/' + m[1];
  }

  const yes = (v) => /^(y|yes|true|1)$/i.test(String(v || '').trim());
  const phoneKey = (p) => {
    const d = String(p || '').replace(/\D/g, '');
    return d.length >= 8 ? d.slice(-9) : '';
  };
  const cleanEmail = (e) => {
    const s = String(e || '').trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '';
  };

  /* ---------- field definitions (normalised header aliases) ---------- */
  const FIELDS = {
    customers: [
      ['squareId', 'Square customer ID', ['squarecustomerid', 'customerid'], 'key'],
      ['firstName', 'First name', ['firstname', 'givenname']],
      ['lastName', 'Last name', ['surname', 'lastname', 'familyname']],
      ['email', 'Email', ['emailaddress', 'email']],
      ['phone', 'Phone', ['phonenumber', 'phone', 'mobile', 'mobilenumber']],
      ['company', 'Company', ['companyname', 'company']],
      ['nickname', 'Nickname', ['nickname']],
      ['address1', 'Street address', ['streetaddress1', 'address1', 'streetaddress']],
      ['address2', 'Street address 2', ['streetaddress2', 'address2']],
      ['city', 'Suburb / city', ['city', 'suburb']],
      ['state', 'State', ['state', 'region']],
      ['postcode', 'Postcode', ['postalcode', 'postcode', 'zip']],
      ['memo', 'Memo / notes', ['memo', 'notes', 'note']],
      ['referenceId', 'Reference ID', ['referenceid']],
      ['createdAt', 'Created', ['creationdate', 'createdat', 'datecreated']],
      ['firstVisit', 'First visit', ['firstvisit']],
      ['lastVisit', 'Last visit', ['lastvisit']],
      ['visits', 'Visits', ['transactioncount', 'visits', 'visitcount']],
      ['totalSpend', 'Total spend', ['totalspend', 'totalspent', 'lifetimespend']],
      ['emailSub', 'Email subscription', ['emailsubscriptionstatus']],
    ],
    items: [
      ['token', 'Square token', ['token', 'variationtoken'], 'key'],
      ['itemName', 'Item name', ['itemname', 'name'], 'req'],
      ['variation', 'Variation', ['variationname']],
      ['sku', 'SKU', ['sku']],
      ['description', 'Description', ['description']],
      ['category', 'Category', ['category', 'reportingcategory']],
      ['price', 'Price', ['price']],
      ['cost', 'Default unit cost', ['defaultunitcost', 'unitcost']],
      ['gtin', 'GTIN / barcode', ['gtin', 'upc']],
      ['archived', 'Archived', ['archived']],
      ['qty', 'Current quantity', ['currentquantity*']],
    ],
    transactions: [
      ['txnId', 'Transaction ID', ['transactionid'], 'req'],
      ['paymentId', 'Payment ID', ['paymentid']],
      ['date', 'Date', ['date'], 'req'],
      ['time', 'Time', ['time']],
      ['tz', 'Time zone', ['timezone']],
      ['gross', 'Gross sales', ['grosssales']],
      ['discounts', 'Discounts', ['discounts']],
      ['serviceCharges', 'Service charges', ['servicecharges']],
      ['net', 'Net sales', ['netsales']],
      ['tax', 'Tax', ['tax']],
      ['tip', 'Tip', ['tip']],
      ['refunds', 'Refunds', ['partialrefunds', 'refunds']],
      ['total', 'Total collected', ['totalcollected']],
      ['fees', 'Fees', ['fees']],
      ['netTotal', 'Net total', ['nettotal']],
      ['source', 'Source', ['source']],
      ['cardBrand', 'Card brand', ['cardbrand']],
      ['eventType', 'Event type', ['eventtype']],
      ['status', 'Transaction status', ['transactionstatus']],
      ['location', 'Location', ['location']],
      ['channel', 'Channel', ['channel']],
      ['customerId', 'Customer ID', ['customerid']],
      ['customerName', 'Customer name', ['customername']],
      ['note', 'Details / description', ['description', 'details']],
    ],
    itemsales: [
      ['txnId', 'Transaction ID', ['transactionid'], 'req'],
      ['paymentId', 'Payment ID', ['paymentid']],
      ['date', 'Date', ['date'], 'req'],
      ['time', 'Time', ['time']],
      ['tz', 'Time zone', ['timezone']],
      ['item', 'Item', ['item', 'itemname'], 'req'],
      ['pricePoint', 'Price point name', ['pricepointname', 'pricepoint', 'variationname']],
      ['qty', 'Qty', ['qty', 'quantity']],
      ['category', 'Category', ['category']],
      ['sku', 'SKU', ['sku']],
      ['modifiers', 'Modifiers', ['modifiersapplied']],
      ['gross', 'Gross sales', ['grosssales']],
      ['discounts', 'Discounts', ['discounts']],
      ['net', 'Net sales', ['netsales']],
      ['tax', 'Tax', ['tax']],
      ['eventType', 'Event type', ['eventtype']],
      ['itemType', 'Itemization type', ['itemizationtype']],
      ['token', 'Square token', ['token']],
      ['location', 'Location', ['location']],
      ['customerId', 'Customer ID', ['customerid']],
      ['customerName', 'Customer name', ['customername']],
    ],
  };

  function buildColumnMap(kind, headers) {
    const hn = headers.map(norm);
    const used = new Set();
    return FIELDS[kind].map(([field, label, aliases, flag]) => {
      let idxs = [];
      for (const a of aliases) {
        if (a.endsWith('*')) {
          const p = a.slice(0, -1);
          hn.forEach((h, i) => { if (h.startsWith(p) && !used.has(i)) idxs.push(i); });
        } else {
          const i = hn.findIndex((h, k) => h === a && !used.has(k));
          if (i > -1) idxs.push(i);
        }
        if (idxs.length) break;
      }
      idxs.forEach((i) => used.add(i));
      return { field, label, idxs, columns: idxs.map((i) => headers[i]), req: flag === 'req', found: idxs.length > 0 };
    });
  }

  function detectKind(headers) {
    const h = new Set(headers.map(norm));
    const has = (...k) => k.some((x) => h.has(x));
    if (has('transactionid')) {
      return has('qty', 'quantity', 'pricepointname', 'item', 'itemname', 'itemizationtype') ? 'itemsales' : 'transactions';
    }
    if (has('itemname') && has('token', 'sku', 'variationname', 'price')) return 'items';
    if (has('squarecustomerid', 'emailaddress', 'email', 'phonenumber') && has('firstname', 'surname', 'lastname', 'companyname', 'givenname')) return 'customers';
    return null;
  }

  /* ---------- analyse a file: parse -> detect -> map -> typed records ---------- */
  function readTable(text) {
    const rows = parseCSV(text);
    if (!rows.length) return { headers: [], rows: [] };
    return { headers: rows[0].map((h) => String(h).trim()), rows: rows.slice(1) };
  }

  function analyse(table, filename, forceKind) {
    const headers = table.headers;
    const kind = forceKind || detectKind(headers);
    const out = { filename, kind, kindLabel: kind ? KIND_LABEL[kind] : 'Unrecognised', detected: !forceKind, headers, rowCount: table.rows.length, records: [], skipped: [], warnings: [], mapping: [], preview: [] };
    if (!kind) {
      out.warnings.push('Could not tell which Square export this is. Check it is a CSV from Square Dashboard, or pick the type manually.');
      return out;
    }
    const map = buildColumnMap(kind, headers);
    out.mapping = map;
    const col = {};
    map.forEach((m) => { col[m.field] = m; });
    map.filter((m) => m.req && !m.found).forEach((m) => out.warnings.push('Missing expected column: ' + m.label + '.'));

    const get = (r, f) => { const m = col[f]; return m && m.idxs.length ? String(r[m.idxs[0]] == null ? '' : r[m.idxs[0]]).trim() : ''; };
    // date order per file
    const dateFields = ['date', 'createdAt', 'firstVisit', 'lastVisit'].filter((f) => col[f] && col[f].found);
    const dvals = [];
    table.rows.forEach((r) => dateFields.forEach((f) => dvals.push(get(r, f))));
    const dord = detectDateOrder(dvals);
    out.dateOrder = dord.order;
    if (dateFields.length) {
      out.dateNote = dord.order === 'mdy'
        ? 'Dates look like mm/dd/yyyy in this file, so they were read that way.'
        : (dord.ambiguous ? 'Dates read as dd/mm/yyyy (Australian format) — nothing in this file proves it either way.' : 'Dates read as dd/mm/yyyy.');
    }
    const money = (r, f) => parseMoney(get(r, f));
    const when = (r) => {
      const dRaw = get(r, 'date');
      const sp = splitDateTime(dRaw);
      const date = parseDate(dRaw, dord.order);
      const time = parseTime(get(r, 'time')) || parseTime(sp.time) || '';
      return { date, time };
    };

    table.rows.forEach((r, i) => {
      const line = i + 2;
      let rec = null;
      if (kind === 'customers') {
        const first = get(r, 'firstName'), last = get(r, 'lastName'), company = get(r, 'company');
        const email = cleanEmail(get(r, 'email')), phone = get(r, 'phone');
        const nick = get(r, 'nickname');
        const name = [first, last].filter(Boolean).join(' ') || nick || company || email;
        const squareId = get(r, 'squareId');
        if (!name && !phone && !squareId) { out.skipped.push({ line, why: 'No name, email or phone' }); return; }
        if (get(r, 'email') && !email) out.warnings.push('Row ' + line + ': email "' + get(r, 'email') + '" looks invalid — ignored.');
        rec = {
          squareId, name: name || phone, firstName: first, lastName: last, email, phone, company, nickname: nick,
          address: [get(r, 'address1'), get(r, 'address2'), get(r, 'city'), get(r, 'state'), get(r, 'postcode')].filter(Boolean).join(', '),
          memo: get(r, 'memo'), referenceId: get(r, 'referenceId'),
          createdAt: parseDate(get(r, 'createdAt'), dord.order), firstVisit: parseDate(get(r, 'firstVisit'), dord.order), lastVisit: parseDate(get(r, 'lastVisit'), dord.order),
          visits: parseNumber(get(r, 'visits')), totalSpend: money(r, 'totalSpend'),
          emailSub: get(r, 'emailSub'),
        };
      } else if (kind === 'items') {
        const itemName = get(r, 'itemName');
        if (!itemName) { out.skipped.push({ line, why: 'No item name' }); return; }
        if (yes(get(r, 'archived'))) { out.skipped.push({ line, why: 'Archived item' }); return; }
        const variation = get(r, 'variation');
        const priceRaw = get(r, 'price');
        const price = parseMoney(priceRaw);
        let qty = null;
        const qcol = col.qty;
        if (qcol && qcol.idxs.length) {
          const vals = qcol.idxs.map((ix) => parseNumber(r[ix]));
          if (vals.some((v) => v != null)) qty = vals.reduce((a, v) => a + (v || 0), 0);
        }
        rec = {
          token: get(r, 'token'), itemName, variation: /^regular$/i.test(variation) ? '' : variation,
          name: itemName + (variation && !/^regular$/i.test(variation) ? ' — ' + variation : ''),
          sku: get(r, 'sku'), description: get(r, 'description'), category: get(r, 'category'),
          price: price == null ? 0 : price, priceVariable: price == null && /variable/i.test(priceRaw), cost: money(r, 'cost'),
          gtin: get(r, 'gtin'), qty,
        };
      } else if (kind === 'transactions') {
        const txnId = get(r, 'txnId'), paymentId = get(r, 'paymentId');
        const key = txnId || paymentId;
        if (!key) { out.skipped.push({ line, why: 'No Transaction ID' }); return; }
        const w = when(r);
        if (!w.date) { out.skipped.push({ line, why: 'Unreadable date "' + get(r, 'date') + '"' }); return; }
        const n = (f) => money(r, f);
        const gross = n('gross'), net = n('net');
        rec = {
          key, txnId: txnId || paymentId, paymentId, date: w.date, time: w.time, tz: get(r, 'tz'),
          gross, discounts: n('discounts'), serviceCharges: n('serviceCharges'), net, tax: n('tax'), tip: n('tip'),
          refunds: n('refunds'), total: n('total'), fees: n('fees'), netTotal: n('netTotal'),
          channelSource: get(r, 'source'), cardBrand: get(r, 'cardBrand'), eventType: get(r, 'eventType'),
          status: get(r, 'status'), location: get(r, 'location'), channel: get(r, 'channel'),
          customerId: get(r, 'customerId'), customerName: get(r, 'customerName'), note: get(r, 'note'),
        };
        if (gross == null && net == null && rec.total == null) { out.skipped.push({ line, why: 'No sale amounts' }); return; }
      } else if (kind === 'itemsales') {
        const txnId = get(r, 'txnId') || get(r, 'paymentId');
        if (!txnId) { out.skipped.push({ line, why: 'No Transaction ID' }); return; }
        const item = get(r, 'item');
        if (!item) { out.skipped.push({ line, why: 'No item name' }); return; }
        const w = when(r);
        const qty = parseNumber(get(r, 'qty'));
        rec = {
          key: txnId, txnId, paymentId: get(r, 'paymentId'), date: w.date, time: w.time, tz: get(r, 'tz'),
          item, pricePoint: get(r, 'pricePoint'), qty: qty == null ? 1 : qty, category: get(r, 'category'), sku: get(r, 'sku'),
          modifiers: get(r, 'modifiers'), gross: money(r, 'gross'), discounts: money(r, 'discounts'), net: money(r, 'net'), tax: money(r, 'tax'),
          eventType: get(r, 'eventType'), itemType: get(r, 'itemType'), token: get(r, 'token'), location: get(r, 'location'),
          customerId: get(r, 'customerId'), customerName: get(r, 'customerName'),
        };
      }
      out.records.push(rec);
    });
    out.preview = out.records.slice(0, 5);
    return out;
  }

  /* ---------- merge into a business's data ---------- */
  const SQUARE_TAG = 'Square';
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const lc = (s) => String(s || '').trim().toLowerCase();
  let idSeq = 0;
  const newId = (p) => p + Date.now().toString(36) + (idSeq++).toString(36) + Math.random().toString(36).slice(2, 6);
  const blank = (v) => v == null || v === '';

  function importCustomers(data, records, res) {
    const r = res.customers = res.customers || { added: 0, updated: 0, matchedExisting: 0, unchanged: 0 };
    const idx = { sq: new Map(), email: new Map(), phone: new Map() };
    const index = (c) => {
      if (c.squareId) idx.sq.set(c.squareId, c);
      (c.squareIds || []).forEach((q) => idx.sq.set(q, c)); // ids of contacts merged into this one (v0.5.0)
      if (c.email) idx.email.set(lc(c.email), c);
      const pk = phoneKey(c.phone); if (pk) idx.phone.set(pk, c);
    };
    data.customers.forEach(index);
    const compatible = (c, rec) => !(c && c.squareId && rec.squareId && c.squareId !== rec.squareId && !(c.squareIds || []).includes(rec.squareId));
    records.forEach((rec) => {
      let c = rec.squareId ? idx.sq.get(rec.squareId) : null;
      if (!c && rec.email) { const x = idx.email.get(lc(rec.email)); if (compatible(x, rec)) c = x; }
      if (!c && phoneKey(rec.phone)) { const x = idx.phone.get(phoneKey(rec.phone)); if (compatible(x, rec)) c = x; }
      const last = formatDateAU(rec.lastVisit || rec.firstVisit || rec.createdAt);
      if (!c) {
        c = {
          id: rec.squareId ? 'ct_sq_' + rec.squareId : newId('ct_'),
          name: rec.name, email: rec.email, phone: rec.phone, company: rec.company, address: rec.address,
          notes: rec.memo, last, tags: [SQUARE_TAG], source: 'square',
          squareId: rec.squareId, squareRef: rec.referenceId, createdAt: rec.createdAt,
          firstVisit: rec.firstVisit, lastVisit: rec.lastVisit, visits: rec.visits, totalSpend: rec.totalSpend,
          emailSub: rec.emailSub,
        };
        data.customers.push(c); index(c); r.added++;
        return;
      }
      const before = JSON.stringify(c);
      const wasSquare = c.source === 'square' || (c.tags || []).includes(SQUARE_TAG);
      if (blank(c.name)) c.name = rec.name;
      if (blank(c.email)) c.email = rec.email;
      if (blank(c.phone)) c.phone = rec.phone;
      if (blank(c.company)) c.company = rec.company;
      if (blank(c.address)) c.address = rec.address;
      if (blank(c.notes)) c.notes = rec.memo;
      if (!c.squareId && rec.squareId) c.squareId = rec.squareId;
      if (c.source === 'square') {
        // Square-owned record: refresh contact fields that Square holds
        if (rec.name) c.name = rec.name;
        if (rec.email) c.email = rec.email;
        if (rec.phone) c.phone = rec.phone;
        if (rec.company) c.company = rec.company;
        if (rec.address) c.address = rec.address;
        if (rec.memo) c.notes = rec.memo;
      }
      c.squareRef = rec.referenceId || c.squareRef || '';
      c.createdAt = rec.createdAt || c.createdAt || '';
      c.firstVisit = rec.firstVisit || c.firstVisit || '';
      c.lastVisit = rec.lastVisit || c.lastVisit || '';
      if (rec.visits != null) c.visits = rec.visits;
      if (rec.totalSpend != null) c.totalSpend = rec.totalSpend;
      c.emailSub = rec.emailSub || c.emailSub || '';
      if (last && (c.source === 'square' || blank(c.last))) c.last = last;
      c.tags = (c.tags || []);
      if (!c.tags.includes(SQUARE_TAG)) c.tags.push(SQUARE_TAG);
      index(c);
      if (JSON.stringify(c) === before) r.unchanged++;
      else if (wasSquare) r.updated++;
      else { r.matchedExisting++; }
    });
  }

  function importProducts(data, records, res) {
    const r = res.products = res.products || { added: 0, updated: 0, matchedExisting: 0, unchanged: 0 };
    const byTok = new Map(), bySku = new Map(), byName = new Map();
    const index = (p) => {
      if (p.squareToken) byTok.set(p.squareToken, p);
      if (p.sku && lc(p.sku) !== 'new') bySku.set(lc(p.sku), p);
      byName.set(lc(p.name), p);
    };
    data.products.forEach(index);
    records.forEach((rec) => {
      let p = (rec.token && byTok.get(rec.token)) || (rec.sku && bySku.get(lc(rec.sku))) || null;
      if (p && p.squareToken && rec.token && p.squareToken !== rec.token) p = null;
      if (!p && !rec.token && !rec.sku) p = byName.get(lc(rec.name)) || null;
      const fields = {
        name: rec.name, price: rec.price, cat: rec.category || 'General', sku: rec.sku || '',
        squareToken: rec.token || '', description: rec.description, qty: rec.qty, cost: rec.cost, gtin: rec.gtin,
        priceVariable: rec.priceVariable || false,
      };
      if (!p) {
        p = Object.assign({ id: rec.token ? 'pr_sq_' + rec.token : newId('pr_'), source: 'square' }, fields);
        data.products.push(p); index(p); r.added++;
        return;
      }
      const before = JSON.stringify(p), wasSquare = p.source === 'square';
      Object.keys(fields).forEach((k) => { if (fields[k] !== '' && fields[k] != null) p[k] = fields[k]; else if (k === 'qty') p[k] = fields[k]; });
      if (!p.squareToken) p.squareToken = rec.token || '';
      p.priceVariable = fields.priceVariable;
      index(p);
      if (JSON.stringify(p) === before) r.unchanged++;
      else if (wasSquare) r.updated++; else r.matchedExisting++;
    });
  }

  const sum = (arr, k) => { const v = arr.map((x) => x[k]).filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) * 100) / 100 : null; };

  function importSales(data, txRecords, itemRecords, res) {
    const r = res.sales = res.sales || { added: 0, updated: 0, unchanged: 0 };
    const li = res.lines = res.lines || { salesWithItems: 0, lines: 0 };
    data.sales = data.sales || [];
    const byKey = new Map(data.sales.map((s) => [s.txnId, s]));
    const touched = new Map(); // key -> before json
    const touch = (s) => { if (!touched.has(s.txnId)) touched.set(s.txnId, s.__before); };

    // transactions: combine split-tender rows within the file
    const groups = new Map();
    txRecords.forEach((t) => { (groups.get(t.key) || groups.set(t.key, []).get(t.key)).push(t); });
    groups.forEach((rows, key) => {
      const f = rows[0];
      const sale = {
        id: 'sale_' + key, txnId: key, source: 'square',
        paymentId: rows.map((x) => x.paymentId).filter(Boolean).join(', '),
        date: f.date, time: f.time, tz: f.tz,
        when: f.date + (f.time ? 'T' + f.time : ''),
        gross: sum(rows, 'gross'), discounts: sum(rows, 'discounts'), serviceCharges: sum(rows, 'serviceCharges'),
        net: sum(rows, 'net'), tax: sum(rows, 'tax'), tip: sum(rows, 'tip'), refunds: sum(rows, 'refunds'),
        total: sum(rows, 'total'), fees: sum(rows, 'fees'), netTotal: sum(rows, 'netTotal'),
        tender: f.channelSource, cardBrand: f.cardBrand, eventType: f.eventType, status: f.status,
        location: f.location, channel: f.channel, note: f.note,
        customerSquareId: f.customerId, customerName: f.customerName,
        items: [], partial: false,
      };
      const ex = byKey.get(key);
      if (!ex) { data.sales.push(sale); byKey.set(key, sale); r.added++; sale.__new = true; }
      else {
        const before = JSON.stringify(ex);
        sale.items = ex.items || []; sale.contactId = ex.contactId;
        Object.keys(ex).forEach((k) => delete ex[k]);
        Object.assign(ex, sale);
        if (JSON.stringify(ex) === before) r.unchanged++; else r.updated++;
        ex.__seen = true;
      }
      (byKey.get(key)).__tx = true;
    });

    // item lines grouped by transaction
    const lg = new Map();
    itemRecords.forEach((it) => { (lg.get(it.key) || lg.set(it.key, []).get(it.key)).push(it); });
    lg.forEach((rows, key) => {
      const lines = rows.map((x) => ({
        name: x.item, variation: x.pricePoint, qty: x.qty, category: x.category, sku: x.sku, modifiers: x.modifiers,
        gross: x.gross, discounts: x.discounts, net: x.net, tax: x.tax, token: x.token, type: x.itemType,
      }));
      let s = byKey.get(key);
      const f = rows[0];
      if (!s) {
        s = {
          id: 'sale_' + key, txnId: key, source: 'square', paymentId: f.paymentId, date: f.date, time: f.time, tz: f.tz,
          when: f.date + (f.time ? 'T' + f.time : ''),
          gross: sum(rows, 'gross'), discounts: sum(rows, 'discounts'), serviceCharges: null, net: sum(rows, 'net'), tax: sum(rows, 'tax'),
          tip: null, refunds: null, total: null, fees: null, netTotal: null, tender: '', cardBrand: '', eventType: f.eventType, status: '',
          location: f.location, channel: '', note: '', customerSquareId: f.customerId, customerName: f.customerName,
          items: lines, partial: true,
        };
        data.sales.push(s); byKey.set(key, s); r.added++;
      } else {
        const before = JSON.stringify(s);
        s.items = lines;
        if (!s.customerSquareId && f.customerId) s.customerSquareId = f.customerId;
        if (!s.customerName && f.customerName) s.customerName = f.customerName;
        if (!s.date && f.date) { s.date = f.date; s.time = f.time; s.when = f.date + (f.time ? 'T' + f.time : ''); }
        if (!s.__tx && JSON.stringify(s) !== before) r.updated++;
        else if (!s.__tx) r.unchanged++;
      }
      li.salesWithItems++; li.lines += lines.length;
    });
    data.sales.forEach((s) => { delete s.__tx; delete s.__new; delete s.__seen; delete s.__before; });
  }

  /* Link sales to contacts: Square customer ID first, then a unique exact name match. */
  function linkSales(data) {
    const bySq = new Map(), byName = new Map();
    data.customers.forEach((c) => {
      if (c.squareId) bySq.set(c.squareId, c);
      (c.squareIds || []).forEach((q) => bySq.set(q, c));
      [c.name].concat(c.aliasNames || []).forEach((n) => { const k = lc(n); byName.set(k, byName.has(k) && byName.get(k) !== c ? null : c); });
    });
    let linked = 0, total = 0;
    (data.sales || []).forEach((s) => {
      total++;
      let c = s.customerSquareId ? bySq.get(s.customerSquareId) : null;
      if (!c && s.customerName) c = byName.get(lc(s.customerName)) || null;
      s.contactId = c ? c.id : '';
      if (c) linked++;
    });
    return { linked, total };
  }

  /* Merge analysed files into `data` ({customers, products, sales}) in place. Returns a result summary. */
  function applyImport(data, analyses) {
    data.customers = data.customers || []; data.products = data.products || []; data.sales = data.sales || [];
    const res = { files: [], customers: null, products: null, sales: null, lines: null, link: null };
    const ok = analyses.filter((a) => a.kind && a.records.length);
    const of = (k) => ok.filter((a) => a.kind === k);
    const cat = (k) => of(k).reduce((acc, a) => acc.concat(a.records), []);
    if (of('customers').length) importCustomers(data, cat('customers'), res);
    if (of('items').length) importProducts(data, cat('items'), res);
    if (of('transactions').length || of('itemsales').length) importSales(data, cat('transactions'), cat('itemsales'), res);
    res.link = linkSales(data);
    analyses.forEach((a) => res.files.push({ filename: a.filename, kind: a.kind, rows: a.rowCount, imported: a.records.length, skipped: a.skipped.length }));
    return res;
  }

  const api = {
    KIND_LABEL, KIND_ORDER, FIELDS, parseCSV, decodeBuffer, readTable, analyse, detectKind, applyImport, linkSales,
    parseMoney, parseDate, parseTime, parseNumber, detectDateOrder, formatDateAU, phoneKey, norm,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HubSquare = api;
})(typeof window !== 'undefined' ? window : globalThis);
