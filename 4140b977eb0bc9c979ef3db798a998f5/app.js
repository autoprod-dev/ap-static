/* Card Vault v0.2.1 — encrypted on-device records. Cannot clone, emulate or open doors. */
(() => {
  const VERSION = '0.2.1';
  const META_KEY = 'card-vault-meta-v1';
  const LEGACY_LIB = 'nfc-tags-library-v1';
  const DB_NAME = 'card-vault';
  const DB_STORE = 'kv';
  const BLOB_KEY = 'blob';
  const ITERATIONS = 210000;
  const SCAN_WAIT_MS = 15000;
  const VERIFIER = 'card-vault-ok-v1';
  const DEFAULT_IDLE = 120000;
  const TYPE_LABEL = {
    'nfc-sticker': 'NFC sticker or tag',
    'id-card': 'ID card (reference only)',
    'key-card': 'Key card (cannot open doors)',
    'door-fob': 'Door fob (cannot open doors)',
    other: 'Other'
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ---------- capability ---------- */
  function isAppleDevice() {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua)) return true;
    if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
    return false;
  }
  function hasNdef() { return typeof window.NDEFReader === 'function'; }
  function isSecureContextOk() { return window.isSecureContext === true; }
  function capability() {
    if (isAppleDevice()) {
      return { level: 'bad', title: 'This will not work on iPhone', body: 'Apple does not let websites use NFC. You can still keep reference records (name, type, notes and photos) in the vault, but this phone cannot scan or write a tag.', canScan: false, reason: 'ios' };
    }
    if (!isSecureContextOk()) {
      return { level: 'warn', title: 'This page is not on a secure link', body: 'Chrome only allows NFC on a secure (https) page. Open the private link you were given, then try again.', canScan: false, reason: 'insecure' };
    }
    if (!hasNdef()) {
      return { level: 'warn', title: 'NFC is not available in this browser', body: 'Scanning and writing tags only works in Chrome on an Android phone. On this device you can still open the vault, add a card by name and photo, and export a backup, but it cannot talk to a tag.', canScan: false, reason: 'no-ndef' };
    }
    return { level: 'ok', title: 'This phone can use ordinary NFC tags', body: 'Chrome can read and write NDEF tags (links, notes, contact cards and Wi-Fi stickers). It cannot copy keycards or most door fobs, and it cannot make your phone act as a card or open a door.', canScan: true, reason: 'ready' };
  }

  /* ---------- records / codec ---------- */
  function bytesOf(record) {
    if (!record || !record.data) return new Uint8Array();
    const d = record.data;
    if (d instanceof DataView) return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    if (d instanceof ArrayBuffer) return new Uint8Array(d);
    if (d instanceof Uint8Array) return d;
    return new Uint8Array();
  }
  function toHex(bytes) { return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join(' '); }
  function hexToBytes(hex) {
    const parts = String(hex).trim().split(/\s+/).filter(Boolean);
    return new Uint8Array(parts.map((p) => parseInt(p, 16)));
  }
  function decodeTextBytes(bytes, encoding) {
    try { return new TextDecoder(encoding || 'utf-8').decode(bytes); }
    catch (err) { try { return new TextDecoder('utf-8').decode(bytes); } catch (e2) { return ''; } }
  }
  function u16(n) { return [(n >> 8) & 0xff, n & 0xff]; }
  function tlv(id, payload) {
    const p = payload instanceof Uint8Array ? [...payload] : payload;
    return [...u16(id), ...u16(p.length), ...p];
  }
  function strBytes(s) { return [...new TextEncoder().encode(s)]; }
  function readTlvs(bytes) {
    const out = [];
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let i = 0;
    while (i + 4 <= b.length) {
      const id = (b[i] << 8) | b[i + 1];
      const len = (b[i + 2] << 8) | b[i + 3];
      i += 4;
      if (i + len > b.length) break;
      out.push({ id, value: b.slice(i, i + len) });
      i += len;
    }
    return out;
  }
  function decodeWifi(bytes) {
    const info = { ssid: '', security: '' };
    const walk = (list) => {
      for (const t of list) {
        if (t.id === 0x1045) info.ssid = decodeTextBytes(t.value, 'utf-8');
        if (t.id === 0x1003) {
          const v = t.value.length >= 2 ? (t.value[0] << 8) | t.value[1] : 0;
          info.security = v === 0x0001 ? 'open' : 'password-protected';
        }
        if (t.id === 0x100e) walk(readTlvs(t.value));
      }
    };
    walk(readTlvs(bytes));
    return info;
  }
  function encodeWifi(ssid, password, security) {
    const open = security === 'open';
    const auth = open ? 0x0001 : 0x0020;
    const enc = open ? 0x0001 : 0x0008;
    const cred = [
      ...tlv(0x1026, [0x01]),
      ...tlv(0x1045, strBytes(ssid)),
      ...tlv(0x1003, u16(auth)),
      ...tlv(0x100f, u16(enc)),
      ...tlv(0x1027, strBytes(open ? '' : password)),
      ...tlv(0x1020, [0xff, 0xff, 0xff, 0xff, 0xff, 0xff])
    ];
    return new Uint8Array([...tlv(0x104a, [0x10]), ...tlv(0x100e, cred)]);
  }
  function vcardSummary(text) {
    const pick = (key) => {
      const re = new RegExp('^' + key + '(?:;[^:]*)?:\\s*(.*)$', 'im');
      const m = text.match(re);
      return m ? m[1].trim() : '';
    };
    return [pick('FN') || pick('N'), pick('TEL'), pick('EMAIL')].filter(Boolean).join(' · ');
  }
  function escapeVcard(s) {
    return String(s || '').replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');
  }
  function encodeVcard(name, tel, email) {
    const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
    if (name) lines.push('FN:' + escapeVcard(name));
    if (tel) lines.push('TEL:' + escapeVcard(tel));
    if (email) lines.push('EMAIL:' + escapeVcard(email));
    lines.push('END:VCARD');
    return lines.join('\r\n');
  }
  function decodeRecord(record) {
    const out = { recordType: record.recordType || 'unknown', mediaType: record.mediaType || '', id: record.id || '', encoding: record.encoding || '', lang: record.lang || '', text: '', url: '', hex: '', byteLength: 0, label: '', summary: '' };
    const bytes = bytesOf(record);
    out.byteLength = bytes.length;
    if (out.recordType === 'empty') { out.label = 'Empty'; out.summary = 'An empty record.'; return out; }
    if (out.recordType === 'text') { out.text = decodeTextBytes(bytes, out.encoding); out.label = 'Text'; out.summary = out.text; return out; }
    if (out.recordType === 'url' || out.recordType === 'absolute-url') { out.url = decodeTextBytes(bytes, 'utf-8'); out.label = 'Link'; out.summary = out.url; return out; }
    if (out.recordType === 'smart-poster') { out.hex = toHex(bytes); out.label = 'Smart poster'; out.summary = 'A smart poster, usually a link with a title.'; return out; }
    if (out.recordType === 'mime') {
      const mime = (out.mediaType || '').toLowerCase();
      if (mime === 'text/vcard' || mime === 'text/x-vcard' || mime === 'text/directory') {
        out.text = decodeTextBytes(bytes, 'utf-8'); out.label = 'Contact card'; out.summary = vcardSummary(out.text) || out.text; return out;
      }
      if (mime === 'application/vnd.wfa.wsc') {
        out.hex = toHex(bytes); const wifi = decodeWifi(bytes);
        out.text = wifi.ssid ? 'Wi-Fi network: ' + wifi.ssid : 'Wi-Fi details';
        out.label = 'Wi-Fi'; out.summary = out.text + (wifi.security ? ' (' + wifi.security + ')' : ''); out.wifi = wifi; return out;
      }
      if (mime.startsWith('text/') || mime === 'application/json') { out.text = decodeTextBytes(bytes, 'utf-8'); out.label = mime; out.summary = out.text; return out; }
      out.hex = toHex(bytes); out.label = mime || 'File data'; out.summary = out.byteLength + ' bytes of ' + out.label + '.'; return out;
    }
    const maybeText = decodeTextBytes(bytes, 'utf-8');
    const printable = maybeText && /^[\x09\x0a\x0d\x20-\x7e\u00a0-\uFFFF]*$/.test(maybeText);
    if (printable && maybeText.trim()) out.text = maybeText; else out.hex = toHex(bytes);
    out.label = out.recordType === 'unknown' ? 'Unknown record' : out.recordType;
    out.summary = out.text || (out.byteLength ? out.byteLength + ' bytes.' : 'No data.');
    return out;
  }
  function normaliseUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^(https?:|mailto:|tel:|sms:)/i.test(s)) return s;
    if (/^\/\//.test(s)) return 'https:' + s;
    return 'https://' + s;
  }
  function buildWrite(kind, fields) {
    if (kind === 'text') {
      const text = String(fields.text || '').trim();
      if (!text) return { error: 'Enter some text to write.' };
      return { records: [{ recordType: 'text', data: text }], stored: [{ recordType: 'text', text, label: 'Text', summary: text }], title: text.slice(0, 48) };
    }
    if (kind === 'url') {
      const url = normaliseUrl(fields.url);
      if (!url) return { error: 'Enter a link to write.' };
      try { new URL(url); } catch (e) { return { error: 'That link does not look quite right.' }; }
      return { records: [{ recordType: 'url', data: url }], stored: [{ recordType: 'url', url, label: 'Link', summary: url }], title: url };
    }
    if (kind === 'contact') {
      const name = String(fields.name || '').trim();
      const tel = String(fields.tel || '').trim();
      const email = String(fields.email || '').trim();
      if (!name && !tel && !email) return { error: 'Enter a name, phone or email.' };
      const data = encodeVcard(name, tel, email);
      const summary = [name, tel, email].filter(Boolean).join(' · ');
      return { records: [{ recordType: 'mime', mediaType: 'text/vcard', data }], stored: [{ recordType: 'mime', mediaType: 'text/vcard', text: data, label: 'Contact card', summary }], title: name || summary };
    }
    if (kind === 'wifi') {
      const ssid = String(fields.ssid || '').trim();
      const security = fields.security === 'open' ? 'open' : 'wpa2';
      const password = String(fields.password || '');
      if (!ssid) return { error: 'Enter the network name (SSID).' };
      if (security !== 'open' && !password) return { error: 'Enter the Wi-Fi password, or choose Open.' };
      const bytes = encodeWifi(ssid, password, security);
      const summary = 'Wi-Fi network: ' + ssid + (security === 'open' ? ' (open)' : ' (password-protected)');
      return { records: [{ recordType: 'mime', mediaType: 'application/vnd.wfa.wsc', data: bytes }], stored: [{ recordType: 'mime', mediaType: 'application/vnd.wfa.wsc', hex: toHex(bytes), byteLength: bytes.length, label: 'Wi-Fi', summary, wifi: { ssid, security: security === 'open' ? 'open' : 'password-protected' } }], title: 'Wi-Fi: ' + ssid };
    }
    return { error: 'Choose what to write.' };
  }
  function storedToWriteRecords(stored) {
    return (stored || []).map((r) => {
      if (r.recordType === 'text') return { recordType: 'text', data: r.text || '' };
      if (r.recordType === 'url' || r.recordType === 'absolute-url') return { recordType: 'url', data: r.url || r.text || '' };
      if (r.recordType === 'mime') {
        const rec = { recordType: 'mime', mediaType: r.mediaType || 'application/octet-stream' };
        if (r.text) rec.data = r.text;
        else if (r.hex) rec.data = hexToBytes(r.hex);
        else rec.data = '';
        return rec;
      }
      if (r.text) return { recordType: r.recordType || 'text', data: r.text };
      if (r.url) return { recordType: 'url', data: r.url };
      return { recordType: 'empty' };
    });
  }

  /* ---------- match ---------- */
  function normSerial(s) { return String(s || '').toLowerCase().replace(/[^0-9a-f]/g, ''); }
  function recordFingerprint(recs) {
    return (recs || []).map((r) => [r.recordType || '', r.mediaType || '', r.text || r.url || r.hex || ''].join('|')).join('\n');
  }
  function matchCards(reading, cards) {
    const ser = normSerial(reading && reading.serialNumber);
    const fp = recordFingerprint(reading && reading.records);
    const exact = [];
    for (const c of cards || []) {
      const cser = normSerial(c.serialNumber);
      if (ser && cser && ser === cser) { exact.push({ card: c, how: 'serial' }); continue; }
      const cfp = recordFingerprint(c.records);
      if (fp && cfp && fp === cfp) exact.push({ card: c, how: 'records' });
    }
    return exact;
  }
  function inferTech(reading, readable) {
    if (!readable) return reading && reading.detected ? 'detected-unread' : 'unknown';
    return 'NDEF';
  }

  /* ---------- crypto + idb ---------- */
  function b64(bytes) {
    let s = '';
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  }
  function unb64(str) {
    const s = atob(str);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  async function deriveKey(pin, salt, iterations) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: iterations || ITERATIONS, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }
  async function encryptBytes(key, bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
    return { iv: b64(iv), ciphertext: b64(ct) };
  }
  async function decryptBytes(key, ivB64, ctB64) {
    const iv = unb64(ivB64);
    const ct = unb64(ctB64);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return new Uint8Array(pt);
  }
  async function encryptJson(key, obj) {
    return encryptBytes(key, new TextEncoder().encode(JSON.stringify(obj)));
  }
  async function decryptJson(key, ivB64, ctB64) {
    const bytes = await decryptBytes(key, ivB64, ctB64);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function idbReq(mode, fn) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(DB_NAME, 1);
      open.onupgradeneeded = () => {
        if (!open.result.objectStoreNames.contains(DB_STORE)) open.result.createObjectStore(DB_STORE);
      };
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(DB_STORE, mode);
        const store = tx.objectStore(DB_STORE);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      };
    });
  }
  const idbGet = (key) => idbReq('readonly', (s) => s.get(key));
  const idbSet = (key, val) => idbReq('readwrite', (s) => s.put(val, key));
  const idbDel = (key) => idbReq('readwrite', (s) => s.delete(key));

  function readMeta() {
    try { return JSON.parse(localStorage.getItem(META_KEY) || 'null'); } catch (e) { return null; }
  }
  function writeMeta(meta) { localStorage.setItem(META_KEY, JSON.stringify(meta)); }
  function hasVault() { const m = readMeta(); return !!(m && m.salt && m.verifier); }

  let cryptoKey = null;
  let vault = null; // { cards, settings }
  let unlocked = false;
  let idleMs = DEFAULT_IDLE;
  let idleTimer = null;
  let lastActivity = 0;
  let failCount = 0;
  const FAILS_KEY = 'card-vault-unlock-fails-v1';
  function readFails() {
    try {
      const f = JSON.parse(localStorage.getItem(FAILS_KEY) || 'null');
      return f && typeof f === 'object' ? { n: Math.max(0, Number(f.n) || 0), until: Math.max(0, Number(f.until) || 0) } : { n: 0, until: 0 };
    } catch (e) { return { n: 0, until: 0 }; }
  }
  function writeFails(f) { try { localStorage.setItem(FAILS_KEY, JSON.stringify(f)); } catch (e) {} }
  function clearFails() { failCount = 0; try { localStorage.removeItem(FAILS_KEY); } catch (e) {} }
  function failDelay(n) { return Math.min(8000, 400 * Math.pow(2, Math.max(0, n - 1))); }
  function noteFailure() {
    const f = readFails();
    failCount = Math.max(failCount, f.n) + 1;
    const wait = failDelay(failCount);
    writeFails({ n: failCount, until: Date.now() + wait });
    return wait;
  }

  function emptyVault() { return { cards: [], settings: { idleMs: DEFAULT_IDLE } }; }

  async function persist() {
    if (!cryptoKey || !vault) throw new Error('Vault is locked.');
    const pack = await encryptJson(cryptoKey, vault);
    await idbSet(BLOB_KEY, pack);
  }
  async function setupPin(pin, pin2) {
    const a = String(pin || '');
    const b = String(pin2 || '');
    if (a.length < 4) return { error: 'Use at least 4 digits or characters.' };
    if (a !== b) return { error: 'Those two PINs did not match.' };
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(a, salt, ITERATIONS);
    const verifier = await encryptBytes(key, new TextEncoder().encode(VERIFIER));
    vault = emptyVault();
    // Migrate the old unencrypted library if present
    let migrated = 0;
    try {
      const raw = localStorage.getItem(LEGACY_LIB);
      const items = raw ? JSON.parse(raw) : [];
      if (Array.isArray(items) && items.length) {
        for (const it of items) {
          vault.cards.push(legacyToCard(it));
          migrated += 1;
        }
        localStorage.removeItem(LEGACY_LIB);
      }
    } catch (e) {}
    cryptoKey = key;
    writeMeta({ version: VERSION, kdf: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: b64(salt), verifier });
    await persist();
    unlocked = true;
    clearFails();
    idleMs = DEFAULT_IDLE;
    armIdle();
    return { ok: true, migrated };
  }
  function legacyToCard(it) {
    return {
      id: it.id || uid(),
      name: it.name || (it.records && it.records[0] && it.records[0].summary) || 'Saved tag',
      type: 'nfc-sticker',
      notes: '',
      savedAt: it.savedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      readable: !!(it.records && it.records.length),
      serialNumber: it.serialNumber || '',
      tech: it.serialNumber || (it.records && it.records.length) ? 'NDEF' : 'unknown',
      records: it.records || [],
      photos: {},
      source: it.source || 'read'
    };
  }
  async function unlockWithPin(pin) {
    const meta = readMeta();
    if (!meta) return { error: 'No vault on this device yet.' };
    const pending = readFails();
    const left = pending.until - Date.now();
    if (left > 0) return { error: 'Too many wrong PINs. Wait a moment, then try again.', delay: Math.min(left, 8000), throttled: true };
    try {
      const key = await deriveKey(String(pin || ''), unb64(meta.salt), meta.iterations || ITERATIONS);
      const check = await decryptBytes(key, meta.verifier.iv, meta.verifier.ciphertext);
      if (new TextDecoder().decode(check) !== VERIFIER) return { error: 'That PIN is not right.' };
      const pack = await idbGet(BLOB_KEY);
      if (!pack) return { error: 'The vault file is missing on this device.' };
      const data = await decryptJson(key, pack.iv, pack.ciphertext);
      cryptoKey = key;
      vault = { cards: Array.isArray(data.cards) ? data.cards : [], settings: data.settings || { idleMs: DEFAULT_IDLE } };
      idleMs = Number(vault.settings.idleMs) || DEFAULT_IDLE;
      unlocked = true;
      clearFails();
      armIdle();
      return { ok: true };
    } catch (err) {
      return { error: 'That PIN is not right.', delay: noteFailure() };
    }
  }
  function lock(opts) {
    cryptoKey = null;
    vault = null;
    unlocked = false;
    clearTimeout(idleTimer);
    idleTimer = null;
    clearSensitiveDom();
    showGate();
    if (opts && opts.reason === 'idle') toast('Locked after a spell of inactivity.');
  }
  function bumpActivity() {
    lastActivity = Date.now();
    if (unlocked) armIdle();
  }
  function armIdle() {
    clearTimeout(idleTimer);
    if (!unlocked) return;
    const left = Math.max(250, idleMs - (Date.now() - lastActivity));
    idleTimer = setTimeout(() => {
      if (!unlocked) return;
      if (Date.now() - lastActivity >= idleMs) lock({ reason: 'idle' });
      else armIdle();
    }, left);
  }
  function setIdleMs(ms) {
    idleMs = Math.max(250, Number(ms) || DEFAULT_IDLE);
    if (vault) vault.settings.idleMs = idleMs;
    bumpActivity();
    return unlocked ? persist() : Promise.resolve();
  }
  async function changePin(current, next, next2) {
    if (!unlocked || !cryptoKey) return { error: 'Unlock the vault first.' };
    const test = await (async () => {
      const meta = readMeta();
      try {
        const key = await deriveKey(String(current || ''), unb64(meta.salt), meta.iterations || ITERATIONS);
        const check = await decryptBytes(key, meta.verifier.iv, meta.verifier.ciphertext);
        return new TextDecoder().decode(check) === VERIFIER;
      } catch (e) { return false; }
    })();
    if (!test) return { error: 'The current PIN is not right.' };
    if (String(next || '').length < 4) return { error: 'Use at least 4 digits or characters.' };
    if (String(next) !== String(next2)) return { error: 'The new PINs did not match.' };
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(String(next), salt, ITERATIONS);
    const verifier = await encryptBytes(key, new TextEncoder().encode(VERIFIER));
    cryptoKey = key;
    writeMeta({ version: VERSION, kdf: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: b64(salt), verifier });
    await persist();
    return { ok: true };
  }
  async function exportBackup() {
    if (!unlocked) return { error: 'Unlock the vault first.' };
    const meta = readMeta();
    const pack = await idbGet(BLOB_KEY);
    if (!meta || !pack) return { error: 'Nothing to export.' };
    const payload = {
      app: 'Card Vault',
      format: 'nfc-vault-backup-v1',
      version: VERSION,
      exportedAt: new Date().toISOString(),
      kdf: 'PBKDF2',
      hash: 'SHA-256',
      iterations: meta.iterations || ITERATIONS,
      salt: meta.salt,
      iv: pack.iv,
      ciphertext: pack.ciphertext
    };
    return { ok: true, json: JSON.stringify(payload, null, 2) };
  }
  async function importBackup(text, pin, { replace = true } = {}) {
    let data;
    try { data = JSON.parse(text); } catch (e) { return { error: 'That file is not valid JSON.' }; }
    if (!data || data.format !== 'nfc-vault-backup-v1' || !data.salt || !data.iv || !data.ciphertext) {
      return { error: 'That file is not a Card Vault backup.' };
    }
    if (hasVault() && !unlocked) {
      const left = readFails().until - Date.now();
      if (left > 0) return { error: 'Too many wrong PINs. Wait a moment, then try again.', delay: Math.min(left, 8000), throttled: true };
    }
    try {
      const key = await deriveKey(String(pin || ''), unb64(data.salt), data.iterations || ITERATIONS);
      const incoming = await decryptJson(key, data.iv, data.ciphertext);
      const cards = Array.isArray(incoming.cards) ? incoming.cards : [];
      if (unlocked && !replace) {
        const ids = new Set(vault.cards.map((c) => c.id));
        let added = 0;
        for (const c of cards) {
          if (!c || !c.id) continue;
          if (ids.has(c.id)) c.id = uid();
          vault.cards.unshift(normaliseCard(c));
          ids.add(c.id);
          added += 1;
        }
        await persist();
        return { ok: true, added, total: vault.cards.length, merged: true };
      }
      const verifier = await encryptBytes(key, new TextEncoder().encode(VERIFIER));
      const settings = incoming.settings || { idleMs: DEFAULT_IDLE };
      writeMeta({ version: VERSION, kdf: 'PBKDF2', hash: 'SHA-256', iterations: data.iterations || ITERATIONS, salt: data.salt, verifier });
      cryptoKey = key;
      vault = { cards: cards.map(normaliseCard), settings };
      await persist();
      unlocked = true;
      idleMs = Number(vault.settings.idleMs) || DEFAULT_IDLE;
      clearFails();
      armIdle();
      return { ok: true, added: vault.cards.length, total: vault.cards.length, merged: false };
    } catch (err) {
      if (hasVault() && !unlocked) return { error: 'That PIN could not open this backup.', delay: noteFailure() };
      return { error: 'That PIN could not open this backup.' };
    }
  }
  async function eraseVault() {
    cryptoKey = null;
    vault = null;
    unlocked = false;
    clearTimeout(idleTimer);
    localStorage.removeItem(META_KEY);
    try { await idbDel(BLOB_KEY); } catch (e) {}
    clearFails();
    clearSensitiveDom();
  }
  function normaliseCard(c) {
    return {
      id: c.id || uid(),
      name: String(c.name || 'Saved card'),
      type: TYPE_LABEL[c.type] ? c.type : 'other',
      notes: String(c.notes || ''),
      savedAt: c.savedAt || new Date().toISOString(),
      updatedAt: c.updatedAt || c.savedAt || new Date().toISOString(),
      readable: !!c.readable,
      serialNumber: String(c.serialNumber || ''),
      tech: String(c.tech || (c.readable ? 'NDEF' : 'unknown')),
      records: Array.isArray(c.records) ? c.records : [],
      photos: c.photos && typeof c.photos === 'object' ? { front: safePhoto(c.photos.front), back: safePhoto(c.photos.back) } : {},
      source: c.source || 'manual'
    };
  }
  function uid() { return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8); }
  function listCards() { return unlocked && vault ? vault.cards.slice() : []; }
  async function saveCard(input) {
    if (!unlocked || !vault) return { error: 'Unlock the vault first.' };
    const card = normaliseCard(input);
    if (!String(card.name || '').trim()) return { error: 'Give this card a name.' };
    card.name = String(card.name).trim();
    card.updatedAt = new Date().toISOString();
    if (!card.savedAt) card.savedAt = card.updatedAt;
    const i = vault.cards.findIndex((c) => c.id === card.id);
    if (i >= 0) vault.cards[i] = card;
    else vault.cards.unshift(card);
    await persist();
    return { ok: true, card };
  }
  async function deleteCard(id) {
    if (!unlocked || !vault) return { error: 'Unlock the vault first.' };
    vault.cards = vault.cards.filter((c) => c.id !== id);
    await persist();
    return { ok: true };
  }

  /* ---------- NFC ---------- */
  let reader = null;
  let scanAbort = null;
  let scanBusy = false;
  let writeBusy = false;
  let scanHandlers = { onReading: null, onReadingError: null };
  function getReader() {
    if (!hasNdef()) throw new Error('NFC is not available in this browser.');
    if (!reader) reader = new NDEFReader();
    return reader;
  }
  function onReaderReading(event) {
    const records = [];
    try {
      const list = (event.message && event.message.records) || [];
      for (const rec of list) records.push(decodeRecord(rec));
    } catch (err) {
      records.push({ recordType: 'unknown', label: 'Unread record', summary: 'The tag was found, but a record could not be decoded.', text: '', url: '', hex: '' });
    }
    scanHandlers.onReading && scanHandlers.onReading({ serialNumber: event.serialNumber || '', records, detected: true, readable: true });
  }
  function onReaderError() { scanHandlers.onReadingError && scanHandlers.onReadingError(); }
  async function startScan({ onReading, onReadingError }) {
    const cap = capability();
    if (!cap.canScan) return { error: cap.body, reason: cap.reason };
    scanHandlers.onReading = onReading;
    scanHandlers.onReadingError = onReadingError;
    if (scanBusy) return { ok: true, already: true };
    const r = getReader();
    if (scanAbort) { try { scanAbort.abort(); } catch (e) {} }
    scanAbort = new AbortController();
    r.addEventListener('reading', onReaderReading);
    r.addEventListener('readingerror', onReaderError);
    try {
      await r.scan({ signal: scanAbort.signal });
      scanBusy = true;
      return { ok: true };
    } catch (err) {
      r.removeEventListener('reading', onReaderReading);
      r.removeEventListener('readingerror', onReaderError);
      scanBusy = false;
      return { error: explainNfcError(err, 'scan'), name: err && err.name };
    }
  }
  async function writeRecords(records) {
    const cap = capability();
    if (!cap.canScan) return { error: cap.body, reason: cap.reason };
    if (writeBusy) return { error: 'A write is already in progress. Hold the tag still, or wait a moment.' };
    writeBusy = true;
    try {
      await getReader().write({ records });
      return { ok: true };
    } catch (err) {
      return { error: explainNfcError(err, 'write'), name: err && err.name };
    } finally { writeBusy = false; }
  }
  async function makeReadOnly() {
    const cap = capability();
    if (!cap.canScan) return { error: cap.body, reason: cap.reason };
    try {
      const r = getReader();
      if (typeof r.makeReadOnly !== 'function') return { error: 'This browser cannot make a tag read-only.' };
      await r.makeReadOnly();
      return { ok: true };
    } catch (err) {
      return { error: explainNfcError(err, 'lock'), name: err && err.name };
    }
  }
  function explainNfcError(err, action) {
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return 'Chrome did not get permission to use NFC. When the prompt appears, choose Allow.';
    if (name === 'NotSupportedError') return 'This browser cannot use NFC. Open this page in Chrome on an Android phone.';
    if (name === 'NotReadableError') {
      if (action === 'write') return 'The tag could not be written. It may be locked, damaged, or a type this app cannot use.';
      if (action === 'lock') return 'The tag could not be made read-only. It may already be locked, or it may not be a writable NTAG.';
      return 'The tag was found, but could not be read as an ordinary NDEF tag.';
    }
    if (name === 'AbortError') return action === 'write' || action === 'lock' ? 'The action was cancelled.' : 'The scan was cancelled.';
    if (name === 'InvalidStateError') return 'NFC is already in use. Close any other NFC prompt, then try again.';
    if (action === 'lock') return 'The tag could not be made read-only. Keep a writable NTAG still against the back of your phone, near the top.';
    if (action === 'write') return 'The tag could not be written. Use a blank writable NFC sticker, and hold it still against the back of your phone, near the top.';
    return 'NFC could not be started. Check that NFC is turned on in this phone’s settings, then try again.';
  }

  /* ---------- UI helpers ---------- */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  /* Only photos made on this device (or restored from a backup) are shown: an inline image, never a remote or script URL. */
  function safePhoto(src) {
    const s = typeof src === 'string' ? src : '';
    return /^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=\s]*$/i.test(s) ? s : '';
  }
  /* Links read from a tag or a backup are shown as links only for ordinary web, email, phone and SMS addresses. */
  function safeHref(url) {
    const s = String(url || '').trim();
    return /^(https?:\/\/|mailto:|tel:|sms:)/i.test(s) ? s : '';
  }
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 2800);
  }
  function setScanStatus(el, text, on) {
    if (!on) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = '<span class="pulse" aria-hidden="true"></span><span>' + escapeHtml(text) + '</span>';
  }
  function renderVerdict(v) {
    return '<article class="card verdict ' + v.level + '"><h2>' + escapeHtml(v.title) + '</h2><p>' + escapeHtml(v.body) + '</p></article>';
  }
  function renderRecords(records, serialNumber, tech) {
    const parts = [];
    if (tech) parts.push('<p class="meta">What this app could see: <strong>' + escapeHtml(tech) + '</strong></p>');
    if (serialNumber) parts.push('<p class="meta">Tag serial number: <strong>' + escapeHtml(serialNumber) + '</strong></p>');
    else parts.push('<p class="meta">No serial number was shared by the browser.</p>');
    if (!records || !records.length) {
      parts.push('<p class="muted">No NDEF records.</p>');
      return parts.join('');
    }
    parts.push('<ul class="records">');
    for (const r of records) {
      parts.push('<li class="rec"><p class="kind">' + escapeHtml(r.label || r.recordType) + '</p>');
      if (r.url && safeHref(r.url)) parts.push('<p class="body"><a href="' + escapeHtml(safeHref(r.url)) + '" rel="noreferrer noopener">' + escapeHtml(r.url) + '</a></p>');
      else if (r.url) parts.push('<p class="body">' + escapeHtml(r.url) + '</p>');
      else if (r.text) parts.push('<pre class="body">' + escapeHtml(r.text) + '</pre>');
      else if (r.hex) parts.push('<pre class="body">' + escapeHtml(r.hex) + '</pre>');
      else parts.push('<p class="body">' + escapeHtml(r.summary || '') + '</p>');
      parts.push('</li>');
    }
    parts.push('</ul>');
    return parts.join('');
  }
  function formatWhen(iso) {
    try { return new Date(iso).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }); }
    catch (e) { return iso || ''; }
  }
  function setCapCard() {
    const cap = capability();
    const el = $('#cap-card');
    el.className = 'card cap ' + cap.level;
    el.innerHTML = '<h2>' + escapeHtml(cap.title) + '</h2><p>' + escapeHtml(cap.body) + '</p>';
    const can = cap.canScan;
    ['#add-scan-btn', '#check-btn', '#write-btn'].forEach((sel) => {
      const b = $(sel); if (b && sel !== '#write-btn') b.disabled = !can;
    });
  }
  function showGate() {
    const setup = !hasVault();
    $('#view-setup').hidden = !setup;
    $('#view-unlock').hidden = setup;
    $('#view-app').hidden = true;
    if (!setup) { $('#unlock-pin').value = ''; setTimeout(() => $('#unlock-pin').focus(), 50); }
  }
  function showApp() {
    $('#view-setup').hidden = true;
    $('#view-unlock').hidden = true;
    $('#view-app').hidden = false;
    setCapCard();
    $('#idle-mins').value = String(idleMs);
    showTab('cards');
    renderCards();
  }
  function showTab(name) {
    $$('.tab').forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('#view-app .view').forEach((v) => { v.hidden = v.dataset.view !== name; });
  }
  function clearSensitiveDom() {
    ['#cards-list', '#scan-result', '#check-result', '#write-result', '#editor-scan'].forEach((sel) => {
      const el = $(sel); if (el) el.innerHTML = '';
    });
    ['#card-name', '#card-notes', '#setup-pin', '#setup-pin2', '#unlock-pin', '#text-value', '#url-value', '#contact-name', '#contact-tel', '#contact-email', '#wifi-ssid', '#wifi-pass'].forEach((sel) => {
      const el = $(sel); if (el) el.value = '';
    });
    editorPhotos = { front: '', back: '' };
    setPhotoPreview('front', '');
    setPhotoPreview('back', '');
    $('#cards-empty').hidden = false;
    $('#cards-list').hidden = true;
  }

  /* ---------- modal ---------- */
  let modalResolve = null;
  function closeModal(result) {
    $('#modal').hidden = true;
    $('#modal-fields').innerHTML = '';
    $('#modal-fields').hidden = true;
    $('#modal-err').hidden = true;
    const r = modalResolve;
    modalResolve = null;
    if (r) r(result);
  }
  function showModal({ title, body, confirm = 'OK', cancel = 'Cancel', danger = false, fields }) {
    return new Promise((resolve) => {
      modalResolve = resolve;
      $('#modal-title').textContent = title;
      $('#modal-body').textContent = body || '';
      const fieldsEl = $('#modal-fields');
      if (fields) { fieldsEl.hidden = false; fieldsEl.innerHTML = fields; }
      else { fieldsEl.hidden = true; fieldsEl.innerHTML = ''; }
      $('#modal-err').hidden = true;
      const actions = $('#modal-actions');
      actions.innerHTML = '';
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'btn xl ' + (danger ? 'danger' : 'primary');
      ok.textContent = confirm;
      ok.id = 'modal-ok';
      ok.addEventListener('click', () => {
        if (fields) {
          const values = {};
          fieldsEl.querySelectorAll('input').forEach((i) => { values[i.id.replace(/^modal-/, '')] = i.value; });
          closeModal({ ok: true, values });
        } else closeModal({ ok: true });
      });
      const no = document.createElement('button');
      no.type = 'button';
      no.className = 'btn xl';
      no.textContent = cancel;
      no.addEventListener('click', () => closeModal({ ok: false }));
      actions.append(ok, no);
      $('#modal').hidden = false;
      const first = fieldsEl.querySelector('input') || ok;
      setTimeout(() => first.focus(), 50);
    });
  }

  /* ---------- cards UI ---------- */
  let editorPhotos = { front: '', back: '' };
  let editorDraft = null;
  let waitTimer = null;

  function renderCards() {
    const items = listCards();
    const empty = $('#cards-empty');
    const list = $('#cards-list');
    if (!items.length) {
      empty.hidden = false; list.hidden = true; list.innerHTML = ''; return;
    }
    empty.hidden = true; list.hidden = false;
    list.innerHTML = items.map((c) => {
      const thumbs = [];
      const front = safePhoto(c.photos && c.photos.front);
      const back = safePhoto(c.photos && c.photos.back);
      if (front) thumbs.push('<img src="' + escapeHtml(front) + '" alt="Front of ' + escapeHtml(c.name) + '" loading="lazy" decoding="async">');
      if (back) thumbs.push('<img src="' + escapeHtml(back) + '" alt="Back of ' + escapeHtml(c.name) + '" loading="lazy" decoding="async">');
      return '<li class="card-item" data-id="' + escapeHtml(c.id) + '">' +
        '<h3>' + escapeHtml(c.name) + '</h3>' +
        '<p class="meta">' + escapeHtml(TYPE_LABEL[c.type] || c.type) + ' · ' + (c.readable ? 'Readable NDEF' : 'Saved without a readable scan') + ' · ' + escapeHtml(formatWhen(c.updatedAt || c.savedAt)) + '</p>' +
        (c.serialNumber ? '<p class="meta">Serial: ' + escapeHtml(c.serialNumber) + '</p>' : '') +
        (thumbs.length ? '<div class="thumbs">' + thumbs.join('') + '</div>' : '') +
        '<div class="actions">' +
        '<button type="button" class="btn" data-act="view">View</button>' +
        '<button type="button" class="btn" data-act="edit">Edit</button>' +
        '<button type="button" class="btn danger" data-act="delete">Delete</button>' +
        '</div><div class="lib-detail" hidden></div></li>';
    }).join('');
  }
  function openEditor(draft, banner) {
    editorDraft = draft || {};
    editorPhotos = { front: safePhoto(draft && draft.photos && draft.photos.front), back: safePhoto(draft && draft.photos && draft.photos.back) };
    $('#editor-title').textContent = draft && draft.id && listCards().some((c) => c.id === draft.id) ? 'Edit card' : 'Save a card';
    $('#card-name').value = (draft && draft.name) || '';
    $('#card-type').value = (draft && draft.type && TYPE_LABEL[draft.type]) ? draft.type : ((draft && draft.readable) ? 'nfc-sticker' : 'key-card');
    $('#card-notes').value = (draft && draft.notes) || '';
    $('#editor-err').hidden = true;
    if (banner) { $('#editor-banner').hidden = false; $('#editor-banner').textContent = banner; }
    else $('#editor-banner').hidden = true;
    const scan = $('#editor-scan');
    if (draft && (draft.serialNumber || (draft.records && draft.records.length) || draft.tech)) {
      scan.hidden = false;
      scan.innerHTML = renderRecords(draft.records || [], draft.serialNumber || '', draft.tech || '');
    } else { scan.hidden = true; scan.innerHTML = ''; }
    setPhotoPreview('front', editorPhotos.front);
    setPhotoPreview('back', editorPhotos.back);
    showTab('editor');
    $('#card-name').focus();
  }
  function setPhotoPreview(side, dataUrl) {
    const img = $('#photo-' + side + '-preview');
    const clear = $('#photo-' + side + '-clear');
    if (dataUrl) { img.src = dataUrl; img.hidden = false; clear.hidden = false; }
    else { img.removeAttribute('src'); img.hidden = true; clear.hidden = true; }
  }
  async function compressImage(file) {
    const bmp = await createImageBitmap(file);
    const max = 1280;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    return new Promise((resolve, reject) => {
      c.toBlob((blob) => {
        if (!blob) { reject(new Error('Could not read that photo.')); return; }
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = () => reject(fr.error);
        fr.readAsDataURL(blob);
      }, 'image/jpeg', 0.7);
    });
  }
  async function onPhoto(side, file) {
    if (!file) return;
    try {
      const url = await compressImage(file);
      editorPhotos[side] = url;
      setPhotoPreview(side, url);
    } catch (err) { toast('That photo could not be added.'); }
  }

  async function beginScanForSave() {
    const cap = capability();
    if (!cap.canScan) { toast(cap.body); return; }
    $('#scan-result').hidden = true;
    setScanStatus($('#scan-status'), 'Listening… hold the card or tag still against the back, near the top.', true);
    let got = false;
    const result = await startScan({
      onReading: (reading) => {
        got = true;
        if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; }
        setScanStatus($('#scan-status'), '', false);
        openEditor({
          name: (reading.records && reading.records[0] && reading.records[0].summary) || 'NFC tag',
          type: 'nfc-sticker',
          readable: true,
          serialNumber: reading.serialNumber || '',
          tech: inferTech(reading, true),
          records: reading.records || [],
          photos: {},
          source: 'read'
        }, 'This is an ordinary NFC tag this app can read. Give it a name to keep it in the vault. This still cannot make your phone act as the tag.');
      },
      onReadingError: () => {
        got = true;
        if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; }
        setScanStatus($('#scan-status'), '', false);
        openEditor({
          name: '', type: 'key-card', readable: false, serialNumber: '', tech: 'detected-unread', records: [], photos: {}, source: 'unread'
        }, 'This card was found, but this app cannot read it. That is usual for office keycards. You can still save a name, type, notes and photos for your own reference. This will not open any door.');
      }
    });
    if (result.error) {
      setScanStatus($('#scan-status'), '', false);
      $('#scan-result').hidden = false;
      $('#scan-result').innerHTML = renderVerdict({ level: 'bad', title: 'NFC could not be started', body: result.error });
      return;
    }
    if (waitTimer) clearTimeout(waitTimer);
    waitTimer = setTimeout(() => {
      if (got) return;
      setScanStatus($('#scan-status'), '', false);
      openEditor({
        name: '', type: 'door-fob', readable: false, serialNumber: '', tech: 'unknown', records: [], photos: {}, source: 'manual'
      }, 'Nothing was detected. If this is a 125 kHz fob or a car key, the phone cannot read it at all. You can still save a name, type, notes and photos for your own reference. This will not open any door.');
    }, SCAN_WAIT_MS);
  }

  async function beginCheck() {
    const cap = capability();
    if (!cap.canScan) {
      $('#check-result').hidden = false;
      $('#check-result').innerHTML = renderVerdict({ level: cap.level, title: cap.title, body: cap.body });
      return;
    }
    $('#check-result').hidden = true;
    setScanStatus($('#check-status'), 'Listening… hold the card or tag still against the back, near the top.', true);
    let got = false;
    const result = await startScan({
      onReading: (reading) => {
        got = true;
        if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; }
        setScanStatus($('#check-status'), '', false);
        showCheckMatch(reading);
      },
      onReadingError: () => {
        got = true;
        if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; }
        setScanStatus($('#check-status'), '', false);
        $('#check-result').hidden = false;
        $('#check-result').innerHTML = renderVerdict({
          level: 'warn',
          title: 'This card cannot be matched automatically',
          body: 'The phone noticed a tag, but Chrome could not read it as NDEF, so it cannot be compared with a serial number or records in your vault. If you saved it with a name or photo, open Cards and compare it by eye. This still cannot open a door.'
        });
      }
    });
    if (result.error) {
      setScanStatus($('#check-status'), '', false);
      $('#check-result').hidden = false;
      $('#check-result').innerHTML = renderVerdict({ level: 'bad', title: 'NFC could not be started', body: result.error });
      return;
    }
    if (waitTimer) clearTimeout(waitTimer);
    waitTimer = setTimeout(() => {
      if (got) return;
      setScanStatus($('#check-status'), '', false);
      $('#check-result').hidden = false;
      $('#check-result').innerHTML = renderVerdict({
        level: 'warn',
        title: 'Nothing was detected',
        body: 'No tag answered in time. Move it around the back of the phone, near the top. If it still does nothing, it may be a 125 kHz fob or a car remote, which phones cannot read, so it cannot be matched automatically.'
      });
    }, SCAN_WAIT_MS);
  }
  function showCheckMatch(reading) {
    const hits = matchCards(reading, listCards());
    $('#check-result').hidden = false;
    if (hits.length) {
      const names = hits.map((h) => h.card.name).join(', ');
      const how = hits[0].how === 'serial' ? 'the serial number' : 'the readable records';
      $('#check-result').innerHTML = renderVerdict({
        level: 'ok',
        title: 'This matches a saved card',
        body: 'It matches “' + names + '” by ' + how + '. That only means the readable details look the same. It does not open a door, and your phone cannot act as this card.'
      }) + '<div class="card">' + renderRecords(reading.records, reading.serialNumber, 'NDEF') + '</div>';
    } else {
      $('#check-result').innerHTML = renderVerdict({
        level: 'info',
        title: 'No matching card in your vault',
        body: 'This is a readable NFC tag, but it does not match a serial number or the records of a card you have saved. You can save it from the Cards tab if you want.'
      }) + '<div class="card">' + renderRecords(reading.records, reading.serialNumber, 'NDEF') + '</div>';
    }
  }

  async function onWrite() {
    const kind = $('#write-kind').value;
    const built = buildWrite(kind, {
      text: $('#text-value').value, url: $('#url-value').value,
      name: $('#contact-name').value, tel: $('#contact-tel').value, email: $('#contact-email').value,
      ssid: $('#wifi-ssid').value, security: $('#wifi-sec').value, password: $('#wifi-pass').value
    });
    const out = $('#write-result');
    if (built.error) {
      out.hidden = false;
      out.innerHTML = renderVerdict({ level: 'warn', title: 'Nothing was written', body: built.error });
      return;
    }
    const wantLock = $('#write-lock').checked;
    if (wantLock) {
      const c1 = await showModal({
        title: 'Make this tag read-only?',
        body: 'You asked to make this tag read-only after writing. This cannot be undone. The tag can never be written again. Continue?',
        confirm: 'Continue', cancel: 'Cancel'
      });
      if (!c1.ok) return;
      const c2 = await showModal({
        title: 'Confirm again',
        body: 'This is permanent. Only do this on a blank sticker you will not need to change. Are you sure?',
        confirm: 'Yes, write and make it read-only', cancel: 'Cancel', danger: true
      });
      if (!c2.ok) return;
    }
    if ($('#write-save').checked && unlocked) {
      await saveCard({
        name: built.title, type: 'nfc-sticker', readable: true, tech: 'NDEF',
        records: built.stored, source: 'write', photos: {}
      });
      renderCards();
    }
    const cap = capability();
    if (!cap.canScan) {
      out.hidden = false;
      out.innerHTML = renderVerdict({
        level: 'warn',
        title: $('#write-save').checked ? 'Saved in the vault, but not written' : 'This device cannot write a tag',
        body: cap.body
      });
      return;
    }
    setScanStatus($('#write-status'), 'Hold a blank writable tag against the back of your phone, near the top.', true);
    $('#write-btn').disabled = true;
    const res = await writeRecords(built.records);
    let lockRes = null;
    if (res.ok && wantLock) {
      setScanStatus($('#write-status'), 'Keep the tag still… making it read-only.', true);
      lockRes = await makeReadOnly();
    }
    $('#write-btn').disabled = false;
    setScanStatus($('#write-status'), '', false);
    out.hidden = false;
    if (res.ok && (!wantLock || (lockRes && lockRes.ok))) {
      out.innerHTML = renderVerdict({
        level: 'ok',
        title: wantLock ? 'Written and made read-only' : 'Written to the tag',
        body: wantLock
          ? 'The tag now holds your record and is locked. It cannot be written again. A keycard would not have accepted this.'
          : 'The tag now holds your ' + ((built.stored[0] && built.stored[0].label) ? built.stored[0].label.toLowerCase() : 'record') + '. You can check it on the Check tab.'
      });
    } else if (res.ok && lockRes && !lockRes.ok) {
      out.innerHTML = renderVerdict({
        level: 'warn',
        title: 'Written, but it could not be made read-only',
        body: lockRes.error
      });
    } else {
      out.innerHTML = renderVerdict({ level: 'bad', title: 'The tag could not be written', body: res.error });
    }
  }

  /* ---------- wiring ---------- */
  async function onSetup() {
    $('#setup-err').hidden = true;
    $('#setup-btn').disabled = true;
    const res = await setupPin($('#setup-pin').value, $('#setup-pin2').value);
    $('#setup-btn').disabled = false;
    if (res.error) { $('#setup-err').hidden = false; $('#setup-err').textContent = res.error; return; }
    $('#setup-pin').value = ''; $('#setup-pin2').value = '';
    showApp();
    if (res.migrated) toast('Moved ' + res.migrated + ' item' + (res.migrated === 1 ? '' : 's') + ' from the old unencrypted library into the vault.');
  }
  async function onUnlock() {
    $('#unlock-err').hidden = true;
    $('#unlock-btn').disabled = true;
    const res = await unlockWithPin($('#unlock-pin').value);
    if (res.error) {
      if (res.delay) await new Promise((r) => setTimeout(r, res.delay));
      $('#unlock-btn').disabled = false;
      $('#unlock-err').hidden = false;
      $('#unlock-err').textContent = res.error;
      return;
    }
    $('#unlock-pin').value = '';
    $('#unlock-btn').disabled = false;
    showApp();
  }
  async function confirmErase(fromUnlock) {
    const c1 = await showModal({
      title: 'Erase the vault on this device?',
      body: 'This deletes the encrypted vault on this phone. A backup file is not deleted. This cannot be undone on this device.',
      confirm: 'Continue', cancel: 'Cancel', danger: true
    });
    if (!c1.ok) return;
    const c2 = await showModal({
      title: 'Confirm again',
      body: 'Erase the vault on this device? You will need a backup and its PIN to get the cards back.',
      confirm: 'Yes, erase it', cancel: 'Cancel', danger: true
    });
    if (!c2.ok) return;
    await eraseVault();
    showGate();
    toast('The vault on this device has been erased.');
  }
  async function pickAndImport(mergeIfOpen) {
    const file = await new Promise((resolve) => {
      const input = $('#backup-file');
      const done = (e) => { input.removeEventListener('change', done); resolve((input.files && input.files[0]) || null); input.value = ''; };
      input.addEventListener('change', done);
      input.click();
    });
    if (!file) return;
    const text = await file.text();
    const modal = await showModal({
      title: 'PIN for this backup',
      body: 'Enter the PIN that was used to encrypt this backup file.',
      fields: '<label for="modal-pin">Backup PIN</label><input id="modal-pin" type="password" inputmode="numeric" autocomplete="current-password">',
      confirm: 'Import', cancel: 'Cancel'
    });
    if (!modal.ok) return;
    const pin = modal.values && modal.values.pin;
    let replace = true;
    if (unlocked && mergeIfOpen) {
      const choice = await showModal({
        title: 'Add to the current vault?',
        body: 'Merge the backup into the vault already on this device, or replace the vault with the backup?',
        confirm: 'Merge', cancel: 'Replace'
      });
      replace = !choice.ok;
    }
    const res = await importBackup(text, pin, { replace });
    if (res.error) {
      if (res.delay) await new Promise((r) => setTimeout(r, res.delay));
      toast(res.error);
      return;
    }
    showApp();
    renderCards();
    toast(res.merged ? ('Added ' + res.added + ' card' + (res.added === 1 ? '' : 's') + ' from the backup.') : 'Backup imported.');
  }
  async function onExport() {
    const res = await exportBackup();
    if (res.error) { toast(res.error); return; }
    const blob = new Blob([res.json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'card-vault-backup.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Encrypted backup saved.');
  }
  async function onChangePin() {
    const modal = await showModal({
      title: 'Change PIN',
      body: 'Enter your current PIN, then a new one twice.',
      fields: '<label for="modal-current">Current PIN</label><input id="modal-current" type="password" inputmode="numeric" autocomplete="current-password">' +
        '<label for="modal-next">New PIN</label><input id="modal-next" type="password" inputmode="numeric" autocomplete="new-password">' +
        '<label for="modal-next2">New PIN again</label><input id="modal-next2" type="password" inputmode="numeric" autocomplete="new-password">',
      confirm: 'Change PIN', cancel: 'Cancel'
    });
    if (!modal.ok) return;
    const res = await changePin(modal.values.current, modal.values.next, modal.values.next2);
    toast(res.error || 'PIN changed.');
  }

  function wire() {
    $('#setup-btn').addEventListener('click', onSetup);
    $('#unlock-btn').addEventListener('click', onUnlock);
    $('#unlock-pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') onUnlock(); });
    $('#setup-pin2').addEventListener('keydown', (e) => { if (e.key === 'Enter') onSetup(); });
    $('#unlock-import-btn').addEventListener('click', () => pickAndImport(false));
    $('#unlock-erase-btn').addEventListener('click', () => confirmErase(true));
    $('#lock-now-btn').addEventListener('click', () => lock({ reason: 'manual' }));
    $('#settings-btn').addEventListener('click', () => showTab('settings'));
    $$('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
    $('#add-scan-btn').addEventListener('click', beginScanForSave);
    $('#add-manual-btn').addEventListener('click', () => openEditor({ type: 'key-card', readable: false, tech: 'unknown', records: [], photos: {}, source: 'manual' }, 'Add a card this phone cannot read, or anything you want to keep for reference. This will not open any door.'));
    $('#check-btn').addEventListener('click', beginCheck);
    $('#write-kind').addEventListener('change', () => {
      const v = $('#write-kind').value;
      $('#fields-text').hidden = v !== 'text';
      $('#fields-url').hidden = v !== 'url';
      $('#fields-contact').hidden = v !== 'contact';
      $('#fields-wifi').hidden = v !== 'wifi';
    });
    $('#wifi-sec').addEventListener('change', () => {
      const open = $('#wifi-sec').value === 'open';
      $('#wifi-pass').disabled = open;
      if (open) $('#wifi-pass').value = '';
    });
    $('#write-btn').addEventListener('click', onWrite);
    $('#export-btn').addEventListener('click', onExport);
    $('#import-btn').addEventListener('click', () => pickAndImport(true));
    $('#change-pin-btn').addEventListener('click', onChangePin);
    $('#settings-erase-btn').addEventListener('click', () => confirmErase(false));
    $('#idle-mins').addEventListener('change', () => { setIdleMs(Number($('#idle-mins').value)); toast('Auto-lock updated.'); });
    $('#photo-front-btn').addEventListener('click', () => $('#photo-front').click());
    $('#photo-back-btn').addEventListener('click', () => $('#photo-back').click());
    $('#photo-front').addEventListener('change', () => { onPhoto('front', $('#photo-front').files && $('#photo-front').files[0]); $('#photo-front').value = ''; });
    $('#photo-back').addEventListener('change', () => { onPhoto('back', $('#photo-back').files && $('#photo-back').files[0]); $('#photo-back').value = ''; });
    $('#photo-front-clear').addEventListener('click', () => { editorPhotos.front = ''; setPhotoPreview('front', ''); });
    $('#photo-back-clear').addEventListener('click', () => { editorPhotos.back = ''; setPhotoPreview('back', ''); });
    $('#editor-cancel').addEventListener('click', () => showTab('cards'));
    $('#editor-save').addEventListener('click', async () => {
      $('#editor-err').hidden = true;
      const draft = Object.assign({}, editorDraft, {
        name: $('#card-name').value,
        type: $('#card-type').value,
        notes: $('#card-notes').value,
        photos: { front: editorPhotos.front || '', back: editorPhotos.back || '' }
      });
      const res = await saveCard(draft);
      if (res.error) { $('#editor-err').hidden = false; $('#editor-err').textContent = res.error; return; }
      renderCards();
      showTab('cards');
      toast('Saved in the vault on this device.');
    });
    $('#cards-list').addEventListener('click', async (ev) => {
      const btn = ev.target.closest('button[data-act]');
      if (!btn) return;
      const id = ev.target.closest('.card-item').dataset.id;
      const card = listCards().find((c) => c.id === id);
      if (!card) return;
      if (btn.dataset.act === 'view') {
        const detail = ev.target.closest('.card-item').querySelector('.lib-detail');
        const open = detail.hidden;
        detail.hidden = !open;
        if (open) {
          const notes = card.notes ? '<p>' + escapeHtml(card.notes) + '</p>' : '';
          detail.innerHTML = notes + renderRecords(card.records || [], card.serialNumber || '', card.tech || '');
        }
        return;
      }
      if (btn.dataset.act === 'edit') { openEditor(card); return; }
      if (btn.dataset.act === 'delete') {
        const c = await showModal({ title: 'Delete this card?', body: 'Remove “' + card.name + '” from the vault on this device?', confirm: 'Delete', cancel: 'Cancel', danger: true });
        if (c.ok) { await deleteCard(id); renderCards(); toast('Deleted.'); }
      }
    });
    ['pointerdown', 'keydown', 'touchstart', 'click'].forEach((ev) => document.addEventListener(ev, bumpActivity, { passive: true }));
  }

  function boot() {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
    wire();
    if (hasVault()) showGate();
    else showGate();
  }

  window.NFCTags = {
    version: VERSION,
    capability, decodeRecord, buildWrite, encodeWifi, encodeVcard, decodeWifi, normaliseUrl,
    hasVault, setupPin, unlockWithPin, lock, changePin, exportBackup, importBackup, eraseVault,
    listCards, saveCard, deleteCard, matchCards, persist, setIdleMs,
    storedToWriteRecords, recordFingerprint, normSerial,
    showTab, renderCards, openEditor, showApp, showGate, showCheckMatch,
    isUnlocked: () => unlocked,
    getIdleMs: () => idleMs,
    simulateReadingForSave(reading) {
      openEditor({
        name: (reading.records && reading.records[0] && reading.records[0].summary) || 'NFC tag',
        type: 'nfc-sticker', readable: true, serialNumber: reading.serialNumber || '',
        tech: 'NDEF', records: reading.records || [], photos: {}, source: 'read'
      }, 'This is an ordinary NFC tag this app can read.');
    },
    simulateUnreadForSave() {
      openEditor({ name: '', type: 'key-card', readable: false, serialNumber: '', tech: 'detected-unread', records: [], photos: {}, source: 'unread' },
        'This card was found, but this app cannot read it. You can still save a name, type, notes and photos for your own reference. This will not open any door.');
    },
    simulateCheck(reading) { showCheckMatch(reading); },
    simulateCheckUnread() {
      $('#check-result').hidden = false;
      $('#check-result').innerHTML = renderVerdict({
        level: 'warn', title: 'This card cannot be matched automatically',
        body: 'The phone noticed a tag, but Chrome could not read it as NDEF, so it cannot be compared with a serial number or records in your vault.'
      });
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
