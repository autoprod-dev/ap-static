/* Autoprod Hub v0.5.0 — CRM screens: Leads pipeline, Customers (contact records, duplicates), Follow-ups, Marketing drafts, Reports.
   Registers views on window.HubApp (app.js). Logic lives in crm.js. Everything is stored per business in this browser; nothing is sent. */
(function () {
  'use strict';
  const A = window.HubApp, C = window.HubCRM;
  const { esc, aud } = A;
  const biz = () => A.biz();
  const crm = () => biz().crm;
  const saveCrm = () => A.persistCrm(biz());
  const saveAll = () => { A.persist(biz()); A.persistCrm(biz()); };
  const $ = (s, el = document) => el.querySelector(s);

  const freshUi = () => ({
    leadQ: '', leadSource: 'all', leadOwner: 'all', leadForm: false, stagesOpen: false, delStage: '', leadEdit: '', dragOver: '',
    contactId: '', contactForm: false, fieldsOpen: false, dupOpen: false, merge: null, tlFilter: 'all',
    fuTab: 'today', fuForm: false, mkTab: 'campaigns', sendInfo: false, draft: null, resetOpen: false,
  });
  let S = freshUi();
  A.onBizChange.push(() => { S = freshUi(); });

  const val = (v) => (v == null ? '' : v);
  const fv = (fd, k) => String(fd.get(k) == null ? '' : fd.get(k)).trim();
  const dateTimeNow = () => C.sydneyNow();
  const customers = () => biz().customers;
  const contactById = (id) => customers().find((c) => c.id === id);
  const hasExample = (b) => b.crm.leads.some((l) => l.example) || b.crm.sequences.some((x) => x.example);
  const dataBadge = (b) => (hasExample(b) ? '<span class="badge sample">Includes EXAMPLE data</span>' : '<span class="badge info">Your data · private to this browser</span>');
  const exBadge = (x) => (x && x.example ? ' <span class="badge sample" title="Sample data">EXAMPLE</span>' : '');
  const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const srcBadge = (l) => `<span class="badge muted">${esc(C.sourceLabel(l.source))}</span>`;
  const stageBadge = (c, id) => { const s = C.stageById(c, id); return `<span class="badge ${s && s.kind === 'won' ? 'ok' : s && s.kind === 'lost' ? 'bad' : 'info'}">${esc(C.stageName(c, id))}</span>`; };

  function rerender(keepFocusId) {
    const pos = keepFocusId ? ($('#' + keepFocusId) || {}).selectionStart : null;
    A.render();
    if (keepFocusId) { const el = $('#' + keepFocusId); if (el) { el.focus(); if (pos != null) el.setSelectionRange(pos, pos); } }
  }
  const go = (view, patch) => { A.state.view = view; Object.assign(S, patch || {}); A.render(); window.scrollTo(0, 0); };

  /* ======================= Leads pipeline ======================= */
  function taskCountFor(c, lead) {
    const now = C.sydneyNow();
    return c.tasks.filter((t) => !t.done && (t.leadId === lead.id || (lead.contactId && t.contactId === lead.contactId && !t.leadId)) && C.dueOf(t) < now).length;
  }
  function leadCard(b, l) {
    const c = b.crm, od = taskCountFor(c, l);
    return `<div class="lead-card ${l.engKey ? 'soc-lead' : ''}" draggable="true" data-lead-id="${esc(l.id)}">
      <p class="name"><button type="button" class="link-btn" data-crm="${l.contactId ? 'open-contact' : 'edit-lead'}" data-id="${esc(l.contactId || l.id)}">${esc(l.name)}</button>${l.platform ? ' ' + A.socPlatTag(l.platform) : ''}${exBadge(l)}</p>
      <p class="meta">${srcBadge(l)}${l.sourceDetail ? ' ' + esc(l.sourceDetail) : ''}</p>
      <p class="lead-val">${aud(l.value)}${l.owner ? ` <span class="muted small">· ${esc(l.owner)}</span>` : ' <span class="muted small">· unassigned</span>'}</p>
      ${l.signal ? `<p class="meta">${esc(clip(l.signal, 90))}</p>` : ''}
      ${l.email || l.phone ? `<p class="meta">${esc(l.email)}${l.email && l.phone ? ' · ' : ''}${esc(l.phone)}</p>` : ''}
      ${od ? `<p class="meta"><span class="badge bad">${od} overdue follow-up${od === 1 ? '' : 's'}</span></p>` : ''}
      <div class="lead-actions">
        <select class="move-sel" data-crm-change="lead-move" data-id="${esc(l.id)}" aria-label="Move ${esc(l.name)} to stage">
          <option value="">Move to…</option>
          ${c.stages.filter((s) => s.id !== l.stage).map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}
        </select>
        <button type="button" class="btn ghost sm" data-crm="edit-lead" data-id="${esc(l.id)}">Edit</button>
      </div></div>`;
  }
  function stageEditor(b) {
    const c = b.crm;
    return `<div class="card" id="stage-editor">
      <h3 class="card-title">Pipeline stages · ${esc(b.name)}</h3>
      <p class="small muted">Rename, reorder, add or remove stages. <strong>Win %</strong> weights the open pipeline value in Reports. Removing a stage that has leads asks where to move them first — leads are never deleted.</p>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Order</th><th>Name</th><th>Type</th><th>Win %</th><th class="num">Leads</th><th></th></tr></thead>
        <tbody>${c.stages.map((s, i) => {
          const n = c.leads.filter((l) => l.stage === s.id).length;
          let act = `<button type="button" class="btn ghost sm" data-crm="stage-del" data-id="${esc(s.id)}" aria-label="Delete stage ${esc(s.name)}">Delete</button>`;
          if (S.delStage === s.id) {
            const others = c.stages.filter((x) => x.id !== s.id);
            const def = (others[Math.max(0, i - 1)] || others[0] || {}).id;
            act = n ? `<form class="inline-form" data-crm-form="stage-delete" data-id="${esc(s.id)}"><label class="small">Move ${n} lead${n === 1 ? '' : 's'} to
              <select name="target">${others.map((x) => `<option value="${esc(x.id)}" ${x.id === def ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
              <button class="btn primary sm" type="submit">Move leads &amp; delete</button> <button type="button" class="btn ghost sm" data-crm="stage-del-cancel">Cancel</button></form>`
              : `<form class="inline-form" data-crm-form="stage-delete" data-id="${esc(s.id)}"><span class="small">No leads here.</span> <button class="btn primary sm" type="submit">Confirm delete</button> <button type="button" class="btn ghost sm" data-crm="stage-del-cancel">Cancel</button></form>`;
          }
          return `<tr data-stage-row="${esc(s.id)}">
            <td class="nowrap"><button type="button" class="btn ghost sm" data-crm="stage-up" data-id="${esc(s.id)}" aria-label="Move ${esc(s.name)} earlier" ${i === 0 ? 'disabled' : ''}>▲</button>
              <button type="button" class="btn ghost sm" data-crm="stage-down" data-id="${esc(s.id)}" aria-label="Move ${esc(s.name)} later" ${i === c.stages.length - 1 ? 'disabled' : ''}>▼</button></td>
            <td><input class="stage-name" value="${esc(s.name)}" maxlength="40" data-crm-change="stage-rename" data-id="${esc(s.id)}" aria-label="Stage name"></td>
            <td><select data-crm-change="stage-kind" data-id="${esc(s.id)}" aria-label="Stage type for ${esc(s.name)}"><option value="open" ${s.kind === 'open' ? 'selected' : ''}>Open</option><option value="won" ${s.kind === 'won' ? 'selected' : ''}>Won (closed)</option><option value="lost" ${s.kind === 'lost' ? 'selected' : ''}>Lost (closed)</option></select></td>
            <td><input type="number" min="0" max="100" class="prob" value="${s.prob}" ${s.kind !== 'open' ? 'disabled' : ''} data-crm-change="stage-prob" data-id="${esc(s.id)}" aria-label="Win percentage for ${esc(s.name)}"></td>
            <td class="num">${n}</td><td>${act}</td></tr>`;
        }).join('')}</tbody></table></div>
      <form class="inline-form" data-crm-form="stage-add" style="margin-top:10px">
        <label class="small">New stage <input name="name" required maxlength="40" placeholder="e.g. Proposal sent"></label>
        <label class="small">Type <select name="kind"><option value="open">Open</option><option value="won">Won (closed)</option><option value="lost">Lost (closed)</option></select></label>
        <button class="btn sky" type="submit">Add stage</button>
        <button type="button" class="btn ghost" data-crm="stages-toggle">Done</button>
      </form></div>`;
  }
  function contactOptions(sel) {
    return '<option value="">— none —</option>' + customers().slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}${c.email ? ' · ' + esc(c.email) : ''}</option>`).join('');
  }
  function sourceOptions(sel) { return C.SOURCES.map(([k, l]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${l}</option>`).join(''); }
  function leadForm(b) {
    const c = b.crm;
    return `<div class="card"><h3 class="card-title">Add lead</h3>
      <form class="crm-form" data-crm-form="lead-add">
        <label>Name<input name="name" required></label>
        <label>Email<input name="email" type="email"></label>
        <label>Phone<input name="phone"></label>
        <label>Source<select name="source">${sourceOptions('manual')}</select></label>
        <label>Value (A$)<input name="value" type="number" min="0" step="0.01" value="0"></label>
        <label>Owner<input name="owner" list="owner-list" placeholder="Who looks after this?"></label>
        <label>Stage<select name="stage">${c.stages.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label>
        <label>Notes<input name="signal" placeholder="What did they ask for?"></label>
        <label class="check wide"><input type="checkbox" name="mkcontact" checked> Also keep them as a CRM contact (matched by email if one exists)</label>
        <div class="row-btns wide"><button class="btn primary" type="submit">Add lead</button><button type="button" class="btn ghost" data-crm="lead-form-toggle">Cancel</button></div>
      </form></div>`;
  }
  function leadPanel(b) {
    const c = b.crm, l = c.leads.find((x) => x.id === S.leadEdit);
    if (!l) return '';
    const tasks = c.tasks.filter((t) => t.leadId === l.id);
    return `<div class="card" id="lead-panel"><h3 class="card-title">Lead · ${esc(l.name)}${exBadge(l)}</h3>
      <form class="crm-form" data-crm-form="lead-save" data-id="${esc(l.id)}">
        <label>Name<input name="name" required value="${esc(l.name)}"></label>
        <label>Email<input name="email" type="email" value="${esc(l.email)}"></label>
        <label>Phone<input name="phone" value="${esc(l.phone)}"></label>
        <label>Source<select name="source">${sourceOptions(l.source)}</select></label>
        <label>Value (A$)<input name="value" type="number" min="0" step="0.01" value="${esc(l.value)}"></label>
        <label>Owner<input name="owner" list="owner-list" value="${esc(l.owner)}"></label>
        <label>Stage<select name="stage">${c.stages.map((s) => `<option value="${esc(s.id)}" ${s.id === l.stage ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
        <label>CRM contact<select name="contactId">${contactOptions(l.contactId)}</select></label>
        <label class="wide">Notes<input name="signal" value="${esc(l.signal)}"></label>
        <div class="row-btns wide">
          <button class="btn primary" type="submit">Save lead</button>
          ${l.contactId ? `<button type="button" class="btn sky" data-crm="open-contact" data-id="${esc(l.contactId)}">Open contact record</button>` : `<button type="button" class="btn sky" data-crm="lead-make-contact" data-id="${esc(l.id)}">Create CRM contact from lead</button>`}
          <button type="button" class="btn ghost" data-crm="lead-close">Close</button>
          <button type="button" class="btn ghost danger" data-crm="lead-delete" data-id="${esc(l.id)}">Delete lead</button>
        </div>
      </form>
      <h4 class="sub-h">Follow-ups for this lead</h4>
      ${tasks.length ? taskList(b, tasks, false) : '<p class="muted small">None yet.</p>'}
      <form class="inline-form" data-crm-form="task-add" data-lead="${esc(l.id)}">
        <label class="small">Follow-up <input name="title" required placeholder="e.g. Call back"></label>
        <label class="small">Due (Sydney)${window.HubDate.input({ name: 'due', iso: C.addDays(C.sydneyToday(), 1) + 'T09:00', withTime: true, required: true, label: 'Due date and time (Sydney, dd/mm/yyyy, 24-hour)' })}</label>
        <button class="btn sky" type="submit">Add follow-up</button></form>
    </div>`;
  }
  function viewLeads() {
    const b = biz(), c = b.crm;
    const q = S.leadQ.trim().toLowerCase();
    const owners = Array.from(new Set(c.leads.map((l) => l.owner).filter(Boolean))).sort();
    const show = (l) => (S.leadSource === 'all' || l.source === S.leadSource) && (S.leadOwner === 'all' || (S.leadOwner === '__none' ? !l.owner : l.owner === S.leadOwner))
      && (!q || [l.name, l.email, l.phone, l.signal, l.owner, l.sourceDetail].join(' ').toLowerCase().includes(q));
    const shown = c.leads.filter(show);
    const r = C.report(c);
    return `
      ${A.head('Leads pipeline', `Stage board for <strong>${esc(b.name)}</strong> · ${c.leads.length} lead${c.leads.length === 1 ? '' : 's'} · open ${aud(r.pipeline)} · weighted ${aud(r.weighted)}`, dataBadge(b))}
      <datalist id="owner-list">${c.owners.concat(Array.from(new Set(c.leads.map((l) => l.owner).filter(Boolean)))).filter((v, i, a) => a.indexOf(v) === i).map((o) => `<option value="${esc(o)}"></option>`).join('')}</datalist>
      <p class="note">Drag a card to another stage, or use <strong>Move to…</strong> on the card (works with keyboard and touch). Promoting a comment or DM from the feed below adds a card in the first stage and links a CRM contact.</p>
      <div class="search-row">
        <input id="lead-search" type="search" placeholder="Search name, email, owner, notes…" value="${esc(S.leadQ)}" aria-label="Search leads">
        <select data-crm-change="lead-filter-source" aria-label="Filter by source"><option value="all">All sources</option>${C.SOURCES.map(([k, l]) => `<option value="${k}" ${S.leadSource === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select data-crm-change="lead-filter-owner" aria-label="Filter by owner"><option value="all">All owners</option><option value="__none" ${S.leadOwner === '__none' ? 'selected' : ''}>Unassigned</option>${owners.map((o) => `<option value="${esc(o)}" ${S.leadOwner === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>
        <button type="button" class="btn primary" data-crm="lead-form-toggle">+ Add lead</button>
        <button type="button" class="btn sky" data-crm="stages-toggle">Edit stages</button>
      </div>
      ${S.leadForm ? leadForm(b) : ''}
      ${S.stagesOpen ? stageEditor(b) : ''}
      ${leadPanel(b)}
      <div class="pipeline pipeline-crm" id="pipeline">
        ${c.stages.map((s) => {
          const ls = shown.filter((l) => l.stage === s.id), tot = ls.reduce((a, l) => a + l.value, 0);
          return `<div class="pipe-col kind-${s.kind}" data-stage-id="${esc(s.id)}" aria-label="${esc(s.name)} stage">
            <h3>${esc(s.name)} · <span class="stage-count">${ls.length}</span></h3>
            <p class="col-total">${aud(tot)}${s.kind === 'open' ? ` · ${s.prob}%` : ''}</p>
            ${ls.map((l) => leadCard(b, l)).join('') || '<p class="muted small drop-hint">Drop a lead here</p>'}
          </div>`;
        }).join('')}
      </div>
      ${(S.leadQ || S.leadSource !== 'all' || S.leadOwner !== 'all') && shown.length !== c.leads.length ? `<p class="hint">Filters on: showing ${shown.length} of ${c.leads.length} leads.</p>` : ''}
      <div style="margin-top:12px">${A.socFeed(b)}</div>
      <div class="card" style="margin-top:12px"><h3 class="card-title">CRM data for ${esc(b.name)}</h3>
        <p class="small muted">Stored only in this browser. ${hasExample(b) ? 'EXAMPLE leads, follow-ups and marketing drafts came with this sample business.' : ''}</p>
        ${S.resetOpen ? `<p class="small"><strong>Reset all CRM data (stages, leads, follow-ups, timeline notes, segments, campaigns, sequences) for ${esc(b.name)}?</strong> Contacts and Square data are kept.</p>
          <div class="row-btns"><button type="button" class="btn primary" data-crm="crm-reset-go">Yes, reset CRM data</button><button type="button" class="btn ghost" data-crm="crm-reset-cancel">Cancel</button></div>`
          : '<div class="row-btns"><button type="button" class="btn ghost" data-crm="crm-reset">Reset CRM data for this business…</button></div>'}
      </div>`;
  }

  /* ======================= Customers / CRM contact record ======================= */
  const TL_LABEL = { note: 'Note', call: 'Call', email: 'Email', social: 'Social', order: 'Square order', system: 'Activity', work: 'Board item', booking: 'Booking' };
  const TL_FILTERS = [['all', 'Everything'], ['note', 'Notes'], ['call', 'Calls'], ['email', 'Emails'], ['social', 'Social'], ['order', 'Orders'], ['work', 'Board items'], ['booking', 'Bookings'], ['system', 'Activity']];
  function tagChips(c, withRemove) {
    return (c.tags || []).map((t) => `<span class="tag">${esc(t)}${withRemove ? ` <button type="button" class="tag-x" data-crm="tag-remove" data-id="${esc(c.id)}" data-tag="${esc(t)}" aria-label="Remove tag ${esc(t)}">×</button>` : ''}</span>`).join(' ') || '<span class="muted small">no tags</span>';
  }
  function fieldInput(def, c) {
    const v = ((c.custom || {})[def.id]);
    if (def.type === 'date') return `<label>${esc(def.label)}${window.HubDate.input({ name: 'cf_' + def.id, iso: val(v), label: def.label + ' (dd/mm/yyyy)' })}</label>`;
    return `<label>${esc(def.label)}<input name="cf_${esc(def.id)}" type="${def.type === 'number' ? 'number' : 'text'}" step="any" value="${esc(val(v))}"></label>`;
  }
  function fieldsPanel(b) {
    const c = b.crm;
    return `<div class="card" id="fields-panel"><h3 class="card-title">Custom fields · ${esc(b.name)}</h3>
      <p class="small muted">Field definitions belong to this business; every contact record gets the same fields.</p>
      ${c.fieldDefs.length ? `<ul class="plain">${c.fieldDefs.map((d) => `<li><strong>${esc(d.label)}</strong> <span class="badge muted">${esc((C.FIELD_TYPES.find((t) => t[0] === d.type) || [0, d.type])[1])}</span>
        <button type="button" class="btn ghost sm" data-crm="field-del" data-id="${esc(d.id)}">Remove</button></li>`).join('')}</ul>` : '<p class="muted small">No custom fields yet.</p>'}
      <form class="inline-form" data-crm-form="field-add">
        <label class="small">New field <input name="label" required maxlength="40" placeholder="e.g. Preferred contact time"></label>
        <label class="small">Type <select name="type">${C.FIELD_TYPES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
        <button class="btn sky" type="submit">Add field</button> <button type="button" class="btn ghost" data-crm="fields-toggle">Close</button></form></div>`;
  }
  function contactForm() {
    return `<div class="card"><h3 class="card-title">Add contact</h3>
      <form class="crm-form" data-crm-form="contact-add">
        <label>Name<input name="name" required></label><label>Email<input name="email" type="email"></label><label>Phone<input name="phone"></label>
        <label>Company<input name="company"></label><label>Tags (comma separated)<input name="tags" placeholder="e.g. VIP, Wholesale"></label>
        <div class="row-btns wide"><button class="btn primary" type="submit">Add contact</button><button type="button" class="btn ghost" data-crm="contact-form-toggle">Cancel</button></div>
      </form></div>`;
  }
  const contactDesc = (c) => `<strong>${esc(c.name)}</strong>${c.company && c.company !== c.name ? ' · ' + esc(c.company) : ''}<br><span class="muted small">${esc(c.email || 'no email')} · ${esc(c.phone || 'no phone')}${c.tags && c.tags.length ? ' · ' + esc(c.tags.join(', ')) : ''}</span>`;
  function dupPanel(b) {
    const c = b.crm, dups = C.findDuplicates(b.customers, c.dismissed);
    if (S.merge) return mergePanel(b);
    return `<div class="card" id="dup-panel"><h3 class="card-title">Likely duplicates · ${dups.length}</h3>
      <p class="small muted">Suggested by matching email, phone number or name. Nothing merges until you review the preview and confirm.</p>
      ${dups.length ? dups.map((p) => `<div class="dup-row" data-dup="${esc(p.key)}">
          <div class="dup-pair"><div>${contactDesc(p.a)}</div><div class="dup-vs">⇄</div><div>${contactDesc(p.b)}</div></div>
          <div class="row-btns">${p.reasons.map((r) => `<span class="badge warn">${esc(r)}</span>`).join(' ')}
            <button type="button" class="btn primary sm" data-crm="merge-review" data-a="${esc(p.a.id)}" data-b="${esc(p.b.id)}">Review &amp; merge</button>
            <button type="button" class="btn ghost sm" data-crm="dup-dismiss" data-key="${esc(p.key)}">Not a duplicate</button></div></div>`).join('') : '<p class="muted small">No likely duplicates found.</p>'}
      <div class="row-btns"><button type="button" class="btn ghost" data-crm="dup-toggle">Close</button></div></div>`;
  }
  const whereFrom = (c) => [c.squareId ? 'Square ID ' + c.squareId : (c.source === 'social' ? 'from social' : c.source === 'square' ? 'Square' : 'added manually'), c.email || c.phone || 'no email'].join(' · ');
  function mergePanel(b) {
    const m = S.merge, c = b.crm;
    const A_ = contactById(m.a), B_ = contactById(m.b);
    if (!A_ || !B_) { S.merge = null; return ''; }
    const pv = C.mergePreview({ customers: b.customers, sales: b.sales }, c, m.primary, m.primary === m.a ? m.b : m.a, b.socialData.engagement);
    if (!pv) { S.merge = null; return ''; }
    const mc = pv.merged, other = m.primary === m.a ? B_ : A_, prim = m.primary === m.a ? A_ : B_;
    const ctx = (x) => C.timelineFor(x, { crm: c, sales: b.sales, engagement: b.socialData.engagement }).length;
    const leadsOf = (x) => c.leads.filter((l) => l.contactId === x.id).length;
    const row = (label, a, bb, res) => `<tr><th scope="row">${label}</th><td>${a}</td><td>${bb}</td><td><strong>${res}</strong></td></tr>`;
    return `<div class="card" id="merge-panel"><h3 class="card-title">Merge preview</h3>
      <p class="small muted">Pick the record to keep. Blank fields on it are filled from the other; tags, timeline, leads, follow-ups and Square orders are combined; the other record is removed.</p>
      <div class="merge-pick">
        <label><input type="radio" name="primary" data-crm-change="merge-primary" value="${esc(A_.id)}" ${m.primary === A_.id ? 'checked' : ''}> Keep the first: ${esc(A_.name)} (${esc(whereFrom(A_))})</label>
        <label><input type="radio" name="primary" data-crm-change="merge-primary" value="${esc(B_.id)}" ${m.primary === B_.id ? 'checked' : ''}> Keep the second: ${esc(B_.name)} (${esc(whereFrom(B_))})</label>
      </div>
      <div class="table-wrap"><table class="data" id="merge-table">
        <thead><tr><th></th><th>${esc(prim.name)} (kept)</th><th>${esc(other.name)} (removed)</th><th>After merge</th></tr></thead><tbody>
        ${row('Name', esc(prim.name), esc(other.name), esc(mc.name))}
        ${row('Email', esc(prim.email || '—'), esc(other.email || '—'), esc(mc.email || '—'))}
        ${row('Phone', esc(prim.phone || '—'), esc(other.phone || '—'), esc(mc.phone || '—'))}
        ${row('Tags', esc((prim.tags || []).join(', ') || '—'), esc((other.tags || []).join(', ') || '—'), esc((mc.tags || []).join(', ') || '—'))}
        ${row('Timeline entries', ctx(prim), ctx(other), pv.after.timeline)}
        ${row('Leads', leadsOf(prim), leadsOf(other), pv.after.leads)}
        ${row('Square orders', C.ordersFor(prim, b.sales).length, C.ordersFor(other, b.sales).length, pv.after.orders)}
        ${row('Follow-ups', c.tasks.filter((t) => t.contactId === prim.id).length, c.tasks.filter((t) => t.contactId === other.id).length, pv.after.tasks)}
        </tbody></table></div>
      <p class="hint">A note is added to the timeline recording the merge and any differing email, phone or name that was not kept.</p>
      <div class="row-btns"><button type="button" class="btn primary" data-crm="merge-go">Merge contacts</button><button type="button" class="btn ghost" data-crm="merge-cancel">Cancel</button></div></div>`;
  }
  function viewCustomers() {
    const b = biz(), c = b.crm;
    if (S.contactId && contactById(S.contactId)) return viewContact(b, contactById(S.contactId));
    const q = A.state.customerQuery.trim().toLowerCase();
    const salesBy = {};
    (b.sales || []).forEach((s) => { if (s.contactId) salesBy[s.contactId] = (salesBy[s.contactId] || 0) + 1; });
    const rows = b.customers.filter((x) => !q || [x.name, x.email, x.phone, x.notes, x.company, (x.tags || []).join(' ')].join(' ').toLowerCase().includes(q));
    const hasSq = b.customers.some((x) => x.source === 'square' || (x.tags || []).includes('Square'));
    const dups = C.findDuplicates(b.customers, c.dismissed).length;
    const now = C.sydneyNow();
    return `
      ${A.head('Customers', `CRM contacts for <strong>${esc(b.name)}</strong>`, A.squareBadge(b.customers))}
      <div class="search-row">
        <input id="cust-search" type="search" placeholder="Search name, email, tag, notes…" value="${esc(A.state.customerQuery)}">
        <button type="button" class="btn primary" data-crm="contact-form-toggle">+ Add contact</button>
        <button type="button" class="btn ${dups ? 'warnbtn' : ''}" data-crm="dup-toggle" id="btn-dups">Find duplicates${dups ? ` (${dups})` : ''}</button>
        <button type="button" class="btn" data-crm="fields-toggle">Custom fields${c.fieldDefs.length ? ` (${c.fieldDefs.length})` : ''}</button>
        <button type="button" class="btn sky" data-nav="integrations">Import from Square</button>
      </div>
      ${S.contactForm ? contactForm() : ''}
      ${S.fieldsOpen ? fieldsPanel(b) : ''}
      ${S.dupOpen || S.merge ? dupPanel(b) : ''}
      <div class="table-wrap">
        <table class="data" id="contacts-table">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Tags</th><th>Leads</th>${hasSq ? '<th class="num">Visits</th><th class="num">Spend</th><th class="num">Sales</th>' : ''}<th>Notes</th><th>Last contact</th></tr></thead>
          <tbody>
            ${rows.map((x) => {
              const ls = c.leads.filter((l) => l.contactId === x.id), od = c.tasks.filter((t) => !t.done && t.contactId === x.id && C.dueOf(t) < now).length;
              return `<tr>
              <td><button type="button" class="link-btn" data-crm="open-contact" data-id="${esc(x.id)}">${esc(x.name)}</button>${x.company && x.company !== x.name ? `<br><span class="muted small">${esc(x.company)}</span>` : ''}${od ? ` <span class="badge bad">${od} overdue</span>` : ''}</td>
              <td>${esc(x.email)}</td><td>${esc(x.phone)}</td>
              <td>${(x.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join(' ') || '<span class="muted">—</span>'}</td>
              <td>${ls.map((l) => stageBadge(c, l.stage)).join(' ') || '<span class="muted">—</span>'}</td>
              ${hasSq ? `<td class="num">${x.visits != null ? esc(x.visits) : '—'}</td><td class="num">${x.totalSpend != null ? aud(x.totalSpend) : '—'}</td><td class="num">${salesBy[x.id] || 0}</td>` : ''}
              <td>${esc(x.notes)}</td><td>${esc(C.fmtLoose(x.last, false))}</td></tr>`;
            }).join('') || `<tr><td colspan="${hasSq ? 10 : 7}">${b.customers.length ? 'No matches' : (window.HubArt ? HubArt.empty('people', 'No customers yet', 'No customers yet — import your Square customers export, add a contact, or promote a comment from the Leads feed.', '<button type="button" class="btn sm primary" data-nav="integrations">Import from Square</button>') : 'No customers yet — import your Square customers export, add a contact, or promote a comment from the Leads feed.')}</td></tr>`}
          </tbody>
        </table>
      </div>
      <p class="hint">${rows.length} of ${b.customers.length} contacts${hasSq ? ' · Square-tagged contacts came from CSV import' : ''} · click a name for the full record and timeline.</p>`;
  }
  function viewContact(b, ct) {
    const c = b.crm;
    const wk = window.HubWorkUI ? window.HubWorkUI.timelineCtx(b, ct) : {};
    const tl = C.timelineFor(ct, Object.assign({ crm: c, sales: b.sales, engagement: b.socialData.engagement }, wk));
    const shownTl = tl.filter((t) => S.tlFilter === 'all' || t.type === S.tlFilter);
    const leads = c.leads.filter((l) => l.contactId === ct.id);
    const tasks = c.tasks.filter((t) => t.contactId === ct.id);
    const orders = C.ordersFor(ct, b.sales);
    const spent = orders.reduce((a, s) => a + (s.total != null ? s.total : (s.net || 0)), 0);
    return `
      ${A.head(esc(ct.name), `Contact record · <strong>${esc(b.name)}</strong>${ct.company && ct.company !== ct.name ? ' · ' + esc(ct.company) : ''}`, A.squareBadge([ct]))}
      <div class="row-btns"><button type="button" class="btn ghost" data-crm="contact-back">← All customers</button>
        <button type="button" class="btn ghost danger" data-crm="contact-delete" data-id="${esc(ct.id)}">Delete contact</button></div>
      <div class="contact-grid">
        <div class="card" id="contact-details">
          <h3 class="card-title">Details</h3>
          <form class="crm-form one" data-crm-form="contact-save" data-id="${esc(ct.id)}">
            <label>Name<input name="name" required value="${esc(ct.name)}"></label>
            <label>Email<input name="email" type="email" value="${esc(ct.email)}"></label>
            <label>Phone<input name="phone" value="${esc(ct.phone)}"></label>
            <label>Company<input name="company" value="${esc(ct.company)}"></label>
            ${c.fieldDefs.length ? '<p class="small muted" style="margin:6px 0 0">Custom fields</p>' + c.fieldDefs.map((d) => fieldInput(d, ct)).join('') : ''}
            <div class="row-btns"><button class="btn primary" type="submit">Save details</button></div>
          </form>
          ${!c.fieldDefs.length ? '<p class="hint">No custom fields yet — add business-level fields from the Customers list (Custom fields).</p>' : ''}
          <h4 class="sub-h">Tags</h4>
          <p id="contact-tags">${tagChips(ct, true)}</p>
          <form class="inline-form" data-crm-form="tag-add" data-id="${esc(ct.id)}"><label class="small"><input name="tag" required maxlength="30" placeholder="Add a tag" list="tag-list" aria-label="New tag"></label>
            <datalist id="tag-list">${C.allTags(b.customers).map((t) => `<option value="${esc(t)}"></option>`).join('')}</datalist><button class="btn sky sm" type="submit">Add tag</button></form>
        </div>
        <div>
          <div class="card"><h3 class="card-title">Leads</h3>
            ${leads.length ? leads.map((l) => `<div class="mini-row"><strong>${esc(l.name)}</strong> ${stageBadge(c, l.stage)} ${srcBadge(l)} <span class="muted small">${aud(l.value)}${l.owner ? ' · ' + esc(l.owner) : ''}</span>
              <button type="button" class="btn ghost sm" data-crm="edit-lead" data-id="${esc(l.id)}">Open</button></div>`).join('') : '<p class="muted small">No leads linked to this contact.</p>'}
            <form class="inline-form" data-crm-form="lead-for-contact" data-id="${esc(ct.id)}"><label class="small">Value (A$) <input name="value" type="number" min="0" step="0.01" value="0" style="width:90px"></label>
              <button class="btn sky sm" type="submit">Add as lead (${esc(c.stages[0].name)})</button></form>
          </div>
          <div class="card"><h3 class="card-title">Follow-ups</h3>
            ${tasks.length ? taskList(b, tasks, false) : '<p class="muted small">No follow-ups.</p>'}
            <form class="inline-form" data-crm-form="task-add" data-contact="${esc(ct.id)}">
              <label class="small">Follow-up <input name="title" required placeholder="e.g. Send quote"></label>
              <label class="small">Due (Sydney)${window.HubDate.input({ name: 'due', iso: C.addDays(C.sydneyToday(), 1) + 'T09:00', withTime: true, required: true, label: 'Due date and time (Sydney, dd/mm/yyyy, 24-hour)' })}</label>
              <button class="btn sky sm" type="submit">Add follow-up</button></form>
          </div>
          <div class="card"><h3 class="card-title">Square orders</h3>
            <p class="small">${orders.length ? `<strong>${orders.length}</strong> order${orders.length === 1 ? '' : 's'} · ${aud(spent)} collected` : '<span class="muted">No Square orders linked to this contact.</span>'}${ct.visits != null ? ` · Square says ${ct.visits} visits${ct.totalSpend != null ? ', ' + aud(ct.totalSpend) + ' spend' : ''}` : ''}</p>
          </div>
        </div>
      </div>
      <div class="card" id="timeline-card"><h3 class="card-title">Timeline</h3>
        <form class="crm-form log-form" data-crm-form="timeline-add" data-id="${esc(ct.id)}">
          <label>Log<select name="type"><option value="note">Note</option><option value="call">Call</option><option value="email">Email</option></select></label>
          <label>When (Sydney)${window.HubDate.input({ name: 'at', iso: dateTimeNow(), withTime: true, label: 'When (Sydney, dd/mm/yyyy, 24-hour)' })}</label>
          <label class="wide">Details<input name="text" required placeholder="What happened?" aria-label="Timeline details"></label>
          <div class="row-btns wide"><button class="btn primary" type="submit">Add to timeline</button></div>
        </form>
        <div class="soc-filters"><label>Show <select data-crm-change="tl-filter" aria-label="Filter timeline">${TL_FILTERS.map(([k, l]) => `<option value="${k}" ${S.tlFilter === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <span class="muted small">${shownTl.length} of ${tl.length} entries · social interactions come from your social imports, orders from Square sales</span></div>
        <div class="timeline" id="timeline">
          ${shownTl.map((t) => `<div class="tl-item tl-${t.type}" data-tl="${esc(t.type)}">
            <div class="tl-top"><span class="badge ${t.type === 'order' || t.type === 'booking' ? 'ok' : t.type === 'social' || t.type === 'work' ? 'info' : t.type === 'system' ? 'muted' : 'warn'}">${TL_LABEL[t.type] || t.type}</span>
              ${t.platform ? A.socPlatTag(t.platform) + ' <span class="badge muted">' + (t.kind === 'dm' ? 'DM' : 'Comment') + '</span>' : ''}
              ${t.type === 'order' && t.amount != null ? `<strong>${aud(t.amount)}</strong>` : ''}
              <span class="muted small">${esc(C.fmtAt(t.at))}</span>
              ${t.manual ? `<button type="button" class="tag-x" data-crm="tl-delete" data-id="${esc(t.id)}" aria-label="Delete entry">×</button>` : ''}</div>
            <p class="tl-text">${t.type === 'work' ? `<button type="button" class="link-btn" data-wk="open-item" data-board="${esc(t.boardId)}" data-id="${esc(t.itemId)}">${esc(t.text)}</button> <span class="muted small">on ${esc(t.boardName)}${t.status ? ' · ' + esc(t.status) : ''}${t.due ? ' · due ' + esc(C.fmtAt(t.due)) : ''}</span>` : t.type === 'booking' ? `<button type="button" class="link-btn${t.cancelled ? ' struck' : ''}" data-wk="open-booking" data-id="${esc(t.bookingId)}">${esc(t.text)}</button>` : esc(t.text)}${t.postRef ? ` <span class="muted small">on “${esc(clip(t.postRef, 50))}”</span>` : ''}${t.txnId ? ` <code>${esc(t.txnId)}</code>` : ''}</p></div>`).join('') || (window.HubArt ? HubArt.empty('timeline', 'Nothing here yet.', 'Notes, calls, orders, bookings and social replies for this contact show up here.', '') : '<p class="muted small">Nothing here yet.</p>')}
        </div></div>`;
  }

  /* ======================= Follow-ups ======================= */
  function attachLabel(b, t) {
    const l = t.leadId && b.crm.leads.find((x) => x.id === t.leadId), ct = t.contactId && contactById(t.contactId);
    const bits = [];
    if (l) bits.push(`Lead: <button type="button" class="link-btn" data-crm="edit-lead" data-id="${esc(l.id)}">${esc(l.name)}</button>`);
    if (ct) bits.push(`Contact: <button type="button" class="link-btn" data-crm="open-contact" data-id="${esc(ct.id)}">${esc(ct.name)}</button>`);
    return bits.join(' · ') || '<span class="muted">not attached</span>';
  }
  function taskList(b, tasks, showAttach) {
    const now = C.sydneyNow();
    return `<ul class="task-list">${tasks.slice().sort((a, c) => (C.dueOf(a) < C.dueOf(c) ? -1 : 1)).map((t) => {
      const st = C.taskBucket(t, now);
      return `<li class="task ${st}" data-task="${esc(t.id)}">
        <label class="task-main"><input type="checkbox" data-crm="task-toggle" data-id="${esc(t.id)}" ${t.done ? 'checked' : ''} aria-label="Mark done: ${esc(t.title)}">
          <span class="task-title ${t.done ? 'done' : ''}">${esc(t.title)}</span>${exBadge(t)}</label>
        <span class="task-due">${st === 'overdue' ? '<span class="badge bad">Overdue</span> ' : st === 'today' ? '<span class="badge warn">Today</span> ' : ''}<span class="small">${esc(C.fmtAt(t.due))}</span></span>
        ${showAttach !== false ? `<span class="small task-att">${attachLabel(b, t)}</span>` : ''}
        <button type="button" class="tag-x" data-crm="task-delete" data-id="${esc(t.id)}" aria-label="Delete follow-up">×</button></li>`;
    }).join('')}</ul>`;
  }
  function viewFollowups() {
    const b = biz(), c = b.crm, L = C.taskLists(c.tasks);
    const tabs = [['today', 'Today'], ['overdue', 'Overdue'], ['upcoming', 'Upcoming'], ['done', 'Done']];
    const list = L[S.fuTab] || [];
    const now = C.sydneyNow();
    return `
      ${A.head('Follow-ups', `Tasks and reminders for <strong>${esc(b.name)}</strong> · now ${esc(C.fmtAt(now))} Sydney time`, dataBadge(b))}
      <p class="note">All times are Sydney time. <strong>Today</strong> lists everything due today (including anything whose time has passed); <strong>Overdue</strong> lists everything past its due time. Reminders show in the Hub only — nothing is emailed or texted.</p>
      <div class="grid-stats">
        <div class="stat"><p class="label">Overdue</p><p class="value" id="fu-n-overdue">${L.overdue.length}</p><p class="delta ${L.overdue.length ? 'down' : 'flat'}">needs attention</p></div>
        <div class="stat"><p class="label">Due today</p><p class="value" id="fu-n-today">${L.today.length}</p><p class="delta flat">Sydney time</p></div>
        <div class="stat"><p class="label">Upcoming</p><p class="value">${L.upcoming.length}</p><p class="delta flat">later than today</p></div>
      </div>
      <div class="row-btns"><button type="button" class="btn primary" data-crm="fu-form-toggle">+ Add follow-up</button></div>
      ${S.fuForm ? `<div class="card"><h3 class="card-title">New follow-up</h3>
        <form class="crm-form" data-crm-form="task-add">
          <label>What<input name="title" required placeholder="e.g. Call Sample Iris about the cake order"></label>
          <label>Due (Sydney)${window.HubDate.input({ name: 'due', iso: now.slice(0, 10) + 'T17:00', withTime: true, required: true, label: 'Due date and time (Sydney, dd/mm/yyyy, 24-hour)' })}</label>
          <label>Attach to<select name="attach"><option value="">— nothing —</option>
            <optgroup label="Leads">${c.leads.map((l) => `<option value="lead:${esc(l.id)}">${esc(l.name)} (${esc(C.stageName(c, l.stage))})</option>`).join('')}</optgroup>
            <optgroup label="Contacts">${b.customers.map((x) => `<option value="contact:${esc(x.id)}">${esc(x.name)}</option>`).join('')}</optgroup></select></label>
          <label>Notes<input name="notes"></label>
          <div class="row-btns wide"><button class="btn primary" type="submit">Add follow-up</button><button type="button" class="btn ghost" data-crm="fu-form-toggle">Cancel</button></div>
        </form></div>` : ''}
      <div class="soc-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="soc-tab ${S.fuTab === k ? 'on' : ''}" aria-selected="${S.fuTab === k}" data-crm="fu-tab" data-tab="${k}">${l} <span class="count">${L[k].length}</span></button>`).join('')}</div>
      <div class="card" id="fu-list">${list.length ? taskList(b, list, true) : (window.HubArt ? HubArt.empty(S.fuTab === 'done' ? 'tasks' : 'inbox', S.fuTab === 'done' ? 'Nothing completed yet.' : 'Nothing here — nice.', S.fuTab === 'done' ? 'Ticked-off follow-ups land here.' : 'No follow-ups in this list.', '<button type="button" class="btn sm primary" data-ux="quick-fu">+ Add a follow-up</button>') : `<p class="muted small">${S.fuTab === 'done' ? 'Nothing completed yet.' : 'Nothing here — nice.'}</p>`)}</div>`;
  }

  /* ======================= Marketing (drafts only) ======================= */
  function segSummary(c, sg) {
    const bits = [];
    if ((sg.tags || []).length) bits.push('Tag ' + (sg.tagMode === 'all' ? 'all of' : 'any of') + ': ' + sg.tags.join(', '));
    if ((sg.stages || []).length) bits.push('Stage: ' + sg.stages.map((id) => C.stageName(c, id)).join(', '));
    return bits.join(' · ') || 'Everyone (no filters)';
  }
  function recipLine(b, sg, channel) {
    const r = C.recipientPreview(b.crm, b.customers, sg, channel);
    return `<p class="recip small" data-recipients="${r.eligible.length}"><strong>${r.eligible.length}</strong> would receive this ${channel === 'sms' ? 'SMS' : 'email'}
      <span class="muted">· ${r.matched} in segment${r.noAddress ? ` · ${r.noAddress} without ${channel === 'sms' ? 'a mobile number' : 'an email address'}` : ''}${r.optedOut ? ` · ${r.optedOut} opted out` : ''}</span>
      ${r.eligible.length ? `<br><span class="muted small">${esc(r.eligible.slice(0, 6).map((p) => p.name).join(', '))}${r.eligible.length > 6 ? ` +${r.eligible.length - 6} more` : ''}</span>` : ''}</p>`;
  }
  function segmentForm(b, d) {
    const known = C.allTags(b.customers);
    const tags = known.concat((d.tags || []).filter((t) => !known.includes(t)));
    const r = C.recipientPreview(b.crm, b.customers, d, 'email'), rs = C.recipientPreview(b.crm, b.customers, d, 'sms');
    return `<div class="card" id="segment-form"><h3 class="card-title">${S.draft.id ? 'Edit' : 'New'} segment</h3>
      <form class="crm-form" data-crm-form="segment-save" data-id="${esc(S.draft.id)}">
        <label class="wide">Name<input name="name" required value="${esc(d.name)}"></label>
        <fieldset class="wide"><legend>Tags</legend>${tags.map((t) => `<label class="check"><input type="checkbox" name="tag" value="${esc(t)}" ${(d.tags || []).includes(t) ? 'checked' : ''} data-crm-change="draft-sync"> ${esc(t)}</label>`).join('') || '<span class="muted small">No tags in this business yet.</span>'}
          <div class="small"><label class="check"><input type="radio" name="tagMode" value="any" ${d.tagMode !== 'all' ? 'checked' : ''} data-crm-change="draft-sync"> Match any tag</label>
          <label class="check"><input type="radio" name="tagMode" value="all" ${d.tagMode === 'all' ? 'checked' : ''} data-crm-change="draft-sync"> Match all tags</label></div></fieldset>
        <fieldset class="wide"><legend>Lead stage</legend>${b.crm.stages.map((s) => `<label class="check"><input type="checkbox" name="stage" value="${esc(s.id)}" ${(d.stages || []).includes(s.id) ? 'checked' : ''} data-crm-change="draft-sync"> ${esc(s.name)}</label>`).join('')}</fieldset>
        <div class="wide recip-box" id="segment-preview"><strong>Recipient preview:</strong> <span id="seg-count">${r.matched}</span> in segment · ${r.eligible.length} with an email · ${rs.eligible.length} with a mobile number
          ${r.matched ? `<br><span class="muted small">${esc(C.segmentMatches(b.crm, b.customers, d).slice(0, 8).map((p) => p.name).join(', '))}${r.matched > 8 ? ` +${r.matched - 8} more` : ''}</span>` : ''}</div>
        <div class="row-btns wide"><button class="btn primary" type="submit">Save segment</button><button type="button" class="btn ghost" data-crm="draft-cancel">Cancel</button></div>
      </form></div>`;
  }
  function campaignForm(b, d) {
    const r = C.recipientPreview(b.crm, b.customers, b.crm.segments.find((s) => s.id === d.segmentId), d.channel);
    const sample = r.eligible[0] || { name: 'Alex Sample' };
    const previewBody = C.fillFields(d.body, sample, b.name);
    return `<div class="card" id="campaign-form"><h3 class="card-title">${S.draft.id ? 'Edit' : 'New'} campaign draft</h3>
      <form class="crm-form" data-crm-form="campaign-save" data-id="${esc(S.draft.id)}">
        <label>Name<input name="name" required value="${esc(d.name)}"></label>
        <label>Channel<select name="channel" data-crm-change="draft-sync"><option value="email" ${d.channel !== 'sms' ? 'selected' : ''}>Email</option><option value="sms" ${d.channel === 'sms' ? 'selected' : ''}>SMS</option></select></label>
        <label>Send to segment<select name="segmentId" data-crm-change="draft-sync"><option value="">Everyone</option>${b.crm.segments.map((s) => `<option value="${esc(s.id)}" ${s.id === d.segmentId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
        ${d.channel !== 'sms' ? `<label class="wide">Subject<input name="subject" value="${esc(d.subject)}"></label>` : ''}
        <label class="wide">Message<textarea name="body" rows="5" data-crm-change="draft-sync">${esc(d.body)}</textarea></label>
        <p class="small muted wide">Merge fields: <code>{{first_name}}</code> <code>{{name}}</code> <code>{{business}}</code>${d.channel === 'sms' ? ` · ${String(d.body || '').length} characters = ${C.smsParts(d.body)} SMS part${C.smsParts(d.body) === 1 ? '' : 's'}` : ''}</p>
        <div class="wide recip-box">${recipLine(b, b.crm.segments.find((s) => s.id === d.segmentId), d.channel)}
          <div class="msg-preview"><span class="muted small">Preview for ${esc(sample.name)}${d.channel !== 'sms' ? ' · Subject: ' + esc(C.fillFields(d.subject, sample, b.name)) : ''}</span><p>${esc(previewBody).replace(/\n/g, '<br>') || '<span class="muted">(empty)</span>'}</p></div></div>
        <div class="row-btns wide"><button class="btn primary" type="submit">Save draft</button><button type="button" class="btn ghost" data-crm="draft-cancel">Cancel</button></div>
      </form></div>`;
  }
  function sequenceForm(b, d) {
    const sg = b.crm.segments.find((s) => s.id === d.segmentId);
    const sch = C.sequenceSchedule(d.steps);
    return `<div class="card" id="sequence-form"><h3 class="card-title">${S.draft.id ? 'Edit' : 'New'} sequence</h3>
      <form class="crm-form" data-crm-form="sequence-save" data-id="${esc(S.draft.id)}">
        <label>Name<input name="name" required value="${esc(d.name)}"></label>
        <label>Enrol segment<select name="segmentId" data-crm-change="draft-sync"><option value="">Everyone</option>${b.crm.segments.map((s) => `<option value="${esc(s.id)}" ${s.id === d.segmentId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
        <div class="wide steps">${d.steps.map((s, i) => `<div class="step" data-step="${i}">
          <div class="step-head"><strong>Step ${i + 1}</strong> <span class="badge info">${esc(sch[i].label)}</span>
            <span class="row-btns" style="margin:0 0 0 auto">
              <button type="button" class="btn ghost sm" data-crm="step-up" data-i="${i}" aria-label="Move step ${i + 1} earlier" ${i === 0 ? 'disabled' : ''}>▲</button>
              <button type="button" class="btn ghost sm" data-crm="step-down" data-i="${i}" aria-label="Move step ${i + 1} later" ${i === d.steps.length - 1 ? 'disabled' : ''}>▼</button>
              <button type="button" class="btn ghost sm danger" data-crm="step-del" data-i="${i}" aria-label="Remove step ${i + 1}" ${d.steps.length <= 1 ? 'disabled' : ''}>Remove</button></span></div>
          <div class="step-row">
            <label>Channel<select name="s${i}_channel" data-crm-change="draft-sync"><option value="email" ${s.channel !== 'sms' ? 'selected' : ''}>Email</option><option value="sms" ${s.channel === 'sms' ? 'selected' : ''}>SMS</option></select></label>
            <label>${i === 0 ? 'Wait after enrolment' : 'Wait after previous step'}<span class="delay"><input name="s${i}_delayN" type="number" min="0" max="365" value="${esc(s.delayN)}" aria-label="Delay amount step ${i + 1}" data-crm-change="draft-sync">
              <select name="s${i}_delayUnit" aria-label="Delay unit step ${i + 1}" data-crm-change="draft-sync"><option value="hours" ${s.delayUnit === 'hours' ? 'selected' : ''}>hours</option><option value="days" ${s.delayUnit === 'days' ? 'selected' : ''}>days</option></select></span></label>
          </div>
          ${s.channel !== 'sms' ? `<label class="wide">Subject<input name="s${i}_subject" value="${esc(s.subject)}"></label>` : ''}
          <label class="wide">Message<textarea name="s${i}_body" rows="3">${esc(s.body)}</textarea></label>
          ${s.channel === 'sms' ? `<p class="small muted">${String(s.body || '').length} characters = ${C.smsParts(s.body)} SMS part${C.smsParts(s.body) === 1 ? '' : 's'}</p>` : ''}
        </div>`).join('')}
          <button type="button" class="btn sky" data-crm="step-add">+ Add step</button></div>
        <div class="wide recip-box"><strong>Schedule (draft):</strong>
          <ol class="schedule" id="seq-schedule">${d.steps.map((s, i) => `<li>${esc(sch[i].label)} — ${s.channel === 'sms' ? 'SMS' : 'Email'}${s.channel !== 'sms' && s.subject ? ': “' + esc(clip(s.subject, 50)) + '”' : ''}</li>`).join('')}</ol>
          ${recipLine(b, sg, d.steps[0].channel)}<p class="small muted">Count is for step 1's channel; later steps use their own channel's addresses.</p></div>
        <div class="row-btns wide"><button class="btn primary" type="submit">Save sequence</button><button type="button" class="btn ghost" data-crm="draft-cancel">Cancel</button></div>
      </form></div>`;
  }
  function viewMarketing() {
    const b = biz(), c = b.crm;
    const tabs = [['campaigns', 'Campaigns'], ['sequences', 'Sequences'], ['segments', 'Segments']];
    const nCount = { campaigns: c.campaigns.length, sequences: c.sequences.length, segments: c.segments.length };
    let body = '';
    if (S.draft && S.draft.tab === S.mkTab) {
      body = S.mkTab === 'segments' ? segmentForm(b, S.draft.data) : S.mkTab === 'campaigns' ? campaignForm(b, S.draft.data) : sequenceForm(b, S.draft.data);
    } else if (S.mkTab === 'segments') {
      body = `<div class="row-btns"><button type="button" class="btn primary" data-crm="draft-new">+ New segment</button></div>` + (c.segments.map((sg) => `<div class="card" data-segment="${esc(sg.id)}"><h3 class="card-title">${esc(sg.name)}${exBadge(sg)}</h3>
        <p class="small">${esc(segSummary(c, sg))}</p>${recipLine(b, sg, 'email')}${recipLine(b, sg, 'sms')}
        <div class="row-btns"><button type="button" class="btn sm" data-crm="draft-edit" data-id="${esc(sg.id)}">Edit</button><button type="button" class="btn ghost sm danger" data-crm="mk-delete" data-id="${esc(sg.id)}">Delete</button></div></div>`).join('') || '<p class="muted small">No segments yet. A segment picks contacts by tag and / or lead stage.</p>');
    } else if (S.mkTab === 'sequences') {
      body = `<div class="row-btns"><button type="button" class="btn primary" data-crm="draft-new">+ New sequence</button></div>` + (c.sequences.map((sq) => {
        const sch = C.sequenceSchedule(sq.steps), sg = c.segments.find((s) => s.id === sq.segmentId);
        return `<div class="card" data-sequence="${esc(sq.id)}"><h3 class="card-title">${esc(sq.name)}${exBadge(sq)} <span class="badge muted">Draft · not sending</span></h3>
        <p class="small muted">Enrol: ${esc(sg ? sg.name : 'Everyone')} · ${sq.steps.length} step${sq.steps.length === 1 ? '' : 's'}</p>
        <ol class="schedule">${sq.steps.map((s, i) => `<li><strong>${esc(sch[i].label)}</strong> — ${s.channel === 'sms' ? 'SMS' : 'Email'} (${esc(C.delayLabel(s.delayN, s.delayUnit).toLowerCase())})${s.subject ? ': “' + esc(clip(s.subject, 50)) + '”' : ''}</li>`).join('')}</ol>
        ${recipLine(b, sg, sq.steps[0].channel)}
        <div class="row-btns"><button type="button" class="btn sm" data-crm="draft-edit" data-id="${esc(sq.id)}">Edit</button><button type="button" class="btn ghost sm danger" data-crm="mk-delete" data-id="${esc(sq.id)}">Delete</button></div></div>`;
      }).join('') || (window.HubArt ? HubArt.empty('megaphone', 'No sequences yet', 'No sequences yet. A sequence is a set of follow-up messages with waits between them.', '') : '<p class="muted small">No sequences yet. A sequence is a set of follow-up messages with waits between them.</p>'));
    } else {
      body = `<div class="row-btns"><button type="button" class="btn primary" data-crm="draft-new">+ New campaign draft</button></div>` + (c.campaigns.map((cp) => {
        const sg = c.segments.find((s) => s.id === cp.segmentId);
        return `<div class="card" data-campaign="${esc(cp.id)}"><h3 class="card-title">${esc(cp.name)}${exBadge(cp)} <span class="badge muted">${esc(cp.status || 'Draft')} · not sent</span></h3>
        <p class="small muted">${cp.channel === 'sms' ? 'SMS' : 'Email'} · to ${esc(sg ? sg.name : 'Everyone')}${cp.subject ? ' · Subject: ' + esc(cp.subject) : ''}</p>
        <p class="small msg-snip">${esc(clip(cp.body, 160))}</p>${recipLine(b, sg, cp.channel)}
        <div class="row-btns"><button type="button" class="btn sm" data-crm="draft-edit" data-id="${esc(cp.id)}">Edit</button>
          <button type="button" class="btn sm" disabled title="Needs a sending provider — later">Send (not available)</button>
          <button type="button" class="btn ghost sm danger" data-crm="mk-delete" data-id="${esc(cp.id)}">Delete</button></div></div>`;
      }).join('') || '<p class="muted small">No campaign drafts yet.</p>');
    }
    return `
      ${A.head('Marketing', `Email and SMS drafts, sequences and segments for <strong>${esc(b.name)}</strong>`, dataBadge(b))}
      <div class="card soc-live" id="send-card"><p class="small" style="margin:0"><strong>Draft only — nothing is sent.</strong> Campaigns and sequences are saved as drafts in this browser.
        <button type="button" class="btn sky sm" data-crm="send-info" id="btn-connect-sending">Connect sending (later)</button></p>
        ${S.sendInfo ? `<div id="send-info" class="small" style="margin-top:8px"><p><strong>Sending is not connected.</strong> To actually send email or SMS, Autoprod Hub will need a sending provider connected later (for example an email service and an SMS gateway), with sender verification, unsubscribe handling and your approval first.</p>
          <p class="muted">There is no key or token field here on purpose: the Hub does not ask for, accept or store provider credentials in this prototype, and no message can leave it.</p></div>` : ''}</div>
      <div class="soc-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="soc-tab ${S.mkTab === k ? 'on' : ''}" aria-selected="${S.mkTab === k}" data-crm="mk-tab" data-tab="${k}">${l} <span class="count">${nCount[k]}</span></button>`).join('')}</div>
      ${body}`;
  }

  /* ======================= Reports ======================= */
  const pct = (r) => (r == null ? '—' : (r * 100).toFixed(1) + '%');
  function bars(id, rows, colour, fmt, label) {
    const W = 640, rowH = 30, left = 170, right = 120, H = rows.length * rowH + 8;
    const max = Math.max(1, ...rows.map((r) => r.value));
    return `<svg id="${id}" class="rep-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
      ${rows.map((r, i) => {
        const w = Math.round((W - left - right) * r.value / max), y = 4 + i * rowH;
        return `<text class="axis" x="${left - 8}" y="${y + 17}" text-anchor="end">${esc(clip(r.label, 26))}</text>
          <rect x="${left}" y="${y + 3}" width="${Math.max(w, r.value > 0 ? 2 : 0)}" height="${rowH - 10}" rx="4" fill="${r.colour || colour}" data-value="${r.value}"><title>${esc(r.label)}: ${esc(fmt(r.value))}</title></rect>
          <text class="axis" x="${left + w + 6}" y="${y + 17}">${esc(fmt(r.value))}</text>`;
      }).join('')}</svg>`;
  }
  function viewReports() {
    const b = biz(), c = b.crm, r = C.report(c);
    const colourFor = (k) => (k === 'won' ? '#047857' : k === 'lost' ? '#b91c1c' : '#0ea5e9');
    return `
      ${A.head('Reports', `Pipeline reporting for <strong>${esc(b.name)}</strong>`, dataBadge(b))}
      ${r.total ? '' : '<p class="note">No leads yet — numbers appear once leads are added or promoted.</p>'}
      <div class="grid-stats">
        <div class="stat"><p class="label">Pipeline value (open leads)</p><p class="value" id="rep-pipeline">${aud(r.pipeline)}</p><p class="delta flat">${r.open} open lead${r.open === 1 ? '' : 's'}</p></div>
        <div class="stat"><p class="label">Weighted pipeline</p><p class="value" id="rep-weighted">${aud(r.weighted)}</p><p class="delta flat">value × stage win %</p></div>
        <div class="stat"><p class="label">Won</p><p class="value" id="rep-won">${aud(r.wonValue)}</p><p class="delta up">${r.won} lead${r.won === 1 ? '' : 's'}</p></div>
        <div class="stat"><p class="label">Lost</p><p class="value" id="rep-lost">${aud(r.lostValue)}</p><p class="delta down">${r.lost} lead${r.lost === 1 ? '' : 's'}</p></div>
        <div class="stat"><p class="label">Conversion</p><p class="value" id="rep-conv">${pct(r.conv)}</p><p class="delta flat">won ÷ all ${r.total} leads · win rate ${pct(r.winRate)} of closed</p></div>
      </div>
      <div class="card"><h3 class="card-title">Conversion by stage</h3>
        <div class="table-wrap"><table class="data" id="rep-stage-table">
          <thead><tr><th>Stage</th><th class="num">Win %</th><th class="num">In stage now</th><th class="num">Value now</th><th class="num">Reached stage</th><th class="num">% of all leads</th><th class="num">From previous stage</th></tr></thead>
          <tbody>${r.byStage.map((s) => `<tr data-stage="${esc(s.id)}"><td>${esc(s.name)}${s.kind !== 'open' ? ` <span class="badge ${s.kind === 'won' ? 'ok' : 'bad'}">${s.kind}</span>` : ''}</td>
            <td class="num">${s.kind === 'open' ? s.prob + '%' : '—'}</td><td class="num">${s.count}</td><td class="num">${aud(s.value)}</td>
            <td class="num">${s.reached == null ? '—' : s.reached}</td><td class="num">${pct(s.pctAll)}</td><td class="num">${pct(s.fromPrev)}</td></tr>`).join('')}</tbody></table></div>
        ${bars('rep-stage-chart', r.byStage.map((s) => ({ label: s.name, value: s.reached == null ? s.count : s.reached, colour: colourFor(s.kind) })), '#0ea5e9', (v) => v + ' lead' + (v === 1 ? '' : 's'), 'Leads reached each stage')}
        <p class="hint">“Reached” counts leads that are, or ever were, in that open stage or further along; won leads count as having passed every open stage. Won and lost rows show leads currently there.</p></div>
      <div class="card"><h3 class="card-title">Conversion by source</h3>
        <div class="table-wrap"><table class="data" id="rep-source-table">
          <thead><tr><th>Source</th><th class="num">Leads</th><th class="num">Open</th><th class="num">Won</th><th class="num">Lost</th><th class="num">Open value</th><th class="num">Won value</th><th class="num">Conversion</th><th class="num">Win rate (closed)</th></tr></thead>
          <tbody>${r.bySource.map((s) => `<tr data-source="${s.source}"><td>${esc(s.label)}</td><td class="num">${s.count}</td><td class="num">${s.open}</td><td class="num">${s.won}</td><td class="num">${s.lost}</td><td class="num">${aud(s.openValue)}</td><td class="num">${aud(s.wonValue)}</td><td class="num">${pct(s.conv)}</td><td class="num">${pct(s.winRate)}</td></tr>`).join('')}</tbody></table></div>
        ${bars('rep-source-chart', r.bySource.map((s) => ({ label: s.label + ' · open value', value: s.openValue })), '#0ea5e9', (v) => aud(v), 'Open pipeline value by source')}
        ${bars('rep-source-won-chart', r.bySource.map((s) => ({ label: s.label + ' · won value', value: s.wonValue })), '#047857', (v) => aud(v), 'Won value by source')}
        <p class="hint">Conversion = won ÷ all leads from that source. Win rate = won ÷ (won + lost). ${hasExample(b) ? 'Sample leads are labelled EXAMPLE.' : ''}</p></div>`;
  }

  /* ======================= actions ======================= */
  const toast = A.toast;
  const newContact = (f) => Object.assign({ id: 'ct_' + C.newId(''), name: '', email: '', phone: '', company: '', notes: '', last: '', tags: [], source: 'manual', custom: {} }, f);
  function findContactByEmail(email) { email = C.lc(email); return email ? customers().find((x) => C.lc(x.email) === email) : null; }

  /* Read the open marketing form into the draft so re-renders keep what was typed. */
  function syncDraft() {
    const form = $('form[data-crm-form="campaign-save"], form[data-crm-form="sequence-save"], form[data-crm-form="segment-save"]');
    if (!form || !S.draft) return;
    const fd = new FormData(form), d = S.draft.data, kind = form.getAttribute('data-crm-form');
    d.name = fv(fd, 'name');
    if (kind === 'segment-save') { d.tags = fd.getAll('tag'); d.tagMode = fv(fd, 'tagMode') || 'any'; d.stages = fd.getAll('stage'); }
    else if (kind === 'campaign-save') { d.channel = fv(fd, 'channel') || 'email'; d.segmentId = fv(fd, 'segmentId'); if (fd.has('subject')) d.subject = String(fd.get('subject')); d.body = String(fd.get('body') || ''); }
    else {
      d.segmentId = fv(fd, 'segmentId');
      d.steps.forEach((s, i) => {
        s.channel = fv(fd, 's' + i + '_channel') || s.channel; s.delayN = Math.max(0, Math.min(365, parseInt(fd.get('s' + i + '_delayN'), 10) || 0)); s.delayUnit = fv(fd, 's' + i + '_delayUnit') || s.delayUnit;
        if (fd.has('s' + i + '_subject')) s.subject = String(fd.get('s' + i + '_subject')); s.body = String(fd.get('s' + i + '_body') || '');
      });
    }
  }
  const stepBlank = (n, unit) => ({ id: C.newId('s'), channel: 'email', delayN: n, delayUnit: unit, subject: '', body: 'Hi {{first_name}},\n\n' });

  const ACTIONS = {
    'open-contact': (t) => go('customers', { contactId: t.dataset.id, tlFilter: 'all' }),
    'contact-back': () => { S.contactId = ''; },
    'edit-lead': (t) => go('leads', { leadEdit: t.dataset.id }),
    'lead-close': () => { S.leadEdit = ''; },
    'lead-form-toggle': () => { S.leadForm = !S.leadForm; },
    'stages-toggle': () => { S.stagesOpen = !S.stagesOpen; S.delStage = ''; },
    'stage-up': (t) => { C.moveStageOrder(crm(), t.dataset.id, -1); saveCrm(); },
    'stage-down': (t) => { C.moveStageOrder(crm(), t.dataset.id, 1); saveCrm(); },
    'stage-del': (t) => { S.delStage = t.dataset.id; },
    'stage-del-cancel': () => { S.delStage = ''; },
    'lead-delete': (t) => {
      const l = crm().leads.find((x) => x.id === t.dataset.id); if (!l) return;
      if (!window.confirm('Delete the lead “' + l.name + '”? The contact record (if any) is kept.')) return false;
      crm().leads = crm().leads.filter((x) => x !== l); crm().tasks.forEach((k) => { if (k.leadId === l.id) k.leadId = ''; });
      S.leadEdit = ''; saveCrm(); toast('Lead deleted');
    },
    'lead-make-contact': (t) => {
      const b = biz(), l = b.crm.leads.find((x) => x.id === t.dataset.id); if (!l) return;
      let ct = findContactByEmail(l.email);
      if (!ct) { ct = newContact({ name: l.name, email: l.email, phone: l.phone, tags: [C.sourceLabel(l.source)], source: l.source === 'social' ? 'social' : 'manual', last: C.fmtAt(C.sydneyToday(), false) }); b.customers.push(ct); }
      l.contactId = ct.id; C.logTimeline(b.crm, ct.id, 'system', 'Linked to lead (' + C.stageName(b.crm, l.stage) + ')', { leadId: l.id });
      saveAll(); toast('Linked to CRM contact ' + ct.name);
    },
    'crm-reset': () => { S.resetOpen = true; },
    'crm-reset-cancel': () => { S.resetOpen = false; },
    'crm-reset-go': () => { A.resetCrm(biz()); S = freshUi(); toast('CRM data reset for ' + biz().name); },
    'contact-form-toggle': () => { S.contactForm = !S.contactForm; },
    'fields-toggle': () => { S.fieldsOpen = !S.fieldsOpen; },
    'dup-toggle': () => { S.dupOpen = !S.dupOpen; S.merge = null; },
    'dup-dismiss': (t) => { crm().dismissed.push(t.dataset.key); saveCrm(); toast('Marked as not a duplicate'); },
    'merge-review': (t) => { S.merge = { a: t.dataset.a, b: t.dataset.b, primary: t.dataset.a }; S.dupOpen = true; },
    'merge-cancel': () => { S.merge = null; },
    'merge-go': () => {
      const b = biz(), m = S.merge; if (!m) return;
      const res = C.mergeContacts({ customers: b.customers, sales: b.sales }, b.crm, m.primary, m.primary === m.a ? m.b : m.a);
      if (res.error) { toast(res.error); return; }
      saveAll(); S.merge = null;
      toast('Merged — ' + res.leads + ' lead(s), ' + res.sales + ' order(s), ' + res.timeline + ' timeline entr' + (res.timeline === 1 ? 'y' : 'ies') + ' combined');
    },
    'field-del': (t) => {
      const b = biz(), d = b.crm.fieldDefs.find((x) => x.id === t.dataset.id); if (!d) return;
      if (!window.confirm('Remove the custom field “' + d.label + '” and its values on every contact in ' + b.name + '?')) return false;
      b.crm.fieldDefs = b.crm.fieldDefs.filter((x) => x !== d); b.customers.forEach((c) => { if (c.custom) delete c.custom[d.id]; }); saveAll();
    },
    'tag-remove': (t) => { const c = contactById(t.dataset.id); if (!c) return; c.tags = (c.tags || []).filter((x) => x !== t.dataset.tag); A.persist(biz()); },
    'tl-delete': (t) => { const c = crm(); c.timeline = c.timeline.filter((x) => x.id !== t.dataset.id); saveCrm(); },
    'contact-delete': (t) => {
      const b = biz(), ct = contactById(t.dataset.id); if (!ct) return;
      if (!window.confirm('Delete ' + ct.name + ' from ' + b.name + '? Their leads stay on the board (unlinked) and Square sales stay in Sales.')) return false;
      b.customers = b.customers.filter((x) => x !== ct); b.sales.forEach((s) => { if (s.contactId === ct.id) s.contactId = ''; });
      C.reconcile(b.crm, b.customers); saveAll(); S.contactId = ''; toast('Contact deleted');
    },
    'task-toggle': (t) => { C.toggleTask(crm(), t.dataset.id); saveCrm(); },
    'task-delete': (t) => { const c = crm(); c.tasks = c.tasks.filter((x) => x.id !== t.dataset.id); saveCrm(); },
    'fu-tab': (t) => { S.fuTab = t.dataset.tab; },
    'fu-form-toggle': () => { S.fuForm = !S.fuForm; },
    'mk-tab': (t) => { S.mkTab = t.dataset.tab; S.draft = null; },
    'send-info': () => { S.sendInfo = !S.sendInfo; },
    'draft-cancel': () => { S.draft = null; },
    'draft-new': () => {
      const tab = S.mkTab;
      const data = tab === 'segments' ? { name: '', tags: [], tagMode: 'any', stages: [] }
        : tab === 'campaigns' ? { name: '', channel: 'email', segmentId: '', subject: '', body: 'Hi {{first_name}},\n\n' }
          : { name: '', segmentId: '', steps: [stepBlank(0, 'hours')] };
      S.draft = { tab, kind: tab, id: '', data };
    },
    'draft-edit': (t) => {
      const tab = S.mkTab, x = crm()[tab].find((y) => y.id === t.dataset.id); if (!x) return;
      S.draft = { tab, kind: tab, id: x.id, data: C.clone(x) };
    },
    'mk-delete': (t) => {
      const c = crm(), tab = S.mkTab, x = c[tab].find((y) => y.id === t.dataset.id); if (!x) return;
      if (!window.confirm('Delete “' + x.name + '”?')) return false;
      c[tab] = c[tab].filter((y) => y !== x);
      if (tab === 'segments') { c.campaigns.forEach((k) => { if (k.segmentId === x.id) k.segmentId = ''; }); c.sequences.forEach((k) => { if (k.segmentId === x.id) k.segmentId = ''; }); }
      saveCrm();
    },
    'step-add': () => { syncDraft(); S.draft.data.steps.push(stepBlank(2, 'days')); },
    'step-del': (t) => { syncDraft(); S.draft.data.steps.splice(+t.dataset.i, 1); },
    'step-up': (t) => { syncDraft(); const s = S.draft.data.steps, i = +t.dataset.i; if (i > 0) { const x = s[i]; s[i] = s[i - 1]; s[i - 1] = x; } },
    'step-down': (t) => { syncDraft(); const s = S.draft.data.steps, i = +t.dataset.i; if (i < s.length - 1) { const x = s[i]; s[i] = s[i + 1]; s[i + 1] = x; } },
  };

  const CHANGE = {
    'lead-move': (t) => {
      if (!t.value) return false;
      const b = biz(), l = b.crm.leads.find((x) => x.id === t.dataset.id);
      if (l && C.moveLead(b.crm, l.id, t.value)) { saveCrm(); toast(l.name + ' moved to ' + C.stageName(b.crm, t.value)); }
    },
    'lead-filter-source': (t) => { S.leadSource = t.value; },
    'lead-filter-owner': (t) => { S.leadOwner = t.value; },
    'stage-rename': (t) => { const r = C.renameStage(crm(), t.dataset.id, t.value); if (r.error) toast(r.error); else saveCrm(); },
    'stage-kind': (t) => { const r = C.setStageKind(crm(), t.dataset.id, t.value); if (r.error) toast(r.error); else saveCrm(); },
    'stage-prob': (t) => { C.setStageProb(crm(), t.dataset.id, t.value); saveCrm(); },
    'tl-filter': (t) => { S.tlFilter = t.value; },
    'merge-primary': (t) => { if (S.merge) S.merge.primary = t.value; },
    'draft-sync': () => { syncDraft(); },
  };

  function moveViaDrop(leadId, stageId) {
    const b = biz(), l = b.crm.leads.find((x) => x.id === leadId);
    if (l && C.moveLead(b.crm, leadId, stageId)) { saveCrm(); toast(l.name + ' moved to ' + C.stageName(b.crm, stageId)); }
  }

  /* choosing Customers in the menu always returns to the list, not the last open record */
  document.addEventListener('click', (e) => {
    const nv = e.target.closest('[data-nav]');
    if (nv && nv.getAttribute('data-nav') === 'customers') { S.contactId = ''; S.merge = null; }
  }, true);
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-crm]');
    if (!t || t.disabled) return;
    const fn = ACTIONS[t.dataset.crm];
    if (!fn) return;
    if (fn(t, e) === false) return;
    rerender();
  });
  document.addEventListener('change', (e) => {
    const t = e.target.closest ? e.target.closest('[data-crm-change]') : null;
    if (!t) return;
    const fn = CHANGE[t.getAttribute('data-crm-change')];
    if (fn && fn(t, e) !== false) rerender();
  });
  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'lead-search') { S.leadQ = e.target.value; rerender('lead-search'); }
  });
  /* drag and drop (mouse); the “Move to…” control covers keyboard and touch */
  document.addEventListener('dragstart', (e) => {
    const card = e.target.closest && e.target.closest('.lead-card[data-lead-id]');
    if (!card) return;
    e.dataTransfer.setData('text/plain', card.getAttribute('data-lead-id')); e.dataTransfer.effectAllowed = 'move';
    card.classList.add('dragging');
  });
  document.addEventListener('dragend', (e) => {
    const card = e.target.closest && e.target.closest('.lead-card'); if (card) card.classList.remove('dragging');
    document.querySelectorAll('.pipe-col.over').forEach((c) => c.classList.remove('over'));
  });
  document.addEventListener('dragover', (e) => {
    const col = e.target.closest && e.target.closest('.pipe-col[data-stage-id]');
    if (!col) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    if (!col.classList.contains('over')) { document.querySelectorAll('.pipe-col.over').forEach((c) => c.classList.remove('over')); col.classList.add('over'); }
  });
  document.addEventListener('drop', (e) => {
    const col = e.target.closest && e.target.closest('.pipe-col[data-stage-id]');
    if (!col) return;
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    if (id) { moveViaDrop(id, col.getAttribute('data-stage-id')); rerender(); }
  });

  /* ---------- form submits ---------- */
  const FORMS = {
    'stage-add': (fd) => {
      const r = C.addStage(crm(), fv(fd, 'name'), fv(fd, 'kind') || 'open');
      if (r.error) { toast(r.error); return false; }
      saveCrm(); toast('Stage added');
    },
    'stage-delete': (fd, form) => {
      const r = C.deleteStage(crm(), form.getAttribute('data-id'), fv(fd, 'target'));
      if (r.error) { toast(r.error); return false; }
      S.delStage = ''; saveCrm(); toast('Stage removed' + (r.moved ? ' · ' + r.moved + ' lead' + (r.moved === 1 ? '' : 's') + ' moved' : ''));
    },
    'lead-add': (fd) => {
      const b = biz();
      const f = { name: fv(fd, 'name'), email: fv(fd, 'email'), phone: fv(fd, 'phone'), source: fv(fd, 'source'), value: fv(fd, 'value'), owner: fv(fd, 'owner'), stage: fv(fd, 'stage'), signal: fv(fd, 'signal') };
      if (!f.name) return false;
      let ct = findContactByEmail(f.email);
      if (!ct && fd.get('mkcontact')) {
        ct = newContact({ name: f.name, email: f.email, phone: f.phone, tags: [C.sourceLabel(f.source)], source: f.source === 'social' ? 'social' : 'manual', last: C.fmtAt(C.sydneyToday(), false) });
        b.customers.push(ct); A.persist(b);
      }
      f.contactId = ct ? ct.id : '';
      C.addLead(b.crm, f); saveCrm(); S.leadForm = false; toast('Lead added to ' + C.stageName(b.crm, f.stage || b.crm.stages[0].id));
    },
    'lead-save': (fd, form) => {
      const b = biz(), l = b.crm.leads.find((x) => x.id === form.getAttribute('data-id')); if (!l) return false;
      const oldStage = l.stage;
      Object.assign(l, { name: fv(fd, 'name') || l.name, email: fv(fd, 'email'), phone: fv(fd, 'phone'), source: fv(fd, 'source'), value: C.num(fv(fd, 'value')), owner: fv(fd, 'owner'), signal: fv(fd, 'signal'), contactId: fv(fd, 'contactId') });
      if (l.owner && !b.crm.owners.includes(l.owner)) b.crm.owners.push(l.owner);
      const ns = fv(fd, 'stage'); if (ns && ns !== oldStage) C.moveLead(b.crm, l.id, ns);
      saveCrm(); toast('Lead saved');
    },
    'lead-for-contact': (fd, form) => {
      const b = biz(), ct = contactById(form.getAttribute('data-id')); if (!ct) return false;
      C.addLead(b.crm, { name: ct.name, contactId: ct.id, email: ct.email, phone: ct.phone, source: ct.source === 'square' ? 'square' : ct.source === 'social' ? 'social' : 'manual', value: fv(fd, 'value'), stage: b.crm.stages[0].id });
      saveCrm(); toast('Lead added to the pipeline');
    },
    'contact-add': (fd) => {
      const b = biz(), name = fv(fd, 'name'); if (!name) return false;
      const ct = newContact({ name, email: fv(fd, 'email'), phone: fv(fd, 'phone'), company: fv(fd, 'company'), tags: fv(fd, 'tags').split(',').map((x) => x.trim()).filter(Boolean), last: C.fmtAt(C.sydneyToday(), false) });
      b.customers.push(ct); A.persist(b); S.contactForm = false; toast('Contact added');
    },
    'contact-save': (fd, form) => {
      const b = biz(), ct = contactById(form.getAttribute('data-id')); if (!ct) return false;
      Object.assign(ct, { name: fv(fd, 'name') || ct.name, email: fv(fd, 'email'), phone: fv(fd, 'phone'), company: fv(fd, 'company') });
      ct.custom = ct.custom || {};
      b.crm.fieldDefs.forEach((d) => { ct.custom[d.id] = fv(fd, 'cf_' + d.id); });
      A.persist(b); toast('Contact saved');
    },
    'tag-add': (fd, form) => {
      const ct = contactById(form.getAttribute('data-id')), tag = fv(fd, 'tag'); if (!ct || !tag) return false;
      ct.tags = Array.from(new Set((ct.tags || []).concat(tag))); A.persist(biz());
    },
    'field-add': (fd) => {
      const c = crm(), label = fv(fd, 'label'); if (!label) return false;
      if (c.fieldDefs.some((d) => C.lc(d.label) === C.lc(label))) { toast('That field already exists.'); return false; }
      c.fieldDefs.push({ id: 'cf_' + C.newId(''), label, type: fv(fd, 'type') || 'text' }); saveCrm();
    },
    'timeline-add': (fd, form) => {
      const c = crm(), id = form.getAttribute('data-id'), text = fv(fd, 'text'); if (!text) return false;
      const e = C.logTimeline(c, id, fv(fd, 'type') || 'note', text, {}); e.at = fv(fd, 'at') || C.sydneyNow(); saveCrm();
    },
    'task-add': (fd, form) => {
      const b = biz(), c = b.crm; let leadId = form.getAttribute('data-lead') || '', contactId = form.getAttribute('data-contact') || '';
      const at = fv(fd, 'attach');
      if (at.startsWith('lead:')) leadId = at.slice(5); else if (at.startsWith('contact:')) contactId = at.slice(8);
      const title = fv(fd, 'title'), due = fv(fd, 'due'); if (!title || !due) return false;
      C.addTask(c, { title, due, leadId, contactId, notes: fv(fd, 'notes') }); saveCrm(); S.fuForm = false;
      toast('Follow-up added for ' + C.fmtAt(due));
    },
    'segment-save': () => {
      const c = crm(); syncDraft(); const d = S.draft.data;
      if (!d.name) return false;
      const rec = { id: S.draft.id || 'sg_' + C.newId(''), name: d.name, tags: d.tags, tagMode: d.tagMode, stages: d.stages };
      const i = c.segments.findIndex((x) => x.id === rec.id); if (i >= 0) c.segments[i] = Object.assign({}, c.segments[i], rec); else c.segments.push(rec);
      saveCrm(); S.draft = null; toast('Segment saved');
    },
    'campaign-save': () => {
      const c = crm(); syncDraft(); const d = S.draft.data; if (!d.name) return false;
      const rec = { id: S.draft.id || 'cp_' + C.newId(''), name: d.name, channel: d.channel, segmentId: d.segmentId, subject: d.channel === 'sms' ? '' : d.subject, body: d.body, status: 'Draft' };
      const i = c.campaigns.findIndex((x) => x.id === rec.id); if (i >= 0) c.campaigns[i] = Object.assign({}, c.campaigns[i], rec); else c.campaigns.push(rec);
      saveCrm(); S.draft = null; toast('Campaign saved as a draft — nothing was sent');
    },
    'sequence-save': () => {
      const c = crm(); syncDraft(); const d = S.draft.data; if (!d.name || !d.steps.length) return false;
      const rec = { id: S.draft.id || 'sq_' + C.newId(''), name: d.name, segmentId: d.segmentId, channel: d.steps[0].channel, status: 'Draft', steps: d.steps };
      const i = c.sequences.findIndex((x) => x.id === rec.id); if (i >= 0) c.sequences[i] = Object.assign({}, c.sequences[i], rec); else c.sequences.push(rec);
      saveCrm(); S.draft = null; toast('Sequence saved as a draft — nothing was sent');
    },
  };
  document.addEventListener('submit', (e) => {
    const form = e.target.closest && e.target.closest('form[data-crm-form]');
    if (!form) return;
    e.preventDefault();
    const fn = FORMS[form.getAttribute('data-crm-form')];
    if (fn && fn(new FormData(form), form) !== false) rerender();
  });

  A.views.leads = viewLeads;
  A.views.customers = viewCustomers;
  A.views.followups = viewFollowups;
  A.views.marketing = viewMarketing;
  A.views.reports = viewReports;
})();
