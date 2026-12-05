/* Autoprod Hub v0.6.0 — work management screens, part 3: clicks, inline edits, search, drag and drop and form
   submits for Boards, My tasks and Bookings. Everything stays in this browser; nothing is sent. */
(function () {
  'use strict';
  const A = window.HubApp, C = window.HubCRM, W = window.HubWork, U = window.HubWorkUI;
  const S = () => U.S, work = () => U.work(), save = () => U.save(), board = () => U.curBoard();
  const toast = (m) => A.toast(m);
  const itemCtx = () => W.findItem(work(), S().itemId) || {};
  const findBk = (id) => work().bookings.find((x) => x.id === id);
  function draftFromForm() {
    const form = document.getElementById('bk-form'); if (!form || !S().bkForm) return;
    const fd = new FormData(form);
    ['typeId', 'staffId', 'date', 'time', 'contactId', 'name', 'email', 'notes'].forEach((k) => { if (fd.has(k)) S().bkForm[k] = String(fd.get(k) || ''); });
  }
  const step = (dir) => { const s = S(); s.date = s.cal === 'month' ? W.addMonths(s.date, dir) : C.addDays(s.date, s.cal === 'week' ? 7 * dir : dir); };
  const withItem = (fn) => () => { const { item } = itemCtx(); if (item && fn(item)) save(); };

  const ACTIONS = {
    'board-form': () => { S().boardForm = !S().boardForm; },
    view: (t) => { S().view = t.dataset.v; },
    'cols-toggle': () => { S().colsOpen = !S().colsOpen; },
    'board-del': () => { S().delBoard = !S().delBoard; },
    'board-del-yes': () => { const b = board(); if (b) { W.deleteBoard(work(), b.id); Object.assign(S(), { boardId: '', delBoard: false, itemId: '' }); save(); toast('Board deleted'); } },
    'reset-open': () => { S().resetOpen = !S().resetOpen; },
    'reset-yes': () => { U.resetWork(A.biz()); U.S = U.freshUi(); toast('Boards & bookings reset for ' + A.biz().name); },
    'group-up': (t) => { const b = board(), i = b.groups.findIndex((g) => g.id === t.dataset.id); if (W.moveGroup(b, t.dataset.id, i - 1)) save(); },
    'group-down': (t) => { const b = board(), i = b.groups.findIndex((g) => g.id === t.dataset.id); if (W.moveGroup(b, t.dataset.id, i + 1)) save(); },
    'group-del': (t) => { if (board().groups.length <= 1) { toast('A board needs at least one group.'); return false; } S().groupDel = t.dataset.id; },
    'group-del-cancel': () => { S().groupDel = ''; },
    'sort-dir': () => { S().f.sortDir = S().f.sortDir === 'desc' ? 'asc' : 'desc'; },
    'filter-clear': () => { S().f = U.freshF(); },
    'open-item': (t) => {
      const f = W.findItem(work(), t.dataset.id); if (!f) return false;
      S().itemId = f.item.id;
      if (A.state.view !== 'boards' && A.state.view !== 'mytasks') { S().boardId = f.board.id; A.state.view = 'boards'; window.scrollTo(0, 0); }
    },
    'close-item': () => { S().itemId = ''; },
    'item-del': (t) => { const b = W.boardById(work(), t.dataset.board); if (b && W.deleteItem(b, t.dataset.id)) { S().itemId = ''; save(); toast('Item deleted'); } },
    'sub-toggle': (t) => withItem((it) => W.toggleSubtask(work(), it, t.dataset.id))(),
    'sub-del': (t) => withItem((it) => W.deleteSubtask(work(), it, t.dataset.id))(),
    'chk-toggle': (t) => withItem((it) => W.toggleCheck(work(), it, t.dataset.id))(),
    'chk-del': (t) => withItem((it) => W.deleteCheck(work(), it, t.dataset.id))(),
    'col-left': (t) => { if (W.moveColumn(board(), t.dataset.id, -1)) save(); },
    'col-right': (t) => { if (W.moveColumn(board(), t.dataset.id, 1)) save(); },
    'col-del': (t) => { const b = board(); if (b.columns.length <= 1) { toast('Keep at least one column.'); return false; } W.deleteColumn(b, t.dataset.id); save(); toast('Column removed'); },
    'label-del': (t) => { W.deleteLabel(board(), t.dataset.col, t.dataset.id); save(); },
    'mt-done': () => { S().mtDone = !S().mtDone; },
    /* bookings */
    'cal-view': (t) => { S().cal = t.dataset.v; },
    'cal-prev': () => step(-1),
    'cal-next': () => step(1),
    'cal-today': () => { S().date = C.sydneyToday(); },
    'cal-day': (t) => { S().date = t.dataset.d; S().cal = 'day'; },
    'bk-setup': () => { S().setup = !S().setup; },
    'bk-new': () => {
      const w = work(), s = S(), d = s.date < C.sydneyToday() ? C.sydneyToday() : s.date;
      s.bkForm = { typeId: (w.bookingTypes[0] || {}).id, staffId: s.staff || (w.staff[0] || {}).id, date: d, time: '' };
      const sl = W.freeSlots(w, s.bkForm.typeId, s.bkForm.staffId, d, 15);
      s.bkForm.time = sl.length ? sl[0].slice(11) : '09:00';
      Object.assign(s, { bkId: '', bkError: '', preview: null });
    },
    'bk-form-close': () => { S().bkForm = null; S().bkError = ''; },
    'bk-slot': (t) => { draftFromForm(); S().bkForm.time = t.dataset.t; S().bkError = ''; },
    'open-booking': (t) => {
      const bk = findBk(t.dataset.id); if (!bk) return false;
      Object.assign(S(), { bkId: bk.id, bkForm: null, bkError: '', date: bk.start.slice(0, 10) });
      if (A.state.view !== 'bookings') { A.state.view = 'bookings'; window.scrollTo(0, 0); }
    },
    'bk-close': () => { S().bkId = ''; },
    'bk-resched': (t) => { const bk = findBk(t.dataset.id); if (!bk) return false; S().bkForm = { id: bk.id, typeId: bk.typeId, staffId: bk.staffId, date: bk.start.slice(0, 10), time: bk.start.slice(11), notes: bk.notes }; S().bkError = ''; },
    'bk-cancel': (t) => { const r = W.cancelBooking(work(), t.dataset.id); if (r.ok) { save(); toast('Booking cancelled (no message sent)'); } },
    'type-del': (t) => {
      const w = work();
      if (W.activeBookings(w).some((b) => b.typeId === t.dataset.id)) { toast('That type has bookings — cancel or move them first.'); return false; }
      w.bookingTypes = w.bookingTypes.filter((x) => x.id !== t.dataset.id); save();
    },
    'bp-open': () => { Object.assign(S(), { preview: { typeId: '', staffId: '', date: '', slot: '', slotStaff: '' }, bkForm: null, bkId: '' }); },
    'bp-close': () => { S().preview = null; },
    'bp-restart': () => { S().preview = { typeId: '', staffId: '', date: '', slot: '', slotStaff: '' }; },
    'bp-type': (t) => { Object.assign(S().preview, { typeId: t.dataset.id, date: '', slot: '' }); },
    'bp-staff': (t) => { Object.assign(S().preview, { staffId: t.dataset.id, date: '', slot: '' }); },
    'bp-date': (t) => { Object.assign(S().preview, { date: t.dataset.d, slot: '' }); },
    'bp-slot': (t) => { Object.assign(S().preview, { slot: t.dataset.s, slotStaff: t.dataset.staff }); },
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-wk]');
    if (!t || t.disabled) return;
    const fn = ACTIONS[t.dataset.wk]; if (!fn) return;
    if (fn(t, e) === false) return;
    U.rerender();
  });
  /* menu navigation closes the item drawer and booking panels */
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-nav]')) Object.assign(S(), { itemId: '', bkForm: null, bkId: '', preview: null }); }, true);
  /* opening a contact from the drawer closes the drawer */
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-wk-close]')) S().itemId = ''; }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S().itemId) { S().itemId = ''; U.rerender(); } });

  const CHANGE = {
    cell: (t) => {
      const b = W.boardById(work(), t.dataset.board); if (!b) return false;
      const r = W.setValue(work(), b, t.dataset.id, t.dataset.col, t.value);
      if (r.error) toast(r.error); else if (r.changed) save(); else return false;
    },
    'item-name': (t) => { const r = W.renameItem(work(), W.boardById(work(), t.dataset.board), t.dataset.id, t.value); if (r.error) toast(r.error); else if (r.changed) save(); },
    'item-move': (t) => {
      const b = W.boardById(work(), t.dataset.board), how = t.value; if (!how) return false;
      if (S().f.sortCol && !how.startsWith('group:')) { toast('Clear the sort to reorder by hand.'); return; }
      if (W.moveItemBy(work(), b, t.dataset.id, how)) { save(); toast('Moved ' + W.itemById(b, t.dataset.id).name); }
    },
    'group-name': (t) => { const r = W.renameGroup(board(), t.dataset.id, t.value); if (r.error) toast(r.error); else save(); },
    'board-color': (t) => { if (W.setBoardColor(work(), board().id, t.value)) save(); },
    'board-name': (t) => { const r = W.renameBoard(work(), board().id, t.value); if (r.error) toast(r.error); else save(); },
    'board-pick': (t) => { Object.assign(S(), { boardId: t.value, itemId: '', f: U.freshF() }); },
    filter: (t) => { S().f[t.dataset.k] = t.value; },
    'col-title': (t) => { const r = W.renameColumn(board(), t.dataset.id, t.value); if (r.error) toast(r.error); else save(); },
    'label-name': (t) => { const r = W.updateLabel(board(), t.dataset.col, t.dataset.id, { name: t.value }); if (r.error) toast(r.error); else save(); },
    'label-color': (t) => { W.updateLabel(board(), t.dataset.col, t.dataset.id, { color: t.value }); save(); },
    'label-done': (t) => { W.updateLabel(board(), t.dataset.col, t.dataset.id, { done: t.checked }); save(); },
    'link-contact': (t) => {
      const { item } = itemCtx(); if (!item) return false;
      const c = U.contactById(t.value);
      if (W.linkItem(work(), item, { contactId: t.value }, { contact: c ? c.name : '' })) { save(); toast(c ? 'Linked to ' + c.name + ' — shows on their timeline' : 'Contact link removed'); }
    },
    'link-lead': (t) => {
      const { item } = itemCtx(); if (!item) return false;
      const l = U.leadById(t.value), patch = { leadId: t.value };
      if (l && l.contactId && !item.contactId) patch.contactId = l.contactId;
      const c = patch.contactId && U.contactById(patch.contactId);
      if (W.linkItem(work(), item, patch, { lead: l ? l.name : '', contact: c ? c.name : '' })) { save(); toast(l ? 'Linked to lead ' + l.name : 'Lead link removed'); }
    },
    me: (t) => { work().me = t.value; save(); },
    'cal-staff': (t) => { S().staff = t.value; },
    'bk-draft': () => { draftFromForm(); S().bkError = ''; },
    'type-dur': (t) => { const x = W.typeById(work(), t.dataset.id), n = Math.round(+t.value); if (x && n >= 5 && n <= 600) { x.duration = n; save(); } else toast('Duration must be 5–600 minutes.'); },
    'type-buf': (t) => { const x = W.typeById(work(), t.dataset.id), n = Math.round(+t.value); if (x && n >= 0 && n <= 240) { x.buffer = n; save(); } else toast('Buffer must be 0–240 minutes.'); },
    'type-color': (t) => { const x = W.typeById(work(), t.dataset.id); if (x) { x.color = t.value; save(); } },
    'staff-hours': (t) => {
      const s = W.staffById(work(), t.dataset.id), r = W.parseHours(t.value);
      if (r.error) { toast(r.error); return; }
      s.hours = Object.assign({}, s.hours, { [t.dataset.dow]: r.ranges }); save();
      toast(s.name + ' ' + W.DOW[t.dataset.dow - 1] + ': ' + W.hoursText(r.ranges));
    },
  };
  document.addEventListener('change', (e) => {
    const t = e.target.closest ? e.target.closest('[data-wk-change]') : null;
    if (!t) return;
    const fn = CHANGE[t.getAttribute('data-wk-change')];
    if (!fn || fn(t, e) === false) return;
    // re-render once focus has moved (Tab / click elsewhere) so keyboard editing keeps its place
    setTimeout(() => { const a = document.activeElement; U.focusKey = a && a.dataset ? a.dataset.key || null : null; U.rerender(); }, 0);
  });
  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'wk-search') { S().f.q = e.target.value; U.focusKey = 'wk-search'; U.rerender(); }
  });

  /* ---------- drag and drop (mouse); Move… and ▲▼ cover keyboard and touch ---------- */
  let drag = null;
  document.addEventListener('dragstart', (e) => {
    const h = e.target.closest && e.target.closest('[data-drag-item], [data-drag-group], .wk-card[data-card]');
    if (!h) return;
    if (h.dataset.dragItem) {
      if (S().f.sortCol) { e.preventDefault(); toast('Clear the sort to reorder by hand.'); return; }
      drag = { kind: 'item', id: h.dataset.dragItem };
    } else if (h.dataset.dragGroup) drag = { kind: 'group', id: h.dataset.dragGroup };
    else drag = { kind: 'card', id: h.dataset.card };
    e.dataTransfer.setData('text/plain', drag.kind + ':' + drag.id); e.dataTransfer.effectAllowed = 'move';
    const row = h.closest('.wk-row, .wk-group, .wk-card'); if (row) row.classList.add('dragging');
  });
  document.addEventListener('dragend', () => { drag = null; document.querySelectorAll('.dragging, .wk-over').forEach((x) => x.classList.remove('dragging', 'wk-over')); });
  const dropTarget = (e) => {
    if (!drag || !e.target.closest) return null;
    if (drag.kind === 'item') return e.target.closest('.wk-row[data-item], [data-group-drop], .wk-group[data-group]');
    if (drag.kind === 'group') return e.target.closest('.wk-group[data-group]');
    return e.target.closest('.wk-lane[data-lane]');
  };
  document.addEventListener('dragover', (e) => {
    const t = dropTarget(e); if (!t) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    if (!t.classList.contains('wk-over')) { document.querySelectorAll('.wk-over').forEach((x) => x.classList.remove('wk-over')); t.classList.add('wk-over'); }
  });
  document.addEventListener('drop', (e) => {
    const t = dropTarget(e); if (!t) return;
    e.preventDefault();
    const w = work(), b = board(); let moved = false, msg = '';
    if (!b) return;
    if (drag.kind === 'item') {
      const it = W.itemById(b, drag.id);
      if (t.classList.contains('wk-row')) {
        if (t.dataset.item !== drag.id) {
          const target = W.itemById(b, t.dataset.item), inG = W.groupItems(b, target.groupId).filter((x) => x.id !== drag.id);
          const r = t.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
          moved = W.moveItem(w, b, drag.id, target.groupId, inG.indexOf(target) + (after ? 1 : 0));
        }
      } else moved = W.moveItem(w, b, drag.id, t.dataset.groupDrop || t.dataset.group, 1e9);
      msg = moved && it ? 'Moved ' + it.name : '';
    } else if (drag.kind === 'group') {
      moved = W.moveGroup(b, drag.id, b.groups.findIndex((g) => g.id === t.dataset.group)); msg = moved ? 'Group moved' : '';
    } else {
      const sc = W.firstCol(b, 'status'), r = W.setValue(w, b, drag.id, sc.id, t.dataset.lane); moved = r.changed;
      msg = moved ? W.itemById(b, drag.id).name + ' → ' + (t.dataset.lane ? W.labelOf(b, sc.id, t.dataset.lane).name : 'No status') : '';
    }
    drag = null;
    if (moved) { save(); if (msg) toast(msg); }
    U.rerender();
  });

  /* ---------- forms ---------- */
  const fv = (fd, k) => String(fd.get(k) == null ? '' : fd.get(k)).trim();
  function ensureContact(name, email, phone, tag) {
    const bz = A.biz(); email = C.lc(email);
    let ct = email ? bz.customers.find((c) => C.lc(c.email) === email) : null;
    if (!ct && name) {
      ct = { id: 'ct_' + C.newId(''), name, email: email || '', phone: phone || '', company: '', notes: '', last: C.fmtAt(C.sydneyToday(), false), tags: [tag], source: 'manual', custom: {} };
      bz.customers.push(ct); A.persist(bz);
    }
    return ct;
  }
  const FORMS = {
    'board-add': (fd) => { const r = W.addBoard(work(), fv(fd, 'name')); if (r.error) { toast(r.error); return false; } Object.assign(S(), { boardId: r.board.id, boardForm: false, view: 'board', f: U.freshF() }); save(); toast('Board “' + r.board.name + '” created'); },
    'group-add': (fd) => { const r = W.addGroup(board(), fv(fd, 'name')); if (r.error) { toast(r.error); return false; } save(); toast('Group added'); },
    'group-delete': (fd, form) => { const r = W.deleteGroup(board(), form.dataset.id, fv(fd, 'target')); if (r.error) { toast(r.error); return false; } S().groupDel = ''; save(); toast('Group deleted'); },
    'item-add': (fd, form) => {
      const r = W.addItem(work(), board(), { name: fv(fd, 'name'), groupId: form.dataset.group });
      if (r.error) { toast(r.error); return false; }
      save(); toast('Item added');
      setTimeout(() => { const i = document.querySelector('form[data-group="' + form.dataset.group + '"] input[name=name]'); if (i) i.focus(); }, 0);
    },
    'col-add': (fd) => { const r = W.addColumn(board(), fv(fd, 'type'), fv(fd, 'title')); if (r.error) { toast(r.error); return false; } save(); toast('Column added'); },
    'label-add': (fd, form) => { const r = W.addLabel(board(), form.dataset.col, fv(fd, 'name'), fv(fd, 'color')); if (r.error) { toast(r.error); return false; } save(); },
    'sub-add': (fd) => { const { item } = itemCtx(); if (!item || !W.addSubtask(work(), item, fv(fd, 'name'))) return false; save(); },
    'chk-add': (fd) => { const { item } = itemCtx(); if (!item || !W.addCheck(work(), item, fv(fd, 'text'))) return false; save(); },
    'comment-add': (fd) => { const { item } = itemCtx(); if (!item || !W.addComment(work(), item, fv(fd, 'text'))) return false; save(); toast('Comment added'); },
    'bk-new': () => {
      draftFromForm(); const f = S().bkForm, w = work(), start = f.date + 'T' + f.time;
      const chk = W.checkBooking(w, { typeId: f.typeId, staffId: f.staffId, start });
      if (!chk.ok) { S().bkError = chk.error; toast(chk.error); return; }
      let contactId = f.contactId;
      if (!contactId && f.name) { const ct = ensureContact(f.name, f.email, '', 'Booking'); contactId = ct ? ct.id : ''; }
      const r = W.createBooking(w, { typeId: f.typeId, staffId: f.staffId, start, contactId, name: f.name, notes: f.notes });
      if (!r.ok) { S().bkError = r.error; toast(r.error); return; }
      save(); Object.assign(S(), { bkForm: null, bkError: '', bkId: r.booking.id, date: f.date }); toast('Booked ' + C.fmtAt(r.booking.start) + ' (nothing sent)');
    },
    'bk-reschedule': () => {
      draftFromForm(); const f = S().bkForm;
      const r = W.rescheduleBooking(work(), f.id, { typeId: f.typeId, staffId: f.staffId, start: f.date + 'T' + f.time });
      if (!r.ok) { S().bkError = r.error; toast(r.error); return; }
      if (f.notes != null) r.booking.notes = f.notes;
      save(); Object.assign(S(), { bkForm: null, bkError: '', bkId: r.booking.id, date: f.date }); toast('Rescheduled to ' + C.fmtAt(r.booking.start) + ' (no message sent)');
    },
    'type-add': (fd) => { const r = W.addBookingType(work(), { name: fv(fd, 'name'), duration: fv(fd, 'duration'), buffer: fv(fd, 'buffer') }); if (r.error) { toast(r.error); return false; } save(); toast('Booking type added'); },
    'staff-add': (fd) => { const r = W.addStaff(work(), { name: fv(fd, 'name') }); if (r.error) { toast(r.error); return false; } save(); toast(r.staff.name + ' added'); },
    'bp-book': (fd) => {
      const P = S().preview, w = work();
      const ct = ensureContact(fv(fd, 'name'), fv(fd, 'email'), fv(fd, 'phone'), 'Booking page');
      const r = W.createBooking(w, { typeId: P.typeId, staffId: P.slotStaff, start: P.slot, contactId: ct ? ct.id : '', name: fv(fd, 'name'), notes: 'Test booking from the booking page preview', source: 'booking-page' });
      if (!r.ok) { toast(r.error); P.slot = ''; return; }
      save(); P.done = r.booking.id; toast('Preview booking added — no email sent');
    },
  };
  document.addEventListener('submit', (e) => {
    const form = e.target.closest && e.target.closest('form[data-wk-form]');
    if (!form) return;
    e.preventDefault();
    const fn = FORMS[form.getAttribute('data-wk-form')];
    if (fn && fn(new FormData(form), form) !== false) U.rerender();
  });

  if (['boards', 'mytasks', 'bookings', 'calendar'].includes(A.state.view)) A.render();
})();
