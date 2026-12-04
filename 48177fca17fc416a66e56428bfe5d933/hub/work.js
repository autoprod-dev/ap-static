/* Autoprod Hub v0.6.0 — work management (Monday.com-style boards), tasks and bookings logic.
   Pure functions (no DOM), unit-tested in tests/work.unit.js. Data lives per business in browser localStorage
   (key autoprod_hub_work_v1, handled by work-ui.js). Times are Sydney wall-clock strings "YYYY-MM-DDTHH:MM".
   Nothing is sent, published or synced; no tokens are requested or stored. */
(function (root) {
  'use strict';
  const C = root.HubCRM || (typeof require !== 'undefined' ? require('./crm.js') : null);
  const TZ = 'Australia/Sydney';
  const newId = C.newId, clone = C.clone, lc = C.lc, hash = C.hash;

  /* ---------- Sydney dates ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  /* "YYYY-MM-DDTHH:MM" wall clock -> minutes (calendar arithmetic, no timezone; used for overlaps and durations) */
  function toMin(at) {
    const m = String(at || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) / 60000;
  }
  function fromMin(min) {
    const d = new Date(min * 60000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  const addMinutes = (at, n) => fromMin(toMin(at) + n);
  const hhmmToMin = (s) => { const m = String(s || '').match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : NaN; };
  const minToHhmm = (n) => pad(Math.floor(n / 60)) + ':' + pad(n % 60);
  /* ISO weekday 1 (Mon) .. 7 (Sun) of a calendar date */
  const isoDow = (ymd) => { const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number); return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1; };
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const startOfWeek = (ymd) => C.addDays(String(ymd).slice(0, 10), 1 - isoDow(ymd)); // Monday
  /* UTC instant of a Sydney wall-clock time; null if that time does not exist (daylight-saving gap) */
  function sydneyToUtc(at) {
    const want = String(at).slice(0, 16);
    const guess = toMin(want) * 60000;
    for (const off of [-11, -10]) { // AEDT +11, AEST +10
      const d = new Date(guess + off * 3600000);
      if (C.sydneyNow(d) === want) return d;
    }
    return null;
  }
  const isRealSydneyTime = (at) => !!sydneyToUtc(at);
  /* Date-only or date-time due value -> comparable "YYYY-MM-DDTHH:MM" (date-only = end of that day) */
  const dueAt = (v) => { v = String(v || ''); return !v ? '' : v.length === 10 ? v + 'T23:59' : v.slice(0, 16); };
  function dueBucket(due, now) {
    if (!due) return 'none';
    now = now || C.sydneyNow();
    const d = dueAt(due);
    if (d.slice(0, 10) === now.slice(0, 10)) return d < now && due.length > 10 ? 'overdue' : 'today';
    return d < now ? 'overdue' : 'upcoming';
  }

  /* ---------- boards ---------- */
  const COL_TYPES = [['status', 'Status'], ['person', 'Person'], ['date', 'Date'], ['number', 'Number'], ['text', 'Text'], ['tags', 'Tags']];
  /* Autoprod palette (original; every colour keeps white label text at WCAG AA, see textOn) */
  const PALETTE = ['#64748b', '#b45309', '#047857', '#be123c', '#1d4ed8', '#6d28d9', '#c2410c', '#0f766e', '#4d7c0f', '#be185d'];
  const defaultLabels = () => [
    { id: 'lb_todo', name: 'Not started', color: '#64748b' },
    { id: 'lb_doing', name: 'Working on it', color: '#b45309' },
    { id: 'lb_stuck', name: 'Stuck', color: '#be123c' },
    { id: 'lb_done', name: 'Done', color: '#047857', done: true },
  ];
  /* WCAG relative luminance / contrast, and the more readable text colour (white or near-black) for a fill */
  function luminance(hex) {
    const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i); if (!m) return 0;
    return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  }
  const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const textOn = (hex) => (contrast(hex, '#ffffff') >= contrast(hex, '#111827') ? '#ffffff' : '#111827');
  const cleanName = (n, max) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, max || 80);

  function emptyWork() {
    return { v: 1, me: '', people: [], boards: [], bookingTypes: [], staff: [], bookings: [], seeded: false };
  }
  function normaliseWork(w) {
    const e = emptyWork();
    w = Object.assign(e, w || {});
    ['people', 'boards', 'bookingTypes', 'staff', 'bookings'].forEach((k) => { if (!Array.isArray(w[k])) w[k] = []; });
    w.boards.forEach((b, i) => {
      ['columns', 'groups', 'items'].forEach((k) => { if (!Array.isArray(b[k])) b[k] = []; }); b.items.forEach(normItem);
      if (!/^#[0-9a-f]{6}$/i.test(b.color || '')) b.color = PALETTE[(i + 5) % PALETTE.length];
    });
    return w;
  }
  function normItem(it) {
    it.values = it.values || {};
    ['subtasks', 'checklist', 'comments', 'activity'].forEach((k) => { if (!Array.isArray(it[k])) it[k] = []; });
    it.contactId = it.contactId || ''; it.leadId = it.leadId || '';
    return it;
  }
  const boardById = (w, id) => w.boards.find((b) => b.id === id);
  const colById = (b, id) => b.columns.find((c) => c.id === id);
  const firstCol = (b, type) => b.columns.find((c) => c.type === type);
  const itemById = (b, id) => b.items.find((i) => i.id === id);
  function findItem(w, itemId) {
    for (const b of w.boards) { const it = itemById(b, itemId); if (it) return { board: b, item: it }; }
    return null;
  }
  const by = (w) => w.me || 'You';
  function log(w, it, text) { it.activity.push({ id: newId('ac_'), at: C.sydneyNow(), by: by(w), text }); }
  function addPerson(w, name) { name = cleanName(name, 40); if (name && !w.people.includes(name)) w.people.push(name); return name; }

  function addBoard(w, name, opts) {
    name = cleanName(name, 60);
    if (!name) return { error: 'Give the board a name.' };
    opts = opts || {};
    const b = {
      id: opts.id || newId('bd_'), name, example: !!opts.example, createdAt: C.sydneyNow(),
      color: /^#[0-9a-f]{6}$/i.test(opts.color || '') ? opts.color : PALETTE[(w.boards.length + 5) % PALETTE.length],
      columns: opts.columns || [
        { id: 'c_status', type: 'status', title: 'Status', labels: defaultLabels() },
        { id: 'c_owner', type: 'person', title: 'Owner' },
        { id: 'c_due', type: 'date', title: 'Due date' },
        { id: 'c_num', type: 'number', title: 'Budget (A$)' },
        { id: 'c_text', type: 'text', title: 'Notes' },
        { id: 'c_tags', type: 'tags', title: 'Tags' },
      ],
      groups: [], items: [],
    };
    w.boards.push(b);
    if (!opts.noGroup) addGroup(b, 'To do');
    return { board: b };
  }
  function setBoardColor(w, id, color) { const b = boardById(w, id); if (!b || !/^#[0-9a-f]{6}$/i.test(color || '')) return false; b.color = color.toLowerCase(); return true; }
  function renameBoard(w, id, name) { const b = boardById(w, id); name = cleanName(name, 60); if (!b || !name) return { error: 'Board names cannot be blank.' }; b.name = name; return { board: b }; }
  function deleteBoard(w, id) { const n = w.boards.length; w.boards = w.boards.filter((b) => b.id !== id); return w.boards.length !== n; }

  function addGroup(b, name, color) {
    name = cleanName(name, 60);
    if (!name) return { error: 'Give the group a name.' };
    const g = { id: newId('gr_'), name, color: color || PALETTE[(b.groups.length + 4) % PALETTE.length] };
    b.groups.push(g); return { group: g };
  }
  function renameGroup(b, id, name) { const g = b.groups.find((x) => x.id === id); name = cleanName(name, 60); if (!g || !name) return { error: 'Group names cannot be blank.' }; g.name = name; return { group: g }; }
  /* Delete a group; its items move to targetId (or are deleted when targetId is '__delete'). */
  function deleteGroup(b, id, targetId) {
    if (b.groups.length <= 1) return { error: 'A board needs at least one group.' };
    const items = b.items.filter((i) => i.groupId === id);
    if (items.length) {
      if (targetId === '__delete') b.items = b.items.filter((i) => i.groupId !== id);
      else if (b.groups.some((g) => g.id === targetId && g.id !== id)) items.forEach((i) => { i.groupId = targetId; });
      else return { error: 'Choose where the ' + items.length + ' item' + (items.length === 1 ? '' : 's') + ' should go.' };
    }
    b.groups = b.groups.filter((g) => g.id !== id);
    return { moved: items.length };
  }
  /* Move a group to index `to` (0-based) */
  function moveGroup(b, id, to) {
    const i = b.groups.findIndex((g) => g.id === id);
    if (i < 0) return false;
    to = Math.max(0, Math.min(b.groups.length - 1, to));
    if (to === i) return false;
    const [g] = b.groups.splice(i, 1); b.groups.splice(to, 0, g); return true;
  }

  function addItem(w, b, f) {
    const name = cleanName(f.name, 120);
    if (!name) return { error: 'Give the item a name.' };
    const groupId = b.groups.some((g) => g.id === f.groupId) ? f.groupId : (b.groups[0] || {}).id;
    if (!groupId) return { error: 'Add a group first.' };
    const it = normItem({ id: f.id || newId('it_'), groupId, name, values: Object.assign({}, f.values || {}), contactId: f.contactId || '', leadId: f.leadId || '', example: !!f.example, createdAt: f.at || C.sydneyNow() });
    // new items go to the end of their group
    const lastIdx = b.items.map((x) => x.groupId).lastIndexOf(groupId);
    b.items.splice(lastIdx < 0 ? b.items.length : lastIdx + 1, 0, it);
    if (!f.silent) log(w, it, 'Created in “' + b.groups.find((g) => g.id === groupId).name + '”');
    const pc = firstCol(b, 'person'); if (pc && it.values[pc.id]) addPerson(w, it.values[pc.id]);
    return { item: it };
  }
  function deleteItem(b, id) { const n = b.items.length; b.items = b.items.filter((i) => i.id !== id); return b.items.length !== n; }
  const groupItems = (b, gid) => b.items.filter((i) => i.groupId === gid);

  /* Display text for a cell value */
  function cellText(b, col, v) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
    if (col.type === 'status') { const l = (col.labels || []).find((x) => x.id === v); return l ? l.name : ''; }
    if (col.type === 'tags') return (Array.isArray(v) ? v : [v]).join(', ');
    if (col.type === 'date') return C.fmtAt(v);
    if (col.type === 'number') return Number(v).toLocaleString('en-AU', { maximumFractionDigits: 2 });
    return String(v);
  }
  /* Parse an edit from the UI into the stored value for that column type */
  function parseValue(col, raw) {
    if (col.type === 'number') { if (raw === '' || raw == null) return ''; const n = parseFloat(String(raw).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : ''; }
    if (col.type === 'tags') return Array.from(new Set((Array.isArray(raw) ? raw : String(raw || '').split(',')).map((t) => cleanName(t, 30)).filter(Boolean)));
    if (col.type === 'date') { const p = C.parseDate(String(raw || '')); return p && p.ok ? p.iso : ''; }
    if (col.type === 'status') return (col.labels || []).some((l) => l.id === raw) ? raw : '';
    return cleanName(raw, col.type === 'text' ? 500 : 40);
  }
  function setValue(w, b, itemId, colId, raw) {
    const it = itemById(b, itemId), col = colById(b, colId);
    if (!it || !col) return { error: 'Not found.' };
    const before = cellText(b, col, it.values[colId]);
    const v = parseValue(col, raw);
    if (JSON.stringify(v) === JSON.stringify(it.values[colId] == null ? '' : it.values[colId])) return { changed: false };
    it.values[colId] = v;
    if (col.type === 'person' && v) addPerson(w, v);
    const after = cellText(b, col, v);
    log(w, it, col.title + ': ' + (before || '—') + ' → ' + (after || '—'));
    return { changed: true, item: it };
  }
  function renameItem(w, b, itemId, name) {
    const it = itemById(b, itemId); name = cleanName(name, 120);
    if (!it || !name) return { error: 'Item names cannot be blank.' };
    if (it.name === name) return { changed: false };
    log(w, it, 'Renamed “' + it.name + '” → “' + name + '”'); it.name = name; return { changed: true };
  }
  /* Move an item into group `groupId` at position `index` within that group (0-based; past the end = last). */
  function moveItem(w, b, itemId, groupId, index) {
    const it = itemById(b, itemId); if (!it) return false;
    const g = b.groups.find((x) => x.id === (groupId || it.groupId)); if (!g) return false;
    const fromGroup = it.groupId;
    const beforeOrder = b.items.map((x) => x.id).join();
    b.items.splice(b.items.indexOf(it), 1);
    it.groupId = g.id;
    const inG = b.items.filter((x) => x.groupId === g.id);
    index = Math.max(0, Math.min(inG.length, index == null ? inG.length : index));
    let at;
    if (!inG.length) { // place after the previous groups' items to keep the array roughly grouped
      const gi = b.groups.indexOf(g); at = b.items.length;
      for (let k = gi + 1; k < b.groups.length; k++) { const f = b.items.findIndex((x) => x.groupId === b.groups[k].id); if (f >= 0) { at = f; break; } }
    } else if (index >= inG.length) at = b.items.indexOf(inG[inG.length - 1]) + 1;
    else at = b.items.indexOf(inG[index]);
    b.items.splice(at, 0, it);
    if (b.items.map((x) => x.id).join() === beforeOrder && fromGroup === g.id) return false;
    if (fromGroup !== g.id) log(w, it, 'Moved to group “' + g.name + '”');
    return true;
  }
  /* Non-drag Move control: 'up' | 'down' | 'top' | 'bottom' | 'group:<id>' */
  function moveItemBy(w, b, itemId, how) {
    const it = itemById(b, itemId); if (!it) return false;
    const inG = groupItems(b, it.groupId), i = inG.indexOf(it);
    if (how === 'up') return i > 0 && moveItem(w, b, itemId, it.groupId, i - 1);
    if (how === 'down') return i < inG.length - 1 && moveItem(w, b, itemId, it.groupId, i + 1);
    if (how === 'top') return moveItem(w, b, itemId, it.groupId, 0);
    if (how === 'bottom') return moveItem(w, b, itemId, it.groupId, inG.length);
    if (String(how).startsWith('group:')) return moveItem(w, b, itemId, how.slice(6), 1e9);
    return false;
  }

  /* columns */
  function addColumn(b, type, title) {
    if (!COL_TYPES.some((t) => t[0] === type)) return { error: 'Unknown column type.' };
    title = cleanName(title, 40) || COL_TYPES.find((t) => t[0] === type)[1];
    const col = { id: newId('c_'), type, title };
    if (type === 'status') col.labels = defaultLabels();
    b.columns.push(col); return { column: col };
  }
  function renameColumn(b, id, title) { const c = colById(b, id); title = cleanName(title, 40); if (!c || !title) return { error: 'Column names cannot be blank.' }; c.title = title; return { column: c }; }
  function deleteColumn(b, id) { const n = b.columns.length; b.columns = b.columns.filter((c) => c.id !== id); b.items.forEach((i) => { delete i.values[id]; }); return b.columns.length !== n; }
  function moveColumn(b, id, dir) { const i = b.columns.findIndex((c) => c.id === id), j = i + dir; if (i < 0 || j < 0 || j >= b.columns.length) return false; const t = b.columns[i]; b.columns[i] = b.columns[j]; b.columns[j] = t; return true; }
  function addLabel(b, colId, name, color) {
    const c = colById(b, colId); name = cleanName(name, 30);
    if (!c || c.type !== 'status') return { error: 'Not a status column.' };
    if (!name) return { error: 'Give the label a name.' };
    if (c.labels.some((l) => lc(l.name) === lc(name))) return { error: 'That label already exists.' };
    const l = { id: newId('lb_'), name, color: /^#[0-9a-f]{6}$/i.test(color || '') ? color : PALETTE[c.labels.length % PALETTE.length] };
    c.labels.push(l); return { label: l };
  }
  function updateLabel(b, colId, labelId, patch) {
    const c = colById(b, colId), l = c && (c.labels || []).find((x) => x.id === labelId);
    if (!l) return { error: 'Label not found.' };
    if (patch.name != null) { const n = cleanName(patch.name, 30); if (!n) return { error: 'Label names cannot be blank.' }; if (c.labels.some((x) => x.id !== labelId && lc(x.name) === lc(n))) return { error: 'That label already exists.' }; l.name = n; }
    if (patch.color != null && /^#[0-9a-f]{6}$/i.test(patch.color)) l.color = patch.color;
    if (patch.done != null) l.done = !!patch.done;
    return { label: l };
  }
  function deleteLabel(b, colId, labelId) {
    const c = colById(b, colId); if (!c) return false;
    c.labels = (c.labels || []).filter((l) => l.id !== labelId);
    b.items.forEach((i) => { if (i.values[colId] === labelId) i.values[colId] = ''; });
    return true;
  }
  const labelOf = (b, colId, v) => { const c = colById(b, colId); return c && (c.labels || []).find((l) => l.id === v); };
  function isDone(b, it) {
    const sc = firstCol(b, 'status'); if (!sc) return false;
    const l = labelOf(b, sc.id, it.values[sc.id]); return !!(l && l.done);
  }

  /* ---------- filter / sort / search ---------- */
  /* f: { q, status: labelId|'' (first status column) , statusCol, person, tag, sortCol, sortDir } */
  function matchesFilter(b, it, f) {
    f = f || {};
    if (f.q) {
      const q = lc(f.q);
      const hay = [it.name].concat(b.columns.map((c) => cellText(b, c, it.values[c.id]))).concat(it.subtasks.map((s) => s.name)).join(' ').toLowerCase();
      if (!q.split(/\s+/).every((p) => hay.includes(p))) return false;
    }
    if (f.status) { const sc = f.statusCol ? colById(b, f.statusCol) : firstCol(b, 'status'); const v = sc ? it.values[sc.id] || '' : ''; if (f.status === '__none' ? v : v !== f.status) return false; }
    if (f.person) { const pcs = b.columns.filter((c) => c.type === 'person'); const has = pcs.some((c) => lc(it.values[c.id]) === lc(f.person)); if (f.person === '__none' ? pcs.some((c) => it.values[c.id]) : !has) return false; }
    if (f.tag) { const tcs = b.columns.filter((c) => c.type === 'tags'); if (!tcs.some((c) => (it.values[c.id] || []).some((t) => lc(t) === lc(f.tag)))) return false; }
    return true;
  }
  function sortKey(b, col, it) {
    if (col === 'name') return lc(it.name);
    const c = colById(b, col); if (!c) return '';
    const v = it.values[c.id];
    if (c.type === 'number') return v === '' || v == null ? null : Number(v);
    if (c.type === 'status') { const i = (c.labels || []).findIndex((l) => l.id === v); return i < 0 ? null : i; }
    if (c.type === 'date') return v ? dueAt(v) : null;
    if (c.type === 'tags') return (v || []).length ? lc(v.join(',')) : null;
    return v ? lc(v) : null;
  }
  /* Returns filtered (and optionally sorted) items, keeping manual order when no sort. Blank values sort last. */
  function filterItems(b, f) {
    f = f || {};
    let out = b.items.filter((it) => matchesFilter(b, it, f));
    if (f.sortCol) {
      const dir = f.sortDir === 'desc' ? -1 : 1;
      out = out.map((it, i) => ({ it, i, k: sortKey(b, f.sortCol, it) })).sort((x, y) => {
        if (x.k == null && y.k == null) return x.i - y.i;
        if (x.k == null) return 1; if (y.k == null) return -1;
        return (x.k < y.k ? -1 : x.k > y.k ? 1 : 0) * dir || x.i - y.i;
      }).map((x) => x.it);
    }
    return out;
  }
  const allTags = (b) => Array.from(new Set(b.items.reduce((a, it) => a.concat(...b.columns.filter((c) => c.type === 'tags').map((c) => it.values[c.id] || [])), []))).sort();
  /* Kanban: lanes for each label of a status column, plus "No status" */
  function kanban(b, items, colId) {
    const sc = colId ? colById(b, colId) : firstCol(b, 'status');
    if (!sc) return [];
    const lanes = sc.labels.map((l) => ({ id: l.id, name: l.name, color: l.color, items: [] }));
    const none = { id: '', name: 'No status', color: '#e2e8f0', items: [] };
    items.forEach((it) => { const lane = lanes.find((l) => l.id === it.values[sc.id]) || none; lane.items.push(it); });
    return { col: sc, lanes: none.items.length ? lanes.concat(none) : lanes };
  }

  /* ---------- item details: subtasks, checklist, comments ---------- */
  function addSubtask(w, it, name) { name = cleanName(name, 120); if (!name) return null; const s = { id: newId('sb_'), name, done: false }; it.subtasks.push(s); log(w, it, 'Subtask added: ' + name); return s; }
  function toggleSubtask(w, it, id) { const s = it.subtasks.find((x) => x.id === id); if (!s) return null; s.done = !s.done; log(w, it, 'Subtask ' + (s.done ? 'done' : 'reopened') + ': ' + s.name); return s; }
  function deleteSubtask(w, it, id) { const s = it.subtasks.find((x) => x.id === id); if (!s) return false; it.subtasks = it.subtasks.filter((x) => x.id !== id); log(w, it, 'Subtask removed: ' + s.name); return true; }
  function addCheck(w, it, text) { text = cleanName(text, 120); if (!text) return null; const c = { id: newId('ck_'), text, done: false }; it.checklist.push(c); log(w, it, 'Checklist item added: ' + text); return c; }
  function toggleCheck(w, it, id) { const c = it.checklist.find((x) => x.id === id); if (!c) return null; c.done = !c.done; log(w, it, 'Checklist ' + (c.done ? 'ticked' : 'unticked') + ': ' + c.text); return c; }
  function deleteCheck(w, it, id) { const c = it.checklist.find((x) => x.id === id); if (!c) return false; it.checklist = it.checklist.filter((x) => x.id !== id); log(w, it, 'Checklist item removed: ' + c.text); return true; }
  const progress = (list) => ({ done: list.filter((x) => x.done).length, total: list.length });
  function addComment(w, it, text) { text = String(text || '').trim().slice(0, 2000); if (!text) return null; const c = { id: newId('cm_'), at: C.sydneyNow(), by: by(w), text }; it.comments.push(c); log(w, it, 'Comment added'); return c; }
  function linkItem(w, it, patch, names) {
    const parts = [];
    if (patch.contactId != null && patch.contactId !== it.contactId) { it.contactId = patch.contactId; parts.push(patch.contactId ? 'Linked to contact ' + ((names && names.contact) || '') : 'Contact link removed'); }
    if (patch.leadId != null && patch.leadId !== it.leadId) { it.leadId = patch.leadId; parts.push(patch.leadId ? 'Linked to lead ' + ((names && names.lead) || '') : 'Lead link removed'); }
    parts.forEach((p) => log(w, it, p.trim()));
    return parts.length > 0;
  }

  /* ---------- My tasks ---------- */
  /* Items whose person column (any) is `me`, across all boards, with their due date (first date column), bucketed by Sydney time. */
  function myTasks(w, me, now) {
    me = lc(me || w.me); now = now || C.sydneyNow();
    const out = { overdue: [], today: [], upcoming: [], none: [], done: [] };
    if (!me) return out;
    w.boards.forEach((b) => {
      const pcs = b.columns.filter((c) => c.type === 'person'), dc = firstCol(b, 'date');
      b.items.forEach((it) => {
        if (!pcs.some((c) => lc(it.values[c.id]) === me)) return;
        const due = dc ? it.values[dc.id] || '' : '';
        const row = { board: b, item: it, due, done: isDone(b, it), group: b.groups.find((g) => g.id === it.groupId) };
        if (row.done) out.done.push(row); else out[dueBucket(due, now)].push(row);
      });
    });
    const cmp = (a, b2) => (dueAt(a.due) < dueAt(b2.due) ? -1 : dueAt(a.due) > dueAt(b2.due) ? 1 : 0);
    ['overdue', 'today', 'upcoming'].forEach((k) => out[k].sort(cmp));
    return out;
  }
  /* Items linked to a contact (directly, or through a lead of that contact) — for the contact timeline */
  function itemsForContact(w, crm, contactId) {
    const leadIds = new Set(((crm && crm.leads) || []).filter((l) => l.contactId === contactId).map((l) => l.id));
    const out = [];
    w.boards.forEach((b) => b.items.forEach((it) => { if ((it.contactId && it.contactId === contactId) || (it.leadId && leadIds.has(it.leadId))) out.push({ board: b, item: it }); }));
    return out;
  }

  /* ---------- bookings ---------- */
  const DEFAULT_HOURS = () => ({ 1: [['09:00', '17:00']], 2: [['09:00', '17:00']], 3: [['09:00', '17:00']], 4: [['09:00', '17:00']], 5: [['09:00', '17:00']], 6: [], 7: [] });
  function addBookingType(w, f) {
    const name = cleanName(f.name, 60), duration = Math.round(Number(f.duration)), buffer = Math.max(0, Math.round(Number(f.buffer) || 0));
    if (!name) return { error: 'Give the booking type a name.' };
    if (!(duration >= 5 && duration <= 600)) return { error: 'Duration must be between 5 and 600 minutes.' };
    if (buffer > 240) return { error: 'Buffer must be 240 minutes or less.' };
    const t = { id: f.id || newId('bt_'), name, duration, buffer, price: C.num(f.price || 0), color: f.color || PALETTE[(w.bookingTypes.length + 4) % PALETTE.length], example: !!f.example };
    w.bookingTypes.push(t); return { type: t };
  }
  function addStaff(w, f) {
    const name = cleanName(f.name, 40); if (!name) return { error: 'Give the staff member a name.' };
    if (w.staff.some((s) => lc(s.name) === lc(name))) return { error: name + ' is already on the staff list.' };
    const s = { id: f.id || newId('sf_'), name, hours: f.hours || DEFAULT_HOURS(), example: !!f.example };
    w.staff.push(s); addPerson(w, name); return { staff: s };
  }
  /* hours for one weekday: "09:00-12:00, 13:00-17:00" or "" (closed) */
  function parseHours(s) {
    s = String(s || '').trim(); if (!s || /^(closed|off|-)$/i.test(s)) return { ranges: [] };
    const ranges = [];
    for (const part of s.split(/[,;]/)) {
      const m = part.trim().match(/^(\d{1,2}:\d{2})\s*(?:-|–|to)\s*(\d{1,2}:\d{2})$/i);
      if (!m) return { error: 'Use times like 09:00-17:00 (separate breaks with a comma).' };
      const a = hhmmToMin(m[1]), b = hhmmToMin(m[2]);
      if (!(a < b) || b > 24 * 60) return { error: 'Each range must end after it starts.' };
      ranges.push([minToHhmm(a), minToHhmm(b)]);
    }
    ranges.sort((x, y) => hhmmToMin(x[0]) - hhmmToMin(y[0]));
    for (let i = 1; i < ranges.length; i++) if (hhmmToMin(ranges[i][0]) < hhmmToMin(ranges[i - 1][1])) return { error: 'Ranges overlap.' };
    return { ranges };
  }
  const hoursText = (r) => (r && r.length ? r.map((x) => x[0] + '-' + x[1]).join(', ') : 'Closed');
  const staffById = (w, id) => w.staff.find((s) => s.id === id);
  const typeById = (w, id) => w.bookingTypes.find((t) => t.id === id);
  const activeBookings = (w) => w.bookings.filter((x) => x.status !== 'cancelled');
  /* Is [start, end) inside one of the staff member's ranges that day? (buffer may run past closing) */
  function withinAvailability(staff, start, end) {
    if (!staff) return false;
    if (start.slice(0, 10) !== end.slice(0, 10) && end.slice(11) !== '00:00') return false;
    const ranges = (staff.hours || {})[isoDow(start)] || [];
    const a = hhmmToMin(start.slice(11)), e = end.slice(0, 10) !== start.slice(0, 10) ? 24 * 60 : hhmmToMin(end.slice(11));
    return ranges.some(([f, t]) => a >= hhmmToMin(f) && e <= hhmmToMin(t));
  }
  /* Blocked interval of a booking = start .. end + buffer (minutes) */
  const blockOf = (w, bk) => { const t = typeById(w, bk.typeId); const buf = bk.buffer != null ? bk.buffer : (t ? t.buffer : 0); return [toMin(bk.start), toMin(bk.end) + buf]; };
  /* Existing bookings of the same staff whose blocked time (incl. buffer) overlaps the new one's blocked time */
  function conflicts(w, cand, ignoreId) {
    const [a1, b1] = blockOf(w, cand);
    return activeBookings(w).filter((x) => x.id !== ignoreId && x.staffId === cand.staffId).filter((x) => { const [a2, b2] = blockOf(w, x); return a1 < b2 && a2 < b1; });
  }
  /* Validate a booking draft: { typeId, staffId, start } -> { ok, booking, error, conflicts } */
  function checkBooking(w, f, ignoreId) {
    const t = typeById(w, f.typeId), s = staffById(w, f.staffId);
    if (!t) return { error: 'Choose a booking type.' };
    if (!s) return { error: 'Choose a staff member.' };
    const start = String(f.start || '').slice(0, 16);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start)) return { error: 'Choose a date and start time.' };
    if (!isRealSydneyTime(start)) return { error: 'That time does not exist in Sydney (daylight saving starts) — pick another time.' };
    const end = addMinutes(start, t.duration);
    const cand = { typeId: t.id, staffId: s.id, start, end, buffer: t.buffer };
    if (!f.ignoreHours && !withinAvailability(s, start, end)) return { error: s.name + ' is not available then (' + DOW[isoDow(start) - 1] + ': ' + hoursText((s.hours || {})[isoDow(start)]) + ').', booking: cand };
    const cf = conflicts(w, cand, ignoreId);
    if (cf.length) {
      const x = cf[0], xt = typeById(w, x.typeId);
      return { error: 'Double booking: ' + s.name + ' has ' + (xt ? xt.name : 'a booking') + ' ' + x.start.slice(11) + '–' + x.end.slice(11) + ((x.buffer != null ? x.buffer : (xt || {}).buffer) ? ' (+' + (x.buffer != null ? x.buffer : xt.buffer) + ' min buffer)' : '') + (t.buffer ? ' and this booking needs a ' + t.buffer + ' min buffer after it' : '') + '.', conflicts: cf, booking: cand };
    }
    return { ok: true, booking: cand };
  }
  function createBooking(w, f) {
    const r = checkBooking(w, f);
    if (!r.ok) return r;
    const bk = Object.assign(r.booking, { id: f.id || newId('bk_'), contactId: f.contactId || '', name: cleanName(f.name, 80), notes: String(f.notes || '').slice(0, 500), status: 'booked', source: f.source || 'manual', example: !!f.example, createdAt: C.sydneyNow(), history: [{ at: C.sydneyNow(), text: 'Booked for ' + C.fmtAt(r.booking.start) }] });
    w.bookings.push(bk); return { ok: true, booking: bk };
  }
  function rescheduleBooking(w, id, f) {
    const bk = w.bookings.find((x) => x.id === id); if (!bk) return { error: 'Booking not found.' };
    if (bk.status === 'cancelled') return { error: 'That booking was cancelled.' };
    const r = checkBooking(w, { typeId: f.typeId || bk.typeId, staffId: f.staffId || bk.staffId, start: f.start || bk.start, ignoreHours: f.ignoreHours }, id);
    if (!r.ok) return r;
    const from = bk.start;
    Object.assign(bk, r.booking);
    bk.history.push({ at: C.sydneyNow(), text: 'Rescheduled from ' + C.fmtAt(from) + ' to ' + C.fmtAt(bk.start) });
    return { ok: true, booking: bk, from };
  }
  function cancelBooking(w, id, why) {
    const bk = w.bookings.find((x) => x.id === id); if (!bk || bk.status === 'cancelled') return { error: 'Booking not found.' };
    bk.status = 'cancelled'; bk.cancelledAt = C.sydneyNow(); bk.history.push({ at: bk.cancelledAt, text: 'Cancelled' + (why ? ' — ' + why : '') });
    return { ok: true, booking: bk };
  }
  /* Free start times for a type + staff on a date (Sydney), every `step` minutes, not in the past. */
  function freeSlots(w, typeId, staffId, ymd, step, now) {
    const t = typeById(w, typeId), s = staffById(w, staffId);
    if (!t || !s) return [];
    step = step || 15; now = now || C.sydneyNow();
    const out = [];
    ((s.hours || {})[isoDow(ymd)] || []).forEach(([f, to]) => {
      for (let m = hhmmToMin(f); m + t.duration <= hhmmToMin(to); m += step) {
        const start = ymd + 'T' + minToHhmm(m);
        if (start <= now) continue;
        if (checkBooking(w, { typeId, staffId, start }).ok) out.push(start);
      }
    });
    return out;
  }
  const bookingsOn = (w, ymd, staffId) => activeBookings(w).filter((x) => x.start.slice(0, 10) === ymd && (!staffId || x.staffId === staffId)).sort((a, b) => (a.start < b.start ? -1 : 1));
  const bookingsBetween = (w, fromYmd, toYmd, staffId, withCancelled) => (withCancelled ? w.bookings : activeBookings(w)).filter((x) => x.start.slice(0, 10) >= fromYmd && x.start.slice(0, 10) <= toYmd && (!staffId || x.staffId === staffId)).sort((a, b) => (a.start < b.start ? -1 : 1));
  /* Month grid: weeks (Mon-first) of YYYY-MM-DD for the month containing ymd */
  function monthGrid(ymd) {
    const first = String(ymd).slice(0, 7) + '-01';
    let d = startOfWeek(first); const weeks = [];
    const month = first.slice(0, 7);
    do { const wk = []; for (let i = 0; i < 7; i++) { wk.push(d); d = C.addDays(d, 1); } weeks.push(wk); } while (d.slice(0, 7) === month);
    return weeks;
  }
  function addMonths(ymd, n) { const [y, m] = ymd.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return t.toISOString().slice(0, 10); }

  /* ---------- EXAMPLE seed (sample businesses only) ---------- */
  function seedExamples(w, ctx) {
    if (w.seeded) return false;
    w.seeded = true;
    if (!ctx.example) return true;
    const today = C.sydneyToday(), h = hash(ctx.bizName);
    const owners = ctx.owners && ctx.owners.length ? ctx.owners : ['Gerard', 'Sam'];
    owners.forEach((o) => addPerson(w, o));
    const me = w.me || 'Gerard';
    const { board: b } = addBoard(w, '[EXAMPLE] ' + ctx.bizName + ' — weekly work', { id: 'bd_ex_' + h, example: true, noGroup: true });
    const g1 = addGroup(b, 'This week', '#1d4ed8').group, g2 = addGroup(b, 'Next week', '#6d28d9').group, g3 = addGroup(b, 'Done', '#047857').group;
    const lead = (ctx.leads || [])[0];
    [
      [g1, 'Follow up enquiry (EXAMPLE)', 'lb_doing', me, C.addDays(today, -1), 120, 'Call back about pricing', ['Sales'], lead],
      [g1, 'Post weekly social update (EXAMPLE)', 'lb_todo', me, today, '', '', ['Social']],
      [g1, 'Restock check (EXAMPLE)', 'lb_stuck', owners[1] || me, C.addDays(today, 2), 300, 'Waiting on supplier', ['Ops']],
      [g2, 'Plan next month promo (EXAMPLE)', 'lb_todo', me, C.addDays(today, 8), 500, '', ['Marketing']],
      [g3, 'Update price list (EXAMPLE)', 'lb_done', owners[1] || me, C.addDays(today, -3), '', 'Finished', ['Ops']],
    ].forEach(([g, name, st, who, due, n, txt, tags, ld], i) => {
      const it = addItem(w, b, { id: 'it_ex_' + i + '_' + h, groupId: g.id, name, example: true, silent: true, at: today + 'T08:00', values: { c_status: st, c_owner: who, c_due: due, c_num: n, c_text: txt, c_tags: tags } }).item;
      it.activity.push({ id: 'ac_ex_' + i, at: today + 'T08:00', by: 'Hub', text: 'EXAMPLE item created' });
      if (ld) { it.leadId = ld.id; it.contactId = ld.contactId || ''; }
      if (i === 0) { it.subtasks.push({ id: 'sb_ex_' + h, name: 'Find their last quote', done: true }); it.checklist.push({ id: 'ck_ex1_' + h, text: 'Check stock', done: false }, { id: 'ck_ex2_' + h, text: 'Confirm price', done: false }); it.comments.push({ id: 'cm_ex_' + h, at: today + 'T08:05', by: 'Hub', text: 'EXAMPLE comment — sample data.' }); }
    });
    addBookingType(w, { id: 'bt_ex1_' + h, name: '[EXAMPLE] Consultation', duration: 30, buffer: 15, example: true });
    addBookingType(w, { id: 'bt_ex2_' + h, name: '[EXAMPLE] Long session', duration: 60, buffer: 10, example: true });
    addStaff(w, { id: 'sf_ex1_' + h, name: me, example: true });
    addStaff(w, { id: 'sf_ex2_' + h, name: owners[1] && owners[1] !== me ? owners[1] : 'Sam', example: true, hours: { 1: [['10:00', '16:00']], 2: [['10:00', '16:00']], 3: [], 4: [['10:00', '16:00']], 5: [['10:00', '16:00']], 6: [['09:00', '12:00']], 7: [] } });
    // two example bookings on the next weekday
    let d = C.addDays(today, 1); while (isoDow(d) > 5) d = C.addDays(d, 1);
    const ct = (ctx.customers || [])[0];
    createBooking(w, { id: 'bk_ex1_' + h, typeId: 'bt_ex1_' + h, staffId: 'sf_ex1_' + h, start: d + 'T10:00', contactId: ct ? ct.id : '', name: ct ? ct.name : 'Example client', notes: 'EXAMPLE booking', example: true, source: 'example' });
    createBooking(w, { id: 'bk_ex2_' + h, typeId: 'bt_ex2_' + h, staffId: 'sf_ex1_' + h, start: d + 'T13:00', name: 'Example walk-in', notes: 'EXAMPLE booking', example: true, source: 'example' });
    return true;
  }
  /* Drop links to contacts / leads that no longer exist */
  function reconcile(w, customers, crm) {
    const cids = new Set((customers || []).map((c) => c.id)), lids = new Set(((crm && crm.leads) || []).map((l) => l.id)); let ch = false;
    w.boards.forEach((b) => b.items.forEach((it) => { if (it.contactId && !cids.has(it.contactId)) { it.contactId = ''; ch = true; } if (it.leadId && !lids.has(it.leadId)) { it.leadId = ''; ch = true; } }));
    w.bookings.forEach((bk) => { if (bk.contactId && !cids.has(bk.contactId)) { bk.contactId = ''; ch = true; } });
    return ch;
  }

  const api = {
    TZ, COL_TYPES, PALETTE, DOW, toMin, fromMin, addMinutes, hhmmToMin, minToHhmm, isoDow, startOfWeek, sydneyToUtc, isRealSydneyTime, dueAt, dueBucket,
    emptyWork, normaliseWork, boardById, colById, firstCol, itemById, findItem, addPerson, luminance, contrast, textOn, addBoard, setBoardColor, renameBoard, deleteBoard,
    addGroup, renameGroup, deleteGroup, moveGroup, addItem, deleteItem, groupItems, cellText, parseValue, setValue, renameItem, moveItem, moveItemBy,
    addColumn, renameColumn, deleteColumn, moveColumn, addLabel, updateLabel, deleteLabel, labelOf, isDone, defaultLabels,
    matchesFilter, filterItems, allTags, kanban, addSubtask, toggleSubtask, deleteSubtask, addCheck, toggleCheck, deleteCheck, progress, addComment, linkItem,
    myTasks, itemsForContact, DEFAULT_HOURS, addBookingType, addStaff, parseHours, hoursText, staffById, typeById, activeBookings, withinAvailability, blockOf,
    conflicts, checkBooking, createBooking, rescheduleBooking, cancelBooking, freeSlots, bookingsOn, bookingsBetween, monthGrid, addMonths, seedExamples, reconcile,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HubWork = api;
})(typeof window !== 'undefined' ? window : globalThis);
