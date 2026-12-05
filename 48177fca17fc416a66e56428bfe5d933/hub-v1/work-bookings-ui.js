/* Autoprod Hub v0.6.0 — work management screens, part 2: Bookings (month / week / day calendar, booking types,
   staff weekly availability, new / reschedule / cancel, local booking-page preview) plus the hooks the Calendar
   page and the contact timeline use. Nothing is emailed, sent or published. */
(function () {
  'use strict';
  const A = window.HubApp, C = window.HubCRM, W = window.HubWork, U = window.HubWorkUI;
  const { esc } = A;
  const S = () => U.S;
  const HOUR_FROM = 7, HOUR_TO = 21, HOUR_PX = 48;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const typeName = (w, bk) => (W.typeById(w, bk.typeId) || { name: 'Booking' }).name;
  const staffName = (w, bk) => (W.staffById(w, bk.staffId) || { name: '?' }).name;
  const bkWho = (bk) => { const c = bk.contactId && U.contactById(bk.contactId); return c ? c.name : bk.name || 'No contact'; };
  const bkColour = (w, bk) => (W.typeById(w, bk.typeId) || {}).color || '#1d4ed8';
  const dayName = (d) => W.DOW[W.isoDow(d) - 1];

  function bkChip(w, bk) {
    return `<button type="button" class="wk-bk${bk.status === 'cancelled' ? ' cancelled' : ''}" style="--bc:${esc(bkColour(w, bk))}" data-wk="open-booking" data-id="${esc(bk.id)}" data-booking="${esc(bk.id)}" title="${esc(typeName(w, bk) + ' · ' + bkWho(bk) + ' · ' + staffName(w, bk))}">${esc(bk.start.slice(11))} ${esc(U.clip(bkWho(bk), 18))}</button>`;
  }
  function monthView(w) {
    const s = S(), weeks = W.monthGrid(s.date), month = s.date.slice(0, 7), today = C.sydneyToday();
    const cell = (d) => {
      const list = W.bookingsOn(w, d, s.staff);
      return `<div class="cal-cell${d.slice(0, 7) !== month ? ' out' : ''}${d === today ? ' today' : ''}${list.length ? ' has-evt' : ''}" data-day="${d}">
        <button type="button" class="link-btn d" data-wk="cal-day" data-d="${d}" aria-label="Open ${esc(C.fmtAt(d))}">${+d.slice(8)}</button>${list.slice(0, 4).map((bk) => bkChip(w, bk)).join('')}${list.length > 4 ? `<span class="muted small">+${list.length - 4} more</span>` : ''}</div>`;
    };
    return `<div class="cal-grid wk-month" id="bk-month">${W.DOW.map((d) => `<div class="cal-dow">${d}</div>`).join('')}${weeks.map((wk) => wk.map(cell).join('')).join('')}</div>`;
  }
  function timeGrid(w, cols) {
    const hours = []; for (let h = HOUR_FROM; h < HOUR_TO; h++) hours.push(h);
    const h0 = HOUR_FROM * 60, px = (min) => (min / 60) * HOUR_PX;
    const block = (c, bk) => {
      const s = W.hhmmToMin(bk.start.slice(11)) - h0, dur = W.toMin(bk.end) - W.toMin(bk.start), buf = bk.buffer || 0;
      return `<div class="wk-tg-bk" style="top:${px(s)}px;height:${Math.max(18, px(dur))}px;--bc:${esc(bkColour(w, bk))}" data-booking="${esc(bk.id)}"><button type="button" class="wk-tg-btn" data-wk="open-booking" data-id="${esc(bk.id)}" title="${esc(bk.start.slice(11) + '–' + bk.end.slice(11) + ' ' + typeName(w, bk) + ' · ' + bkWho(bk) + ' · ' + staffName(w, bk) + (buf ? ' · ' + buf + ' min buffer' : ''))}">${esc(bk.start.slice(11))} <strong>${esc(bkWho(bk))}</strong><br>${esc(typeName(w, bk).replace('[EXAMPLE] ', ''))}${c.staffId ? '' : ' · ' + esc(staffName(w, bk))}</button></div>`
        + (buf ? `<div class="wk-tg-buf" style="top:${px(s + dur)}px;height:${px(buf)}px" title="${buf} min buffer"></div>` : '');
    };
    return `<div class="wk-tg" style="--cols:${cols.length}"><div class="wk-tg-head"><div></div>${cols.map((c) => `<div class="wk-tg-colh${c.today ? ' today' : ''}">${c.label}</div>`).join('')}</div>
      <div class="wk-tg-body" style="height:${(HOUR_TO - HOUR_FROM) * HOUR_PX}px"><div class="wk-tg-hours">${hours.map((h) => `<div style="height:${HOUR_PX}px">${String(h).padStart(2, '0')}:00</div>`).join('')}</div>
      ${cols.map((c) => `<div class="wk-tg-col" data-col-day="${c.date}"${c.staffId ? ` data-col-staff="${esc(c.staffId)}"` : ''}>
        ${(c.avail || []).map(([f, t]) => `<div class="wk-avail" style="top:${px(W.hhmmToMin(f) - h0)}px;height:${px(W.hhmmToMin(t) - W.hhmmToMin(f))}px"></div>`).join('')}
        ${c.bookings.map((bk) => block(c, bk)).join('')}</div>`).join('')}</div></div>`;
  }
  function weekView(w) {
    const s = S(), start = W.startOfWeek(s.date), today = C.sydneyToday(), st = s.staff && W.staffById(w, s.staff);
    const cols = [];
    for (let i = 0; i < 7; i++) {
      const d = C.addDays(start, i);
      cols.push({ date: d, today: d === today, label: `<button type="button" class="link-btn" data-wk="cal-day" data-d="${d}">${W.DOW[i]} ${C.fmtDate(d).slice(0, 5)}</button>`, bookings: W.bookingsOn(w, d, s.staff), avail: st ? (st.hours || {})[i + 1] || [] : [] });
    }
    return `<div class="wk-tg-wrap" id="bk-week">${timeGrid(w, cols)}</div>`;
  }
  function dayView(w) {
    const s = S(), d = s.date, staff = s.staff ? w.staff.filter((x) => x.id === s.staff) : w.staff;
    const cols = staff.map((x) => ({ date: d, staffId: x.id, label: esc(x.name), bookings: W.bookingsOn(w, d, x.id), avail: (x.hours || {})[W.isoDow(d)] || [] }));
    return `<div class="wk-tg-wrap" id="bk-day">${cols.length ? timeGrid(w, cols) : '<p class="muted">Add a staff member under Setup first.</p>'}</div>`;
  }
  function calTitle() {
    const s = S();
    if (s.cal === 'month') { const [y, m] = s.date.split('-'); return MONTHS[+m - 1] + ' ' + y; }
    if (s.cal === 'week') { const st = W.startOfWeek(s.date); return 'Week of ' + C.fmtAt(st) + ' – ' + C.fmtAt(C.addDays(st, 6)); }
    return dayName(s.date) + ' ' + C.fmtAt(s.date);
  }
  function contactSelect(name, sel) {
    return `<select name="${name}" aria-label="Contact"><option value="">— no contact / new person —</option>${U.contacts().slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}${c.email ? ' · ' + esc(c.email) : ''}</option>`).join('')}</select>`;
  }
  function bookingForm(w) {
    const f = S().bkForm; if (!f) return '';
    const bk = f.id && w.bookings.find((x) => x.id === f.id);
    const slots = f.typeId && f.staffId && f.date ? W.freeSlots(w, f.typeId, f.staffId, f.date, 15) : [];
    const t = W.typeById(w, f.typeId);
    const slotBtns = slots.length ? slots.slice(0, 24).map((x) => `<button type="button" class="wk-slot${x.slice(11) === f.time ? ' on' : ''}" data-wk="bk-slot" data-t="${x.slice(11)}">${x.slice(11)}</button>`).join(' ') : '<span class="badge warn">none</span>';
    return `<div class="card" id="bk-form-card"><h3 class="card-title">${bk ? 'Reschedule booking' : 'New booking'}</h3>
      <form class="crm-form" data-wk-form="${bk ? 'bk-reschedule' : 'bk-new'}" id="bk-form">
        <label>Booking type<select name="typeId" data-wk-change="bk-draft" required>${w.bookingTypes.map((x) => `<option value="${esc(x.id)}" ${x.id === f.typeId ? 'selected' : ''}>${esc(x.name)} · ${x.duration} min${x.buffer ? ' + ' + x.buffer + ' buffer' : ''}</option>`).join('')}</select></label>
        <label>Staff<select name="staffId" data-wk-change="bk-draft" required>${w.staff.map((x) => `<option value="${esc(x.id)}" ${x.id === f.staffId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label>Date (dd/mm/yyyy)${window.HubDate.input({ name: 'date', iso: f.date, required: true, label: 'Date (dd/mm/yyyy)', attrs: 'data-wk-change="bk-draft"' })}</label>
        <label>Start (Sydney, 24-hour)${window.HubDate.timeInput({ name: 'time', time: f.time, required: true, label: 'Start time, 24-hour (Sydney)', attrs: 'data-wk-change="bk-draft"' })}</label>
        ${bk ? '' : `<label>Contact${contactSelect('contactId', f.contactId)}</label><label>…or new person<input name="name" placeholder="Name (creates a CRM contact)" value="${esc(f.name || '')}"></label><label>Email<input name="email" type="email" value="${esc(f.email || '')}"></label>`}
        <label class="wide">Notes<input name="notes" value="${esc(f.notes || '')}" placeholder="Optional"></label>
        <div class="wide"><p class="small muted" id="bk-slots">Free start times${t ? ` for ${esc(t.name)} (${t.duration} min, ${t.buffer} min buffer)` : ''} on ${esc(C.fmtAt(f.date))}: ${slotBtns}</p></div>
        ${S().bkError ? `<p class="wide bk-error" id="bk-error" role="alert">${esc(S().bkError)}</p>` : ''}
        <div class="row-btns wide"><button class="btn primary" type="submit">${bk ? 'Save new time' : 'Book'}</button><button type="button" class="btn ghost" data-wk="bk-form-close">Cancel</button></div>
      </form><p class="hint">Double bookings are blocked per staff member, counting each booking type’s buffer after the booking. Nothing is emailed or sent.</p></div>`;
  }
  function bookingPanel(w) {
    const bk = S().bkId && w.bookings.find((x) => x.id === S().bkId); if (!bk) return '';
    const ct = bk.contactId && U.contactById(bk.contactId), live = bk.status !== 'cancelled';
    return `<div class="card" id="bk-panel" data-booking="${esc(bk.id)}"><h3 class="card-title">${esc(typeName(w, bk))} · ${esc(bkWho(bk))}${U.exBadge(bk)} ${live ? '<span class="badge ok">Booked</span>' : '<span class="badge bad">Cancelled</span>'}</h3>
      <p>${esc(dayName(bk.start))} ${esc(C.fmtAt(bk.start))}–${esc(bk.end.slice(11))} (Sydney) · with <strong>${esc(staffName(w, bk))}</strong>${bk.buffer ? ` · ${bk.buffer} min buffer after` : ''}</p>
      <p class="small">${ct ? `Contact: <button type="button" class="link-btn" data-crm="open-contact" data-id="${esc(ct.id)}">${esc(ct.name)}</button>` : 'No CRM contact linked'}${bk.notes ? ' · ' + esc(bk.notes) : ''}${bk.source === 'booking-page' ? ' · <span class="badge muted">via booking page preview</span>' : ''}</p>
      <ul class="wk-activity">${bk.history.slice().reverse().map((h) => `<li><span class="muted small">${esc(C.fmtAt(h.at))}</span> ${esc(h.text)}</li>`).join('')}</ul>
      <div class="row-btns">${live ? `<button type="button" class="btn sky" data-wk="bk-resched" data-id="${esc(bk.id)}">Reschedule</button><button type="button" class="btn ghost danger" data-wk="bk-cancel" data-id="${esc(bk.id)}">Cancel booking</button>` : ''}<button type="button" class="btn ghost" data-wk="bk-close">Close</button></div></div>`;
  }
  function setupPanel(w) {
    const typeRow = (t) => `<tr data-type="${esc(t.id)}"><td>${esc(t.name)}${U.exBadge(t)}</td>
      <td class="num"><input type="number" min="5" max="600" step="5" class="prob" value="${t.duration}" data-wk-change="type-dur" data-id="${esc(t.id)}" aria-label="Duration minutes"> min</td>
      <td class="num"><input type="number" min="0" max="240" step="5" class="prob" value="${t.buffer}" data-wk-change="type-buf" data-id="${esc(t.id)}" aria-label="Buffer minutes"> min</td>
      <td><input type="color" value="${esc(t.color)}" data-wk-change="type-color" data-id="${esc(t.id)}" aria-label="Colour"></td>
      <td><button type="button" class="btn ghost sm danger" data-wk="type-del" data-id="${esc(t.id)}">Delete</button></td></tr>`;
    const staffRow = (s) => `<tr data-staff="${esc(s.id)}"><td>${esc(s.name)}${U.exBadge(s)}</td>${W.DOW.map((d, i) => `<td><input class="wk-hours" value="${esc(((s.hours || {})[i + 1] || []).map((r) => r[0] + '-' + r[1]).join(', '))}" placeholder="Closed" data-wk-change="staff-hours" data-id="${esc(s.id)}" data-dow="${i + 1}" aria-label="${esc(s.name)} ${d} hours"></td>`).join('')}</tr>`;
    return `<div class="card" id="bk-setup"><h3 class="card-title">Booking types</h3>
      <div class="table-wrap"><table class="data" id="bk-types"><thead><tr><th>Name</th><th class="num">Duration</th><th class="num">Buffer after</th><th>Colour</th><th></th></tr></thead><tbody>
        ${w.bookingTypes.map(typeRow).join('') || '<tr><td colspan="5" class="muted">No booking types yet.</td></tr>'}</tbody></table></div>
      <form class="inline-form" data-wk-form="type-add"><label class="small">Name <input name="name" required maxlength="60" placeholder="e.g. Fitting"></label><label class="small">Duration (min) <input name="duration" type="number" min="5" max="600" step="5" value="30" style="width:80px"></label><label class="small">Buffer (min) <input name="buffer" type="number" min="0" max="240" step="5" value="10" style="width:80px"></label><button class="btn sky" type="submit">Add type</button></form>
      <h3 class="card-title" style="margin-top:16px">Staff &amp; weekly availability</h3>
      <p class="small muted">Hours per day like <code>09:00-17:00</code>, breaks with a comma (<code>09:00-12:00, 13:00-17:00</code>), blank = closed. Sydney time.</p>
      <div class="table-wrap"><table class="data" id="bk-staff"><thead><tr><th>Staff</th>${W.DOW.map((d) => `<th>${d}</th>`).join('')}</tr></thead><tbody>
        ${w.staff.map(staffRow).join('') || '<tr><td colspan="8" class="muted">No staff yet.</td></tr>'}</tbody></table></div>
      <form class="inline-form" data-wk-form="staff-add"><label class="small">Name <input name="name" required maxlength="40" placeholder="e.g. Pau"></label><button class="btn sky" type="submit">Add staff (Mon–Fri 9–5)</button><button type="button" class="btn ghost" data-wk="bk-setup">Done</button></form></div>`;
  }
  /* public-style booking page preview (local only) */
  function previewSlots(w, P, day) {
    const t = W.typeById(w, P.typeId); if (!t) return [];
    const m = new Map();
    (P.staffId ? w.staff.filter((s) => s.id === P.staffId) : w.staff).forEach((s) => W.freeSlots(w, t.id, s.id, day, 15).forEach((x) => { if (!m.has(x)) m.set(x, s.id); }));
    return Array.from(m.entries()).sort();
  }
  function previewPage(w) {
    const P = S().preview; if (!P) return '';
    const bz = A.biz(), t = W.typeById(w, P.typeId);
    const days = []; let d = C.sydneyToday(); for (let i = 0; i < 14; i++) { days.push(d); d = C.addDays(d, 1); }
    let body;
    if (P.done) {
      const bk = w.bookings.find((x) => x.id === P.done);
      body = `<div class="bp-done" id="bp-done"><h3>You’re booked (preview)</h3><p>${esc(t ? t.name : '')} with ${esc(bk ? staffName(w, bk) : '')} on ${esc(bk ? dayName(bk.start) + ' ' + C.fmtAt(bk.start) : '')} (Sydney time).</p><p class="small muted">On a live booking page the client would get a confirmation email. <strong>This preview sent nothing</strong> — the booking was added in this browser only.</p><button type="button" class="btn ghost" data-wk="bp-restart">Make another test booking</button></div>`;
    } else {
      const dayBtn = (x) => { const n = previewSlots(w, P, x).length; return `<button type="button" class="bp-day${x === P.date ? ' on' : ''}" data-wk="bp-date" data-d="${x}" ${n ? '' : 'disabled'}><strong>${dayName(x)}</strong> ${C.fmtDate(x)}<span>${n ? n + ' times' : 'full'}</span></button>`; };
      body = `<h4>1. Choose a service</h4><div class="bp-row">${w.bookingTypes.map((x) => `<button type="button" class="bp-opt${x.id === P.typeId ? ' on' : ''}" data-wk="bp-type" data-id="${esc(x.id)}">${esc(x.name.replace('[EXAMPLE] ', ''))}<span>${x.duration} min</span></button>`).join('') || '<p class="muted">No services yet.</p>'}</div>
        ${t ? `<h4>2. Who with?</h4><div class="bp-row"><button type="button" class="bp-opt${!P.staffId ? ' on' : ''}" data-wk="bp-staff" data-id="">Anyone available</button>${w.staff.map((s) => `<button type="button" class="bp-opt${s.id === P.staffId ? ' on' : ''}" data-wk="bp-staff" data-id="${esc(s.id)}">${esc(s.name)}</button>`).join('')}</div>
        <h4>3. Pick a day</h4><div class="bp-row bp-days">${days.map(dayBtn).join('')}</div>` : ''}
        ${t && P.date ? `<h4>4. Pick a time</h4><div class="bp-row" id="bp-slots">${previewSlots(w, P, P.date).map(([x, sid]) => `<button type="button" class="wk-slot${P.slot === x ? ' on' : ''}" data-wk="bp-slot" data-s="${x}" data-staff="${esc(sid)}">${x.slice(11)}</button>`).join('') || '<p class="muted">No times left.</p>'}</div>` : ''}
        ${P.slot ? `<h4>5. Your details</h4><form class="crm-form" data-wk-form="bp-book" id="bp-form"><label>Name<input name="name" required></label><label>Email<input name="email" type="email" required></label><label>Mobile<input name="phone"></label>
          <div class="row-btns wide"><button class="btn primary" type="submit">Confirm booking (preview)</button></div></form>` : ''}`;
    }
    return `<div class="card bp-page" id="bp-page"><div class="bp-banner" role="note">PREVIEW · local only — this page is not published, has no public link, and sends no emails or SMS</div>
      <div class="bp-head" style="--bz:${esc(bz.colour || '#1e3a5f')}"><h3>Book with ${esc(bz.name)}</h3><p class="small">Times shown in Sydney time.</p></div>${body}
      <div class="row-btns"><button type="button" class="btn ghost" data-wk="bp-close">Close preview</button></div></div>`;
  }
  function viewBookings() {
    const bz = A.biz(), w = bz.work, s = S(), ready = w.bookingTypes.length && w.staff.length;
    const upcoming = W.bookingsBetween(w, C.sydneyToday(), '9999-12-31', s.staff).slice(0, 8);
    const views = [['month', 'Month'], ['week', 'Week'], ['day', 'Day']];
    return `
      ${A.head('Bookings', `Calendar, booking types and staff availability · <strong>${esc(bz.name)}</strong> · Sydney time · nothing is sent`, U.dataBadge(w.bookings.some((x) => x.example)))}
      <div class="row-btns"><button type="button" class="btn primary" data-wk="bk-new" ${ready ? '' : 'disabled'}>+ New booking</button>
        <button type="button" class="btn sky" data-wk="bp-open" ${ready ? '' : 'disabled'}>Booking page preview</button>
        <button type="button" class="btn ghost" data-wk="bk-setup">Setup: types &amp; staff</button></div>
      ${ready ? '' : '<p class="hint">Start under <strong>Setup</strong>: add at least one booking type and one staff member.</p>'}
      ${s.setup || !ready ? setupPanel(w) : ''}
      ${previewPage(w)}${bookingForm(w)}${bookingPanel(w)}
      <div class="cal-toolbar wk-caltool">
        <button type="button" class="btn" data-wk="cal-prev" aria-label="Previous">←</button>
        <h3 id="bk-title">${esc(calTitle())}</h3>
        <button type="button" class="btn" data-wk="cal-next" aria-label="Next">→</button>
        <button type="button" class="btn ghost" data-wk="cal-today">Today</button>
        <div class="wk-views" role="tablist">${views.map(([k, l]) => `<button type="button" role="tab" class="soc-tab ${s.cal === k ? 'on' : ''}" aria-selected="${s.cal === k}" data-wk="cal-view" data-v="${k}">${l}</button>`).join('')}</div>
        <label class="small">Staff <select data-wk-change="cal-staff" aria-label="Filter by staff"><option value="">All staff</option>${w.staff.map((x) => `<option value="${esc(x.id)}" ${s.staff === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      </div>
      <div id="bk-cal" data-cal="${s.cal}">${s.cal === 'month' ? monthView(w) : s.cal === 'week' ? weekView(w) : dayView(w)}</div>
      <div class="card"><h3 class="card-title">Upcoming</h3><div class="table-wrap"><table class="data" id="bk-upcoming"><thead><tr><th>When (Sydney)</th><th>Type</th><th>Client</th><th>Staff</th><th></th></tr></thead><tbody>
        ${upcoming.map((bk) => `<tr data-booking="${esc(bk.id)}"><td>${esc(dayName(bk.start))} ${esc(C.fmtAt(bk.start))}–${esc(bk.end.slice(11))}</td><td>${esc(typeName(w, bk))}</td><td>${esc(bkWho(bk))}${U.exBadge(bk)}</td><td>${esc(staffName(w, bk))}</td><td><button type="button" class="btn ghost sm" data-wk="open-booking" data-id="${esc(bk.id)}">Open</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">No upcoming bookings.</td></tr>'}
      </tbody></table></div><p class="hint">Bookings also show on the Calendar page and on each contact’s timeline.</p></div>`;
  }

  /* ---------- hooks used by other screens ---------- */
  function timelineCtx(b, ct) {
    if (!b.work) return {};
    const w = b.work;
    const workItems = W.itemsForContact(w, b.crm, ct.id).map((x) => {
      const sc = W.firstCol(x.board, 'status'), dc = W.firstCol(x.board, 'date'), l = sc && W.labelOf(x.board, sc.id, x.item.values[sc.id]);
      return Object.assign(x, { status: l ? l.name : '', due: dc ? x.item.values[dc.id] || '' : '' });
    });
    const bookings = w.bookings.filter((bk) => bk.contactId === ct.id).map((bk) => Object.assign({}, bk, { typeName: typeName(w, bk), staffName: staffName(w, bk) }));
    return { workItems, bookings };
  }
  /* bookings for the Calendar page month (year, 0-based month) */
  function calendarEvents(b, y, m) {
    if (!b.work) return [];
    const ym = y + '-' + String(m + 1).padStart(2, '0'), w = b.work;
    return W.activeBookings(w).filter((bk) => bk.start.slice(0, 7) === ym).sort((a, c) => (a.start < c.start ? -1 : 1))
      .map((bk) => ({ day: +bk.start.slice(8, 10), time: bk.start.slice(11) + '–' + bk.end.slice(11), title: typeName(w, bk).replace('[EXAMPLE] ', '') + ' · ' + bkWho(bk), staff: staffName(w, bk), booking: true, id: bk.id, example: bk.example }));
  }
  Object.assign(U, { timelineCtx, calendarEvents });
  A.views.bookings = viewBookings;
})();
