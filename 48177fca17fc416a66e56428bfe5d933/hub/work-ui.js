/* Autoprod Hub v0.6.0 — work management screens, part 1: storage, shared state, Boards (board / table / Kanban),
   item drawer and My tasks. Part 2 (work-bookings-ui.js) has Bookings; part 3 (work-events.js) wires clicks,
   edits, drag and drop and forms. Logic lives in work.js. Stored per business in this browser
   (localStorage key autoprod_hub_work_v1). Nothing is sent, emailed or published. */
(function () {
  'use strict';
  const A = window.HubApp, C = window.HubCRM, W = window.HubWork;
  const { esc } = A;
  const biz = () => A.biz();

  /* ---------- storage ---------- */
  const WORK_KEY = 'autoprod_hub_work_v1';
  let workStore = {};
  try { workStore = JSON.parse(localStorage.getItem(WORK_KEY)) || {}; } catch (e) { workStore = {}; }
  const isExampleBiz = (b) => Object.keys(b.leads || {}).some((k) => (b.leads[k] || []).length);
  function persistWork(b) {
    workStore[b.id] = b.work;
    try { localStorage.setItem(WORK_KEY, JSON.stringify(workStore)); } catch (e) { A.toast('Could not save boards / bookings in this browser (storage full or blocked)'); }
  }
  function workInit(b) {
    const fresh = !workStore[b.id];
    b.work = W.normaliseWork(workStore[b.id]);
    let ch = fresh;
    if (!b.work.me) { b.work.me = 'Gerard'; ch = true; }
    W.addPerson(b.work, b.work.me);
    const owners = ['Gerard'].concat((b.crm.owners || []).filter((o) => o !== 'Gerard')).slice(0, 3);
    const leads = b.crm.leads.filter((l) => l.example && l.contactId).concat(b.crm.leads.filter((l) => l.example));
    if (W.seedExamples(b.work, { example: isExampleBiz(b), bizName: b.name, owners, leads, customers: b.customers })) ch = true;
    if (W.reconcile(b.work, b.customers, b.crm)) ch = true;
    if (ch) persistWork(b);
  }
  function resetWork(b) {
    delete workStore[b.id];
    try { localStorage.setItem(WORK_KEY, JSON.stringify(workStore)); } catch (e) { /* ignore */ }
    workInit(b);
  }
  A.BUSINESSES.forEach(workInit);

  /* ---------- shared UI state ---------- */
  const freshF = () => ({ q: '', status: '', person: '', tag: '', sortCol: '', sortDir: 'asc' });
  const freshUi = () => ({
    boardId: '', view: 'board', f: freshF(), itemId: '', boardForm: false, colsOpen: false, groupDel: '', resetOpen: false, delBoard: false, mtDone: false,
    cal: 'week', date: C.sydneyToday(), staff: '', bkForm: null, bkId: '', setup: false, preview: null, bkError: '',
  });
  const U = {
    S: freshUi(), freshUi, freshF, persistWork, workInit, resetWork, isExampleBiz, focusKey: null,
    work: () => biz().work,
    save: () => persistWork(biz()),
    curBoard: () => { const w = biz().work; return W.boardById(w, U.S.boardId) || w.boards[0] || null; },
    exBadge: (x) => (x && x.example ? ' <span class="badge sample" title="Sample data">EXAMPLE</span>' : ''),
    contacts: () => biz().customers,
    contactById: (id) => biz().customers.find((c) => c.id === id),
    leadById: (id) => biz().crm.leads.find((l) => l.id === id),
    peopleList: () => { const w = biz().work; return Array.from(new Set([w.me].concat(w.people, w.staff.map((s) => s.name), biz().crm.owners || []).filter(Boolean))); },
    clip: (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; },
    rerender() {
      const sc = window.scrollY;
      A.render();
      if (U.focusKey) {
        const el = document.querySelector('[data-key="' + U.focusKey + '"]');
        if (el) { el.focus(); if (el.setSelectionRange && /^(text|search)$/.test(el.type)) { const n = el.value.length; el.setSelectionRange(n, n); } }
        U.focusKey = null;
      }
      window.scrollTo(0, sc);
    },
  };
  A.onBizChange.push(() => { U.S = freshUi(); });
  const S = () => U.S;

  /* ======================= Boards ======================= */
  function cellInput(b, col, it, ctx) {
    const v = it.values[col.id], key = `${ctx}-${it.id}-${col.id}`;
    const base = `data-wk-change="cell" data-board="${esc(b.id)}" data-id="${esc(it.id)}" data-col="${esc(col.id)}" data-key="${esc(key)}" aria-label="${esc(col.title)} for ${esc(it.name)}"`;
    if (col.type === 'status') {
      const l = (col.labels || []).find((x) => x.id === v);
      return `<select class="wk-status${l ? '' : ' none'}" style="--lc:${esc(l ? l.color : 'transparent')};--lt:${esc(l ? W.textOn(l.color) : 'inherit')}" ${base}><option value="">—</option>${(col.labels || []).map((x) => `<option value="${esc(x.id)}" ${x.id === v ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
    }
    if (col.type === 'person') return `<input class="wk-in wk-person" list="wk-people" value="${esc(v)}" placeholder="—" ${base}>`;
    if (col.type === 'date') {
      const bk = v && !W.isDone(b, it) ? W.dueBucket(v) : '';
      const D = window.HubDate;
      return D ? D.input({ iso: String(v || '').slice(0, 10), cls: bk === 'overdue' ? 'od' : bk === 'today' ? 'td' : '', txtCls: 'wk-in wk-date', key, label: col.title + ' for ' + it.name, attrs: base }) : `<input class="wk-in wk-date" value="${esc(v ? C.fmtDate(v) : '')}" ${base}>`;
    }
    if (col.type === 'number') return `<input type="number" step="any" class="wk-in wk-num" value="${esc(v === '' || v == null ? '' : v)}" ${base}>`;
    if (col.type === 'tags') return `<input class="wk-in wk-tags" value="${esc((v || []).join(', '))}" placeholder="tag, tag" ${base}>`;
    return `<input class="wk-in wk-text" value="${esc(v)}" ${base}>`;
  }
  function moveSelect(b, it) {
    const others = b.groups.filter((g) => g.id !== it.groupId);
    return `<select class="wk-move" data-wk-change="item-move" data-board="${esc(b.id)}" data-id="${esc(it.id)}" aria-label="Move ${esc(it.name)}">
      <option value="">Move…</option><option value="up">↑ Up</option><option value="down">↓ Down</option><option value="top">⤒ Top of group</option><option value="bottom">⤓ Bottom of group</option>
      ${others.map((g) => `<option value="group:${esc(g.id)}">→ ${esc(g.name)}</option>`).join('')}</select>`;
  }
  function itemMeta(it) {
    const s = W.progress(it.subtasks), k = W.progress(it.checklist), bits = [];
    if (s.total) bits.push(`<span class="wk-chip" title="Subtasks">⊟ ${s.done}/${s.total}</span>`);
    if (k.total) bits.push(`<span class="wk-chip" title="Checklist">☑ ${k.done}/${k.total}</span>`);
    if (it.comments.length) bits.push(`<span class="wk-chip" title="Comments">💬 ${it.comments.length}</span>`);
    const ct = it.contactId && U.contactById(it.contactId), ld = it.leadId && U.leadById(it.leadId);
    if (ct) bits.push(`<span class="wk-chip link" title="Linked contact">☺ ${esc(ct.name)}</span>`);
    if (ld) bits.push(`<span class="wk-chip link" title="Linked lead">◎ ${esc(ld.name)}</span>`);
    return bits.join(' ');
  }
  function itemRow(b, it, ctx, showGroup) {
    const g = b.groups.find((x) => x.id === it.groupId) || {};
    return `<tr class="wk-row" data-item="${esc(it.id)}" data-group="${esc(it.groupId)}" style="--gc:${esc(g.color || '#c4c4c4')}">
      <td class="wk-handle-cell"><span class="wk-handle" draggable="true" data-drag-item="${esc(it.id)}" title="Drag to reorder" aria-hidden="true">⋮⋮</span></td>
      <td class="wk-name-cell"><div class="wk-name-wrap"><input class="wk-in wk-name" value="${esc(it.name)}" data-wk-change="item-name" data-board="${esc(b.id)}" data-id="${esc(it.id)}" data-key="${ctx}-${esc(it.id)}-name" aria-label="Item name">
        <button type="button" class="btn ghost sm wk-open" data-wk="open-item" data-board="${esc(b.id)}" data-id="${esc(it.id)}" aria-label="Open ${esc(it.name)}">Open</button></div>
        <div class="wk-meta">${U.exBadge(it)} ${itemMeta(it)}</div></td>
      ${showGroup ? `<td><span class="wk-gtag" style="--gc:${esc(g.color)}">${esc(g.name)}</span></td>` : ''}
      ${b.columns.map((col) => `<td class="wk-c wk-c-${col.type}">${cellInput(b, col, it, ctx)}</td>`).join('')}
      <td class="wk-move-cell">${moveSelect(b, it)}</td></tr>`;
  }
  const headRow = (b, showGroup) => `<tr><th class="wk-handle-cell"></th><th>Item</th>${showGroup ? '<th>Group</th>' : ''}${b.columns.map((c) => `<th data-col-type="${c.type}">${esc(c.title)}</th>`).join('')}<th>Move</th></tr>`;
  function groupDelForm(b, g) {
    const n = W.groupItems(b, g.id).length, others = b.groups.filter((x) => x.id !== g.id);
    return `<form class="inline-form wk-gdel" data-wk-form="group-delete" data-id="${esc(g.id)}">${n ? `<label class="small">${n} item${n === 1 ? '' : 's'} → <select name="target">${others.map((x) => `<option value="${esc(x.id)}">Move to ${esc(x.name)}</option>`).join('')}<option value="__delete">Delete the items too</option></select></label>` : '<span class="small">Group is empty.</span>'}
      <button class="btn primary sm" type="submit">Delete group</button> <button type="button" class="btn ghost sm" data-wk="group-del-cancel">Cancel</button></form>`;
  }
  function boardView(b, items) {
    const f = S().f, filtered = !!(f.q || f.status || f.person || f.tag);
    return `<div id="wk-groups">${b.groups.map((g, gi) => {
      const its = items.filter((i) => i.groupId === g.id);
      if (filtered && !its.length) return '';
      return `<section class="wk-group" data-group="${esc(g.id)}" style="--gc:${esc(g.color)}">
        <div class="wk-group-head" data-group-drop="${esc(g.id)}">
          <span class="wk-handle" draggable="true" data-drag-group="${esc(g.id)}" title="Drag to reorder groups" aria-hidden="true">⋮⋮</span>
          <input class="wk-group-name" value="${esc(g.name)}" data-wk-change="group-name" data-id="${esc(g.id)}" data-key="gname-${esc(g.id)}" aria-label="Group name">
          <span class="muted small">${its.length} item${its.length === 1 ? '' : 's'}</span>
          <span class="wk-group-btns"><button type="button" class="btn ghost sm" data-wk="group-up" data-id="${esc(g.id)}" ${gi === 0 ? 'disabled' : ''} aria-label="Move group ${esc(g.name)} up">▲</button>
          <button type="button" class="btn ghost sm" data-wk="group-down" data-id="${esc(g.id)}" ${gi === b.groups.length - 1 ? 'disabled' : ''} aria-label="Move group ${esc(g.name)} down">▼</button>
          <button type="button" class="btn ghost sm" data-wk="group-del" data-id="${esc(g.id)}" aria-label="Delete group ${esc(g.name)}">Delete</button></span>
        </div>
        ${S().groupDel === g.id ? groupDelForm(b, g) : ''}
        <div class="table-wrap"><table class="data wk-table" data-group-table="${esc(g.id)}"><thead>${headRow(b, false)}</thead>
          <tbody data-group-body="${esc(g.id)}">${its.map((it) => itemRow(b, it, 'bv', false)).join('') || `<tr class="wk-empty" data-group-drop="${esc(g.id)}"><td colspan="${b.columns.length + 3}" class="muted small">No items — add one below or drop one here.</td></tr>`}</tbody></table></div>
        <form class="inline-form wk-add-item" data-wk-form="item-add" data-group="${esc(g.id)}"><input name="name" required maxlength="120" placeholder="+ Add item to ${esc(g.name)}" aria-label="New item in ${esc(g.name)}"><button class="btn sky sm" type="submit">Add item</button></form>
      </section>`;
    }).join('') || '<p class="muted">No items match the filter.</p>'}</div>`;
  }
  function tableView(b, items) {
    return `<div class="table-wrap"><table class="data wk-table" id="wk-flat"><thead>${headRow(b, true)}</thead><tbody>${items.map((it) => itemRow(b, it, 'tv', true)).join('') || `<tr><td colspan="${b.columns.length + 4}" class="muted">No items match.</td></tr>`}</tbody></table></div>`;
  }
  function kanbanView(b, items) {
    const k = W.kanban(b, items);
    if (!k.col) return '<p class="muted">Add a Status column to use the Kanban view.</p>';
    const pc = W.firstCol(b, 'person'), dc = W.firstCol(b, 'date');
    return `<p class="small muted">Lanes follow the <strong>${esc(k.col.title)}</strong> column. Drag a card to another lane, or use the status selector on the card.</p>
      <div class="wk-kanban" id="wk-kanban">${k.lanes.map((l) => `<div class="wk-lane" data-lane="${esc(l.id)}" style="--lc:${esc(l.color)}"><h3>${esc(l.name)} <span class="muted small">· ${l.items.length}</span></h3>
        ${l.items.map((it) => `<div class="wk-card" draggable="true" data-card="${esc(it.id)}">
          <p class="name"><button type="button" class="link-btn" data-wk="open-item" data-board="${esc(b.id)}" data-id="${esc(it.id)}">${esc(it.name)}</button>${U.exBadge(it)}</p>
          <p class="meta">${esc((b.groups.find((g) => g.id === it.groupId) || {}).name || '')}${pc && it.values[pc.id] ? ' · ' + esc(it.values[pc.id]) : ''}${dc && it.values[dc.id] ? ' · due ' + esc(C.fmtAt(it.values[dc.id])) : ''}</p>
          <div class="wk-meta">${itemMeta(it)}</div>
          ${cellInput(b, k.col, it, 'kb')}</div>`).join('') || '<p class="muted small">Empty</p>'}</div>`).join('')}</div>`;
  }
  function filterBar(b) {
    const sc = W.firstCol(b, 'status'), f = S().f, tags = W.allTags(b);
    return `<div class="soc-filters wk-filters" id="wk-filters">
      <input type="search" id="wk-search" data-key="wk-search" value="${esc(f.q)}" placeholder="Search items, notes, tags…" aria-label="Search items">
      ${sc ? `<label>Status <select data-wk-change="filter" data-k="status" aria-label="Filter by status"><option value="">All</option>${sc.labels.map((l) => `<option value="${esc(l.id)}" ${f.status === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}<option value="__none" ${f.status === '__none' ? 'selected' : ''}>No status</option></select></label>` : ''}
      <label>Person <select data-wk-change="filter" data-k="person" aria-label="Filter by person"><option value="">Anyone</option>${U.peopleList().map((p) => `<option ${f.person === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}<option value="__none" ${f.person === '__none' ? 'selected' : ''}>Unassigned</option></select></label>
      ${tags.length ? `<label>Tag <select data-wk-change="filter" data-k="tag" aria-label="Filter by tag"><option value="">Any</option>${tags.map((t) => `<option ${f.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : ''}
      <label>Sort <select data-wk-change="filter" data-k="sortCol" aria-label="Sort by"><option value="">Manual order</option><option value="name" ${f.sortCol === 'name' ? 'selected' : ''}>Item name</option>${b.columns.map((c) => `<option value="${esc(c.id)}" ${f.sortCol === c.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label>
      ${f.sortCol ? `<button type="button" class="btn ghost sm" data-wk="sort-dir" aria-label="Sort direction">${f.sortDir === 'desc' ? '↓ Desc' : '↑ Asc'}</button>` : ''}
      ${f.q || f.status || f.person || f.tag || f.sortCol ? '<button type="button" class="btn ghost sm" data-wk="filter-clear">Clear</button>' : ''}
    </div>`;
  }
  function columnsEditor(b) {
    const labelEd = (c, l) => `<span class="wk-label-ed" data-label="${esc(l.id)}"><input type="color" value="${esc(l.color)}" data-wk-change="label-color" data-col="${esc(c.id)}" data-id="${esc(l.id)}" aria-label="Colour for ${esc(l.name)}"><input class="wk-label-name" value="${esc(l.name)}" data-wk-change="label-name" data-col="${esc(c.id)}" data-id="${esc(l.id)}" aria-label="Label name"><label class="small" title="Counts as done"><input type="checkbox" ${l.done ? 'checked' : ''} data-wk-change="label-done" data-col="${esc(c.id)}" data-id="${esc(l.id)}"> done</label><button type="button" class="tag-x" data-wk="label-del" data-col="${esc(c.id)}" data-id="${esc(l.id)}" aria-label="Delete label ${esc(l.name)}">×</button></span>`;
    return `<div class="card" id="wk-cols"><h3 class="card-title">Columns · ${esc(b.name)}</h3>
      <div class="table-wrap"><table class="data"><thead><tr><th>Order</th><th>Title</th><th>Type</th><th>Labels (status)</th><th></th></tr></thead><tbody>
      ${b.columns.map((c, i) => `<tr data-col-row="${esc(c.id)}"><td class="nowrap"><button type="button" class="btn ghost sm" data-wk="col-left" data-id="${esc(c.id)}" ${i === 0 ? 'disabled' : ''} aria-label="Move column earlier">▲</button><button type="button" class="btn ghost sm" data-wk="col-right" data-id="${esc(c.id)}" ${i === b.columns.length - 1 ? 'disabled' : ''} aria-label="Move column later">▼</button></td>
        <td><input class="stage-name" value="${esc(c.title)}" data-wk-change="col-title" data-id="${esc(c.id)}" aria-label="Column title"></td>
        <td>${esc((W.COL_TYPES.find((t) => t[0] === c.type) || [0, c.type])[1])}</td>
        <td>${c.type === 'status' ? `<div class="wk-labels">${c.labels.map((l) => labelEd(c, l)).join('')}</div>
          <form class="inline-form" data-wk-form="label-add" data-col="${esc(c.id)}"><input name="name" required maxlength="30" placeholder="New label" aria-label="New label name"><input type="color" name="color" value="#1d4ed8" aria-label="New label colour"><button class="btn sky sm" type="submit">Add label</button></form>` : '<span class="muted small">—</span>'}</td>
        <td><button type="button" class="btn ghost sm danger" data-wk="col-del" data-id="${esc(c.id)}">Delete</button></td></tr>`).join('')}
      </tbody></table></div>
      <form class="inline-form" data-wk-form="col-add" style="margin-top:10px"><label class="small">New column <input name="title" maxlength="40" placeholder="e.g. Priority"></label>
        <label class="small">Type <select name="type">${W.COL_TYPES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
        <button class="btn sky" type="submit">Add column</button><button type="button" class="btn ghost" data-wk="cols-toggle">Done</button></form></div>`;
  }
  const dataBadge = (has) => (has ? '<span class="badge sample">Includes EXAMPLE data</span>' : '<span class="badge info">Your data · private to this browser</span>');
  function viewBoards() {
    const bz = biz(), w = bz.work, b = U.curBoard(), s = S();
    if (b) s.boardId = b.id;
    const items = b ? W.filterItems(b, s.f) : [];
    const views = [['board', 'Board'], ['table', 'Table'], ['kanban', 'Kanban']];
    return `
      ${A.head('Boards', `Work management · <strong>${esc(bz.name)}</strong> · groups, items and columns, saved in this browser`, dataBadge(w.boards.some((x) => x.example)))}
      <datalist id="wk-people">${U.peopleList().map((p) => `<option value="${esc(p)}"></option>`).join('')}</datalist>
      <div class="wk-boardbar" id="wk-boardbar">
        <label class="small">Board <select data-wk-change="board-pick" aria-label="Choose board">${w.boards.map((x) => `<option value="${esc(x.id)}" ${b && x.id === b.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('') || '<option value="">No boards yet</option>'}</select></label>
        <button type="button" class="btn sky" data-wk="board-form">+ New board</button>
        ${b ? `<div class="wk-views" role="tablist">${views.map(([k, l]) => `<button type="button" role="tab" class="soc-tab ${s.view === k ? 'on' : ''}" aria-selected="${s.view === k}" data-wk="view" data-v="${k}">${l}</button>`).join('')}</div>` : ''}
      </div>
      ${s.boardForm ? `<div class="card"><form class="inline-form" data-wk-form="board-add"><label class="small">Board name <input name="name" required maxlength="60" placeholder="e.g. Shop fit-out" aria-label="New board name"></label><button class="btn primary" type="submit">Create board</button><button type="button" class="btn ghost" data-wk="board-form">Cancel</button></form><p class="hint">New boards start with Status, Owner, Due date, Budget, Notes and Tags columns and one group — change them under Columns.</p></div>` : ''}
      ${b ? `<div class="wk-board-title" style="--bc:${esc(b.color || '#1d4ed8')}"><span class="wk-board-dot" aria-hidden="true"></span><input class="wk-board-name" value="${esc(b.name)}" data-wk-change="board-name" data-key="bname" aria-label="Board name">${U.exBadge(b)}
          <span class="row-btns"><label class="wk-colour-pick" title="Board colour"><span class="sr-only">Board colour</span><input type="color" value="${esc(b.color || '#1d4ed8')}" data-wk-change="board-color" aria-label="Board colour"></label><button type="button" class="btn ghost sm" data-wk="cols-toggle">Columns</button>
          <form class="inline-form" data-wk-form="group-add"><input name="name" required maxlength="60" placeholder="New group" aria-label="New group name"><button class="btn ghost sm" type="submit">+ Group</button></form>
          <button type="button" class="btn ghost sm danger" data-wk="board-del">Delete board</button></span></div>
        ${s.delBoard ? `<div class="card warn-card"><p>Delete <strong>${esc(b.name)}</strong> and its ${b.items.length} item(s)? This only affects ${esc(bz.name)}.</p><div class="row-btns"><button type="button" class="btn primary" data-wk="board-del-yes">Delete board</button><button type="button" class="btn ghost" data-wk="board-del">Cancel</button></div></div>` : ''}
        ${s.colsOpen ? columnsEditor(b) : ''}
        ${filterBar(b)}
        <p class="small muted" id="wk-count">${items.length} of ${b.items.length} item${b.items.length === 1 ? '' : 's'}${s.f.sortCol ? ' · sorted (drag reorder is off while sorted)' : ' · drag ⋮⋮ or use Move… to reorder'}</p>
        <div id="wk-view" data-view="${s.view}">${s.view === 'table' ? tableView(b, items) : s.view === 'kanban' ? kanbanView(b, items) : boardView(b, items)}</div>`
        : `<div class="card">${window.HubArt ? HubArt.empty('boards', 'No boards yet', 'No boards yet for this business. Create one to start tracking work.', '<button type="button" class="btn primary" data-wk="board-form">+ Create a board</button>') : '<p>No boards yet for this business. Create one to start tracking work.</p>'}</div>`}
      <div class="row-btns" style="margin-top:16px"><button type="button" class="btn ghost sm" data-wk="reset-open">Reset boards &amp; bookings for ${esc(bz.name)}…</button></div>
      ${s.resetOpen ? `<div class="card warn-card"><p>Remove all boards, items, booking types, staff and bookings for <strong>${esc(bz.name)}</strong> in this browser? ${U.isExampleBiz(bz) ? 'The EXAMPLE board and bookings come back.' : ''} Other businesses are not touched.</p><div class="row-btns"><button type="button" class="btn primary" data-wk="reset-yes">Reset</button><button type="button" class="btn ghost" data-wk="reset-open">Cancel</button></div></div>` : ''}
      ${drawer()}`;
  }

  /* ---------- item drawer ---------- */
  function checkList(id, list, kind, label) {
    return `<ul class="wk-list" id="${id}">${list.map((x) => `<li><label><input type="checkbox" ${x.done ? 'checked' : ''} data-wk="${kind}-toggle" data-id="${esc(x.id)}" aria-label="${label}: ${esc(x.name || x.text)}"> <span class="${x.done ? 'done' : ''}">${esc(x.name || x.text)}</span></label><button type="button" class="tag-x" data-wk="${kind}-del" data-id="${esc(x.id)}" aria-label="Remove ${label.toLowerCase()}">×</button></li>`).join('')}</ul>`;
  }
  function drawer() {
    const w = U.work(), f = S().itemId && W.findItem(w, S().itemId);
    if (!f) return '';
    const { board: b, item: it } = f;
    const sp = W.progress(it.subtasks), cp = W.progress(it.checklist), crm = biz().crm;
    const ct = it.contactId && U.contactById(it.contactId), ld = it.leadId && U.leadById(it.leadId);
    const contactOpts = U.contacts().slice().sort((x, y) => x.name.localeCompare(y.name)).map((c) => `<option value="${esc(c.id)}" ${c.id === it.contactId ? 'selected' : ''}>${esc(c.name)}${c.email ? ' · ' + esc(c.email) : ''}</option>`).join('');
    const leadOpts = crm.leads.map((l) => `<option value="${esc(l.id)}" ${l.id === it.leadId ? 'selected' : ''}>${esc(l.name)} · ${esc(C.stageName(crm, l.stage))}</option>`).join('');
    return `<div class="wk-drawer-bg" data-wk="close-item"></div><aside class="wk-drawer" id="wk-item" role="dialog" aria-label="Item ${esc(it.name)}" data-item="${esc(it.id)}">
      <div class="wk-drawer-head"><div><p class="small muted">${esc(b.name)} · ${esc((b.groups.find((g) => g.id === it.groupId) || {}).name || '')}</p>
        <input class="wk-in wk-name big" value="${esc(it.name)}" data-wk-change="item-name" data-board="${esc(b.id)}" data-id="${esc(it.id)}" data-key="dr-name" aria-label="Item name">${U.exBadge(it)}</div>
        <button type="button" class="btn ghost sm" data-wk="close-item" aria-label="Close">✕ Close</button></div>
      <div class="wk-fields">${b.columns.map((c) => `<label>${esc(c.title)}${cellInput(b, c, it, 'dr')}</label>`).join('')}
        <label>Group<select data-wk-change="item-move" data-board="${esc(b.id)}" data-id="${esc(it.id)}" aria-label="Group">${b.groups.map((g) => `<option value="group:${esc(g.id)}" ${g.id === it.groupId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label></div>
      <h4 class="sub-h">Linked in CRM</h4>
      <div class="wk-fields">
        <label>Contact<select id="wk-link-contact" data-wk-change="link-contact" data-board="${esc(b.id)}" data-id="${esc(it.id)}"><option value="">— none —</option>${contactOpts}</select></label>
        <label>Lead<select id="wk-link-lead" data-wk-change="link-lead" data-board="${esc(b.id)}" data-id="${esc(it.id)}"><option value="">— none —</option>${leadOpts}</select></label></div>
      <p class="small">${ct ? `<button type="button" class="link-btn" data-crm="open-contact" data-id="${esc(ct.id)}" data-wk-close="1">Open ${esc(ct.name)}’s record</button> · shows on their timeline` : ''}${ld && !ct ? `Lead ${esc(ld.name)}${ld.contactId ? ' — shows on the lead’s contact timeline' : ''}` : ''}</p>
      <h4 class="sub-h">Subtasks <span class="muted small">${sp.done}/${sp.total}</span></h4>
      ${checkList('wk-subtasks', it.subtasks, 'sub', 'Subtask')}
      <form class="inline-form" data-wk-form="sub-add"><input name="name" required maxlength="120" placeholder="Add a subtask" aria-label="New subtask"><button class="btn sky sm" type="submit">Add</button></form>
      <h4 class="sub-h">Checklist <span class="muted small">${cp.done}/${cp.total}</span></h4>
      ${cp.total ? `<div class="wk-prog" aria-label="Checklist progress"><span style="width:${Math.round(cp.done / cp.total * 100)}%"></span></div>` : ''}
      ${checkList('wk-checklist', it.checklist, 'chk', 'Checklist')}
      <form class="inline-form" data-wk-form="chk-add"><input name="text" required maxlength="120" placeholder="Add a checklist item" aria-label="New checklist item"><button class="btn sky sm" type="submit">Add</button></form>
      <h4 class="sub-h">Comments</h4>
      <div id="wk-comments">${it.comments.map((c) => `<div class="wk-comment"><p class="small muted"><strong>${esc(c.by)}</strong> · ${esc(C.fmtAt(c.at))} (Sydney)</p><p>${esc(c.text)}</p></div>`).join('') || '<p class="muted small">No comments yet.</p>'}</div>
      <form class="crm-form one" data-wk-form="comment-add"><textarea name="text" required rows="2" maxlength="2000" placeholder="Write a comment (stays in this browser)" aria-label="New comment"></textarea><div class="row-btns"><button class="btn primary sm" type="submit">Comment</button></div></form>
      <h4 class="sub-h">Activity</h4>
      <ul class="wk-activity" id="wk-activity">${it.activity.slice().reverse().map((a) => `<li><span class="muted small">${esc(C.fmtAt(a.at))} · ${esc(a.by)}</span> ${esc(a.text)}</li>`).join('')}</ul>
      <div class="row-btns"><button type="button" class="btn ghost sm danger" data-wk="item-del" data-board="${esc(b.id)}" data-id="${esc(it.id)}">Delete item</button></div>
    </aside>`;
  }

  /* ======================= My tasks ======================= */
  const EMPTY_ART = { overdue: '🎉', today: '🌤️', upcoming: '🗓️', none: '🧘' };
  const EMPTY_KIND = { overdue: 'rocket', today: 'sun', upcoming: 'calendar', none: 'tasks' };
  const EMPTY_TXT = { overdue: 'Nothing overdue — you are on top of it', today: 'Nothing due today', upcoming: 'Nothing scheduled ahead', none: 'Every task has a date' };
  function viewMyTasks() {
    const bz = biz(), w = bz.work, M = W.myTasks(w, w.me);
    const row = (r) => {
      const sc = W.firstCol(r.board, 'status'), sp = W.progress(r.item.subtasks), cp = W.progress(r.item.checklist);
      const bk = r.done ? 'done' : W.dueBucket(r.due);
      return `<li class="task ${bk}" data-mytask="${esc(r.item.id)}">
        ${r.done ? '<span class="ux-check done" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>' : `<button type="button" class="ux-check" data-ux="done-item" data-board="${esc(r.board.id)}" data-id="${esc(r.item.id)}" aria-label="Mark “${esc(r.item.name)}” done" title="Mark done (or swipe right)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>`}
        <span class="task-main"><button type="button" class="link-btn task-title" data-wk="open-item" data-board="${esc(r.board.id)}" data-id="${esc(r.item.id)}">${esc(r.item.name)}</button>${U.exBadge(r.item)}
          <span class="muted small"> · ${esc(r.board.name)} › ${esc((r.group || {}).name || '')}</span></span>
        <span class="task-due">${bk === 'overdue' ? '<span class="badge bad">Overdue</span> ' : bk === 'today' ? '<span class="badge warn">Today</span> ' : ''}<span class="small">${r.due ? esc(C.fmtAt(r.due)) : 'No date'}</span></span>
        <span class="small task-att">${sc ? cellInput(r.board, sc, r.item, 'mt') : ''} ${sp.total ? `<span class="wk-chip">⊟ ${sp.done}/${sp.total}</span>` : ''} ${cp.total ? `<span class="wk-chip">☑ ${cp.done}/${cp.total}</span>` : ''} ${r.item.comments.length ? `<span class="wk-chip">💬 ${r.item.comments.length}</span>` : ''}</span></li>`;
    };
    const sec = (id, title, list, note) => `<div class="card" id="mt-${id}"><h3 class="card-title">${title} <span class="muted small">· ${list.length}</span></h3>${note ? `<p class="small muted">${note}</p>` : ''}${list.length ? `<ul class="task-list">${list.map(row).join('')}</ul>` : (window.HubArt ? HubArt.empty(EMPTY_KIND[id] || 'tasks', EMPTY_TXT[id] || 'Nothing here', '', id === 'today' ? '<button type="button" class="btn sm ghost" data-ux="quick-task">+ Add a task for today</button>' : '') : `<div class="ux-empty"><div class="art" aria-hidden="true">${EMPTY_ART[id] || '✨'}</div><strong>${EMPTY_TXT[id] || 'Nothing here'}</strong></div>`)}</div>`;
    return `
      ${A.head('My tasks', `Everything assigned to you across all boards · <strong>${esc(bz.name)}</strong> · due dates in Sydney time (today is ${esc(C.fmtAt(C.sydneyToday()))})`, '<span class="badge info">Across all boards</span>')}
      <div class="soc-filters"><label>I am <select id="mt-me" data-wk-change="me" aria-label="Current user">${U.peopleList().map((p) => `<option ${p === w.me ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
        <span class="muted small">Items whose Person / Owner column is <strong>${esc(w.me)}</strong>. A status marked done (e.g. “Done”) moves an item to Done.</span></div>
      ${sec('overdue', 'Overdue', M.overdue, 'Due date before today (Sydney).')}
      ${sec('today', 'Today', M.today)}
      ${sec('upcoming', 'Upcoming', M.upcoming)}
      ${sec('none', 'No due date', M.none)}
      <div class="card" id="mt-done"><h3 class="card-title">Done <span class="muted small">· ${M.done.length}</span> <button type="button" class="btn ghost sm" data-wk="mt-done">${S().mtDone ? 'Hide' : 'Show'}</button></h3>${S().mtDone ? `<ul class="task-list">${M.done.map(row).join('')}</ul>` : ''}</div>
      ${drawer()}`;
  }

  Object.assign(U, { cellInput, dataBadge, drawer });
  window.HubWorkUI = U;
  A.views.boards = viewBoards;
  A.views.mytasks = viewMyTasks;
})();
