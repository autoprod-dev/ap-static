/* Autoprod Hub v0.8.0 — Settings › Backup: export / import (with preview + confirm), persistent-storage
   status, last-backup reminder, and automatic snapshots in IndexedDB (undo a bad import or delete).
   Everything stays in this browser. There is no cloud sync. */
(function () {
  'use strict';
  const HS = window.HubStore;
  const A = window.HubApp;
  if (!HS || !A) return;
  const esc = A.esc;
  const DATA = HS.DATA_STORES; // square, social, crm, work, ux
  const KEEP = 5;
  const REMIND_DAYS = 7;
  const FORMAT = 'autoprod-hub-backup';

  const pad = (n) => String(n).padStart(2, '0');
  const dmyFile = (d) => { d = d || new Date(); const s = window.HubCRM ? window.HubCRM.sydneyToday(d) : d.toISOString().slice(0, 10); const [y, m, dd] = s.split('-'); return `${dd}-${m}-${y}`; };
  const dmy = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const bizName = (id) => ((A.BUSINESSES.find((b) => b.id === id) || {}).name) || id;
  const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /* ---------- collect / describe ---------- */
  function collect(scope) {
    const stores = HS.readStores();
    if (scope && scope !== 'all') {
      const out = {};
      DATA.forEach((n) => { out[n] = {}; if (stores[n] && stores[n][scope] != null) out[n][scope] = stores[n][scope]; });
      return out;
    }
    return stores;
  }
  function describe(stores) {
    const ids = new Set();
    DATA.forEach((n) => Object.keys(stores[n] || {}).forEach((id) => ids.add(id)));
    const rows = [];
    ids.forEach((id) => {
      const sq = (stores.square || {})[id] || {}, so = (stores.social || {})[id] || {}, cr = (stores.crm || {})[id] || {}, wk = (stores.work || {})[id] || {};
      const items = (wk.boards || []).reduce((a, b) => a + (b.items || []).length, 0);
      rows.push({
        id, name: bizName(id),
        contacts: (sq.customers || []).length, products: (sq.products || []).length, sales: (sq.sales || []).length,
        leads: (cr.leads || []).length, followups: (cr.tasks || []).length,
        boards: (wk.boards || []).length, items, bookings: (wk.bookings || []).length,
        socialPosts: (so.posts || []).length, socialDaily: (so.daily || []).length, messages: (so.engagement || []).length,
      });
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }
  const totalOf = (rows) => rows.reduce((a, r) => a + r.contacts + r.products + r.sales + r.leads + r.followups + r.items + r.bookings + r.socialPosts + r.socialDaily + r.messages, 0);

  /* ---------- IndexedDB snapshots ---------- */
  const DB = 'aphub-snapshots', STORE = 'snapshots';
  function openDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB not available')); return; }
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' }); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function tx(db, mode) { return db.transaction(STORE, mode).objectStore(STORE); }
  const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function listSnapshots() {
    try {
      const db = await openDb();
      const all = await reqP(tx(db, 'readonly').getAll());
      db.close();
      return (all || []).sort((a, b) => (a.at < b.at ? 1 : -1));
    } catch (e) { return []; }
  }
  async function saveSnapshot(reason) {
    try {
      const db = await openDb();
      const snap = { id: 'snap_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), reason: reason || 'Automatic snapshot', stores: HS.readStores() };
      await reqP(tx(db, 'readwrite').put(snap));
      const all = (await reqP(tx(db, 'readonly').getAll())).sort((a, b) => (a.at < b.at ? 1 : -1));
      const unpinned = all.filter((x) => !x.pinned);
      for (const old of unpinned.slice(KEEP)) await reqP(tx(db, 'readwrite').delete(old.id));
      db.close();
      return snap;
    } catch (e) { return null; }
  }
  async function getSnapshot(id) {
    const db = await openDb();
    const s = await reqP(tx(db, 'readonly').get(id));
    db.close();
    return s;
  }

  /* ---------- last backup ---------- */
  const todayIso = () => (window.HubCRM ? window.HubCRM.sydneyToday() : new Date().toISOString().slice(0, 10));
  function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
  function firstSeen() {
    let f = HS.getRaw('first_seen');
    if (!f) { f = todayIso(); HS.setRaw('first_seen', f); }
    return f;
  }
  function backupAge() {
    const last = HS.getRaw('last_backup');
    const base = last ? last.slice(0, 10) : firstSeen();
    return { last, days: Math.max(0, daysBetween(base, todayIso())) };
  }
  function markBackedUp() { HS.setRaw('last_backup', todayIso()); }

  /* ---------- persistent storage ---------- */
  const persistState = { supported: !!(navigator.storage && navigator.storage.persist), persisted: null };
  async function refreshPersist(request) {
    if (!persistState.supported) return persistState;
    try {
      persistState.persisted = request ? await navigator.storage.persist() : await navigator.storage.persisted();
      if (request && !persistState.persisted && navigator.storage.persisted) persistState.persisted = await navigator.storage.persisted();
    } catch (e) { persistState.persisted = null; }
    return persistState;
  }

  /* ---------- export ---------- */
  function download(name, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  }
  function exportData(scope) {
    const stores = collect(scope);
    const payload = { format: FORMAT, appVersion: '0.10.0', exportedAt: new Date().toISOString(), scope: scope || 'all', scopeName: scope && scope !== 'all' ? bizName(scope) : 'All businesses', stores };
    const name = `autoprod-hub-backup-${scope && scope !== 'all' ? slug(bizName(scope)) + '-' : ''}${dmyFile()}.json`;
    download(name, JSON.stringify(payload, null, 2));
    markBackedUp();
    saveSnapshot('Before export ' + dmyFile());
    return name;
  }

  /* ---------- import ---------- */
  const ui = { exportScope: 'all', pending: null, pendingSnap: null, error: '', done: '' };
  function parseBackup(text) {
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('That file is not valid JSON.'); }
    if (!j || j.format !== FORMAT || !j.stores || typeof j.stores !== 'object') throw new Error('That file is not an Autoprod Hub backup.');
    const stores = {};
    DATA.forEach((n) => { stores[n] = (j.stores[n] && typeof j.stores[n] === 'object') ? j.stores[n] : {}; });
    return { meta: { exportedAt: j.exportedAt || '', scope: j.scope || 'all', scopeName: j.scopeName || '', appVersion: j.appVersion || '' }, stores };
  }
  function applyStores(incoming, scope) {
    // scope: 'all' replaces every business in the file's scope; a biz id replaces only that business
    const current = HS.readStores();
    if (!scope || scope === 'all') {
      DATA.forEach((n) => {
        if (ui.pending && ui.pending.meta.scope && ui.pending.meta.scope !== 'all') {
          // file only holds one business: merge that business, keep others
          const only = ui.pending.meta.scope;
          current[n] = current[n] || {};
          if (incoming[n] && incoming[n][only] != null) current[n][only] = incoming[n][only];
        } else {
          current[n] = Object.assign({}, incoming[n] || {});
        }
      });
    } else {
      DATA.forEach((n) => {
        current[n] = current[n] || {};
        if (incoming[n] && incoming[n][scope] != null) current[n][scope] = incoming[n][scope];
        else delete current[n][scope];
      });
    }
    HS.writeStores(current);
  }

  /* Retired sample business (Prepline) that still holds records he created: kept in storage, not in the switcher. */
  function retiredNote() {
    const stores = HS.readStores();
    const ids = new Set();
    DATA.forEach((n) => Object.keys(stores[n] || {}).forEach((id) => ids.add(id)));
    const live = new Set(A.BUSINESSES.map((b) => b.id));
    const extra = [...ids].filter((id) => !live.has(id) && (HS.RETIRED_BIZ_IDS || []).includes(id));
    if (!extra.length) return '';
    return `<p class="note small" id="bkp-retired">Records you created in a retired sample business were kept and are included in full backups and snapshots, even though that business is no longer in the business switcher.</p>`;
  }

  /* ---------- UI ---------- */
  function rowsTable(rows, caption) {
    if (!rows.length) return `<p class="small muted">${esc(caption)}: nothing stored yet.</p>`;
    return `<div class="table-wrap"><table class="data bkp-table"><thead><tr><th>Business</th><th class="num">Contacts</th><th class="num">Leads</th><th class="num">Follow-ups</th><th class="num">Board items</th><th class="num">Bookings</th><th class="num">Sales</th><th class="num">Social rows</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${r.contacts + r.products}</td><td class="num">${r.leads}</td><td class="num">${r.followups}</td><td class="num">${r.items}</td><td class="num">${r.bookings}</td><td class="num">${r.sales}</td><td class="num">${r.socialPosts + r.socialDaily + r.messages}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  function persistText() {
    if (!persistState.supported) return '<span class="pill amber">Not supported by this browser</span>';
    if (persistState.persisted === true) return '<span class="pill green" id="bkp-persist-status">On — the browser will not clear Hub data automatically</span>';
    if (persistState.persisted === false) return '<span class="pill amber" id="bkp-persist-status">Off — the browser may clear data if the device runs low on space</span>';
    return '<span class="pill" id="bkp-persist-status">Checking…</span>';
  }
  let snaps = [];
  function panel() {
    const age = backupAge();
    const opts = [['all', 'All businesses']].concat(A.BUSINESSES.map((b) => [b.id, b.name]));
    const sel = (cur) => opts.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const p = ui.pending;
    return `
      <div class="card bkp-card" id="bkp-panel">
        <h3 class="card-title">Backup</h3>
        <p class="small muted">Your Hub data is kept only in this browser on this device. There is no cloud sync. Export a backup regularly and keep the file somewhere safe (for example a cloud drive or email to yourself).</p>
        <div class="bkp-row">
          <label class="small">Export <select id="bkp-export-scope" aria-label="What to export">${sel(ui.exportScope)}</select></label>
          <button type="button" class="btn primary" id="bkp-export" data-bk="export">Export backup (JSON)</button>
        </div>
        <p class="small" id="bkp-last">${age.last ? `Last backup: <strong>${esc(dmy(age.last))}</strong> (${age.days === 0 ? 'today' : age.days + ' day' + (age.days === 1 ? '' : 's') + ' ago'})` : 'No backup exported yet.'}</p>
        <hr class="bkp-hr">
        <div class="bkp-row">
          <label class="small">Import / restore from a backup file <input type="file" id="bkp-file" accept=".json,application/json"></label>
        </div>
        ${ui.error ? `<p class="note warn" role="alert" id="bkp-error">${esc(ui.error)}</p>` : ''}
        ${ui.done ? `<p class="note" role="status" id="bkp-done">${esc(ui.done)}</p>` : ''}
        ${p ? `<div class="card bkp-preview" id="bkp-preview">
          <h4>Preview: ${esc(p.fileName)}</h4>
          <p class="small muted">Backup from ${esc(dmy(p.meta.exportedAt)) || 'unknown date'} · ${esc(p.meta.scopeName || 'All businesses')} · Hub ${esc(p.meta.appVersion || '?')}</p>
          ${rowsTable(describe(p.stores), 'Backup file')}
          <div class="bkp-row">
            <label class="small">Restore <select id="bkp-import-scope" aria-label="What to restore">${sel(p.scope)}</select></label>
          </div>
          <p class="small">Restoring replaces the stored data for ${p.scope === 'all' ? (p.meta.scope && p.meta.scope !== 'all' ? esc(bizName(p.meta.scope)) : 'every business in the file') : '<strong>' + esc(bizName(p.scope)) + '</strong>'} with what is in the file. A snapshot of your current data is saved first, so you can undo.</p>
          <div class="row-btns"><button type="button" class="btn primary" data-bk="import-confirm" id="bkp-import-confirm">Restore this backup</button><button type="button" class="btn ghost" data-bk="import-cancel">Cancel</button></div>
        </div>` : ''}
        <hr class="bkp-hr">
        <h4>Storage protection</h4>
        <p class="small">Persistent storage: ${persistText()}</p>
        <hr class="bkp-hr">
        ${retiredNote()}
        <h4>Automatic snapshots <span class="muted small">(last ${KEEP}, kept in this browser)</span></h4>
        <p class="small muted">The Hub saves a snapshot before every restore, before resets, and once a day. Restore one to undo a bad import or an accidental delete.</p>
        <div class="row-btns"><button type="button" class="btn" data-bk="snap-now" id="bkp-snap-now">Save a snapshot now</button></div>
        ${snaps.length ? `<ul class="bkp-snaps" id="bkp-snaps">${snaps.map((s) => `<li><span>${esc(snapshotWhen(s.at))} · ${esc(s.reason)} · ${totalOf(describe(s.stores))} records</span> <button type="button" class="btn sm ghost" data-bk="snap-restore" data-id="${esc(s.id)}">Restore</button></li>`).join('')}</ul>` : '<p class="small muted" id="bkp-snaps-empty">No snapshots yet.</p>'}
        ${ui.pendingSnap ? `<div class="card warn-card" id="bkp-snap-confirm"><p>Replace current data with the snapshot from <strong>${esc(snapshotWhen(ui.pendingSnap.at))}</strong>? Your current data is snapshotted first.</p><div class="row-btns"><button type="button" class="btn primary" data-bk="snap-restore-yes">Restore snapshot</button><button type="button" class="btn ghost" data-bk="snap-restore-cancel">Cancel</button></div></div>` : ''}
      </div>`;
  }
  function snapshotWhen(iso) {
    try {
      const d = new Date(iso);
      const s = window.HubCRM.sydneyNow(d);
      return dmy(s) + ' ' + s.slice(11, 16);
    } catch (e) { return iso; }
  }

  function reminder() {
    if (!HS.live) return '';
    const age = backupAge();
    if (HS.getRaw('backup_snooze') === todayIso()) return '';
    if (age.days < REMIND_DAYS) return '';
    const text = age.last ? `Your last backup was ${age.days} days ago.` : `You haven’t exported a backup yet (${age.days} days of use).`;
    return `<div class="note bkp-remind" id="bkp-remind" role="status"><span>${esc(text)} Data lives only in this browser — export a backup to keep it safe.</span>
      <span class="row-btns"><button type="button" class="btn sm primary" data-bk="export-all">Back up now</button><button type="button" class="btn sm ghost" data-bk="snooze">Remind me tomorrow</button></span></div>`;
  }

  /* ---------- events ---------- */
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest && e.target.closest('[data-bk]');
    if (!btn) return;
    const act = btn.getAttribute('data-bk');
    if (act === 'export' || act === 'export-all') {
      const scope = act === 'export-all' ? 'all' : ui.exportScope;
      const name = exportData(scope);
      ui.done = 'Backup downloaded: ' + name; ui.error = '';
      A.render(); A.toast('Backup downloaded: ' + name);
    } else if (act === 'snooze') {
      HS.setRaw('backup_snooze', todayIso()); A.render();
    } else if (act === 'import-cancel') {
      ui.pending = null; A.render();
    } else if (act === 'import-confirm') {
      if (!ui.pending) return;
      await saveSnapshot('Before restore from ' + ui.pending.fileName);
      applyStores(ui.pending.stores, ui.pending.scope);
      if (HS.mergeBypau) HS.mergeBypau();
      if (HS.live && HS.liveCleanup) HS.liveCleanup(); // a test-link-era backup must not bring EXAMPLE data back
      ui.done = 'Backup restored. Reloading…'; ui.pending = null;
      A.toast('Backup restored');
      setTimeout(() => location.reload(), 400);
    } else if (act === 'snap-now') {
      const s = await saveSnapshot('Manual snapshot');
      A.toast(s ? 'Snapshot saved' : 'Could not save a snapshot in this browser');
      snaps = await listSnapshots(); A.render();
    } else if (act === 'snap-restore') {
      ui.pendingSnap = snaps.find((s) => s.id === btn.getAttribute('data-id')) || null; A.render();
    } else if (act === 'snap-restore-cancel') {
      ui.pendingSnap = null; A.render();
    } else if (act === 'snap-restore-yes') {
      if (!ui.pendingSnap) return;
      const target = ui.pendingSnap;
      await saveSnapshot('Before restoring a snapshot');
      HS.writeStores(target.stores);
      if (HS.mergeBypau) HS.mergeBypau();
      if (HS.live && HS.liveCleanup) HS.liveCleanup();
      ui.pendingSnap = null;
      A.toast('Snapshot restored');
      setTimeout(() => location.reload(), 400);
    }
  });
  document.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.id === 'bkp-export-scope') { ui.exportScope = el.value; }
    if (el.id === 'bkp-import-scope' && ui.pending) { ui.pending.scope = el.value; A.render(); }
    if (el.id === 'bkp-file') {
      const f = el.files && el.files[0]; if (!f) return;
      try {
        const parsed = parseBackup(await f.text());
        ui.pending = { fileName: f.name, meta: parsed.meta, stores: parsed.stores, scope: parsed.meta.scope && parsed.meta.scope !== 'all' ? parsed.meta.scope : 'all' };
        ui.error = ''; ui.done = '';
      } catch (err) { ui.pending = null; ui.error = err.message; }
      A.render();
    }
  });
  // snapshot before destructive resets (capture phase, before the app handles the click)
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-action="sq-reset"], [data-crm="crm-reset-go"], [data-wk="reset-yes"], [data-wk="board-del-yes"], [data-crm="contact-delete"], [data-crm="lead-delete"]');
    if (b) saveSnapshot('Before ' + (b.textContent || 'a delete').trim().slice(0, 40));
  }, true);

  /* ---------- startup ---------- */
  // backup.js loads after app.js's first render, so re-render once to show the reminder / panel
  setTimeout(() => { if (A.state.view === 'dashboard' || A.state.view === 'account') A.render(); }, 0);
  refreshPersist(true).then(() => { if (A.state.view === 'account') A.render(); });
  listSnapshots().then(async (list) => {
    snaps = list;
    // v0.8.0: keep the copy of test-link-era data taken just before the live clean-up, as a restorable snapshot
    const pre = HS.preclean && HS.preclean();
    if (pre && pre.stores) {
      try {
        const db = await openDb();
        await reqP(tx(db, 'readwrite').put({ id: 'snap_preclean_v080', at: pre.at, reason: 'Before the v0.8.0 live clean-up (test-link data, including sample records)', stores: pre.stores, pinned: true }));
        db.close();
        HS.clearPreclean();
        snaps = await listSnapshots();
      } catch (e) { /* leave the copy in localStorage for next time */ }
    }
    const last = list[0];
    const stale = !last || daysBetween((window.HubCRM ? window.HubCRM.sydneyNow(new Date(last.at)) : last.at).slice(0, 10), todayIso()) >= 1;
    if (stale) { await saveSnapshot('Daily snapshot'); snaps = await listSnapshots(); }
    if (A.state.view === 'account') A.render();
  });

  window.HubBackup = { panel, reminder, exportData, parseBackup, saveSnapshot, listSnapshots, backupAge, persistState, refreshPersist, describe, collect, ui };
})();
