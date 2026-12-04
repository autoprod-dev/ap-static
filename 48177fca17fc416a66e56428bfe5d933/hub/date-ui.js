/* Autoprod Hub v0.6.1 — dd/mm/yyyy date field + lightweight popover calendar.
   Replaces locale-dependent <input type=date> / datetime-local so the display is always
   day-first Australian, no matter the browser locale. Values are stored as ISO (YYYY-MM-DD
   or YYYY-MM-DDTHH:MM, Sydney wall-clock). Times are typed and shown as 24-hour HH:MM.
   Keyboard: arrows move the day, Home/End the week, Page Up/Down the month, Enter selects, Esc closes. Weeks start Monday. */
(function (root) {
  'use strict';
  const C = root.HubCRM;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const CAL_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';

  function wrap(opts) {
    opts = opts || {};
    const id = opts.id || ('au-' + Math.random().toString(36).slice(2, 8));
    const raw = String(opts.iso || opts.value || '');
    const parsed = C.parseDateTime(raw);
    const iso = parsed.ok ? (parsed.iso || '') : '';
    const day = iso.slice(0, 10);
    const time = opts.withTime ? (opts.time || iso.slice(11, 16) || '') : '';
    const split = !!(opts.name && opts.timeName);
    const hiddenVal = (opts.withTime && !split) ? (day && time ? day + 'T' + time : day ? day + 'T00:00' : '') : day;
    const errId = id + '-err';
    const req = opts.required ? ' required' : '';
    const extra = opts.attrs || '';
    const hiddenName = opts.name ? ` name="${esc(opts.name)}"` : '';
    const timeName = opts.timeName ? ` name="${esc(opts.timeName)}"` : '';
    return `<span class="au-date${opts.withTime ? ' has-time' : ''}${opts.cls ? ' ' + opts.cls : ''}" data-au-date="${esc(id)}"${opts.withTime ? ' data-with-time="1"' : ''}>
      <input type="hidden" class="au-date-iso"${hiddenName} value="${esc(hiddenVal)}" data-au-iso="1"${extra}${req}>
      ${opts.timeName ? `<input type="hidden" class="au-time-iso"${timeName} value="${esc(time)}" data-au-time-iso="1"${opts.timeAttrs || ''}>` : ''}
      <input type="text" class="au-date-txt${opts.txtCls ? ' ' + opts.txtCls : ''}" id="${esc(id)}" value="${esc(day ? C.fmtDate(day) : '')}" placeholder="dd/mm/yyyy" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="12" aria-label="${esc(opts.label || 'Date (dd/mm/yyyy)')}" aria-describedby="${esc(errId)}"${opts.key ? ` data-key="${esc(opts.key)}"` : ''}${req}>
      <button type="button" class="au-date-btn" aria-label="Open calendar" aria-haspopup="dialog" aria-expanded="false" aria-controls="au-cal-pop">${CAL_SVG}</button>
      ${opts.withTime ? `<input type="text" class="au-time-txt" value="${esc(time)}" placeholder="HH:MM" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="8" aria-label="${esc(opts.timeLabel || 'Time, 24-hour (Sydney)')}">` : ''}
      <span class="au-date-err" id="${esc(errId)}" role="alert" hidden></span>
    </span>`;
  }

  function timeInput(opts) {
    opts = opts || {};
    const id = opts.id || ('au-t-' + Math.random().toString(36).slice(2, 8));
    const parsed = C.parseTime(opts.time || '');
    const hm = parsed.ok ? (parsed.hm || '') : '';
    const errId = id + '-err';
    const req = opts.required ? ' required' : '';
    return `<span class="au-date time-only" data-au-date="${esc(id)}" data-time-only="1">
      <input type="hidden" class="au-time-iso"${opts.name ? ` name="${esc(opts.name)}"` : ''} value="${esc(hm)}" data-au-time-iso="1"${opts.attrs || ''}${req}>
      <input type="text" class="au-time-txt" id="${esc(id)}" value="${esc(hm)}" placeholder="HH:MM" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="8" aria-label="${esc(opts.label || 'Time, 24-hour (Sydney)')}" aria-describedby="${esc(errId)}"${req}>
      <span class="au-date-err" id="${esc(errId)}" role="alert" hidden></span>
    </span>`;
  }

  function showErr(box, msg) {
    const err = box.querySelector('.au-date-err');
    const txt = box.querySelector('.au-date-txt');
    if (!msg) {
      if (err) { err.hidden = true; err.textContent = ''; }
      box.classList.remove('invalid');
      if (txt) txt.removeAttribute('aria-invalid');
      return;
    }
    if (err) { err.hidden = false; err.textContent = msg; }
    box.classList.add('invalid');
    if (txt) txt.setAttribute('aria-invalid', 'true');
  }

  function commit(box, opts) {
    opts = opts || {};
    const txt = box.querySelector('.au-date-txt');
    const timeTxt = box.querySelector('.au-time-txt');
    const hidden = box.querySelector('.au-date-iso');
    const timeHid = box.querySelector('.au-time-iso');
    const withTime = box.hasAttribute('data-with-time');
    if (box.hasAttribute('data-time-only')) {
      const typed = (timeTxt && timeTxt.value || '').trim();
      if (!typed) {
        if (timeHid && timeHid.required) { showErr(box, C.TIME_ERR); return false; }
        showErr(box, '');
        if (timeHid) timeHid.value = '';
        if (opts.emit && timeHid) timeHid.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      const t = C.parseTime(typed);
      if (!t.ok) { showErr(box, t.error); return false; }
      showErr(box, '');
      if (timeTxt) timeTxt.value = t.hm;
      const changed = timeHid && timeHid.value !== t.hm;
      if (timeHid) timeHid.value = t.hm;
      if (opts.emit && timeHid && (changed || opts.force)) timeHid.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    const typed = (txt && txt.value || '').trim();
    if (!typed) {
      if (hidden && hidden.required) { showErr(box, C.DATE_ERR); return false; }
      showErr(box, '');
      if (hidden) hidden.value = '';
      if (timeHid) timeHid.value = '';
      if (timeTxt && !timeTxt.value) { /* leave */ }
      if (opts.emit && hidden) hidden.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    const p = withTime ? C.parseDateTime(typed, timeTxt ? timeTxt.value : '') : C.parseDate(typed);
    if (!p.ok) { showErr(box, p.error); return false; }
    showErr(box, '');
    const day = p.iso.slice(0, 10);
    const hm = withTime ? (p.iso.slice(11, 16) || (timeTxt && timeTxt.value && C.parseTime(timeTxt.value).hm) || '') : '';
    if (txt) txt.value = C.fmtDate(day);
    if (timeTxt && hm) timeTxt.value = C.fmtTime(hm);
    if (timeHid) timeHid.value = hm;
    const split = !!timeHid;
    const next = (withTime && !split) ? (day + 'T' + (hm || '00:00')) : day;
    const changed = (hidden && hidden.value !== next) || (timeHid && timeHid.value !== hm);
    if (hidden) hidden.value = next;
    if (timeHid) timeHid.value = hm;
    if (opts.emit && (changed || opts.force)) {
      if (hidden) hidden.dispatchEvent(new Event('change', { bubbles: true }));
      else if (timeHid) timeHid.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }

  /* ---------- popover ---------- */
  let pop = null, target = null, view = '', focusDay = '', lastBtn = null;

  function close(restore) {
    if (!pop) return;
    pop.remove(); pop = null;
    const box = target; target = null;
    if (lastBtn) { lastBtn.setAttribute('aria-expanded', 'false'); if (restore !== false) lastBtn.focus(); }
    lastBtn = null;
    document.removeEventListener('mousedown', onDocDown, true);
    document.removeEventListener('keydown', onDocKey, true);
  }
  function onDocDown(e) {
    if (pop && !pop.contains(e.target) && target && !target.contains(e.target)) close(false);
  }
  function onDocKey(e) {
    if (!pop) return;
    if (e.key === 'Escape') { e.preventDefault(); close(true); }
  }

  function monthStart(ymd) { return ymd.slice(0, 8) + '01'; }
  function addMonths(ymd, n) {
    const [y, m] = ymd.slice(0, 7).split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-01';
  }
  function daysInMonth(ymd) {
    const [y, m] = ymd.slice(0, 7).split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }
  function isoDow(ymd) { /* 1=Mon … 7=Sun, same as HubWork */ const [y, m, d] = ymd.split('-').map(Number); return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1; }

  function draw() {
    if (!pop) return;
    const today = C.sydneyToday();
    const first = monthStart(view);
    const dim = daysInMonth(first);
    const lead = isoDow(first) - 1;
    const [y, m] = first.split('-').map(Number);
    const title = MONTHS[m - 1] + ' ' + y;
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<div class="au-cal-pad"></div>';
    for (let d = 1; d <= dim; d++) {
      const iso = first.slice(0, 8) + String(d).padStart(2, '0');
      const cls = [iso === today ? 'today' : '', iso === focusDay ? 'on' : ''].filter(Boolean).join(' ');
      const lab = C.fmtDate(iso);
      cells += `<button type="button" class="au-cal-day${cls ? ' ' + cls : ''}" data-d="${iso}" aria-label="${lab}"${iso === focusDay ? ' aria-current="date" tabindex="0"' : ' tabindex="-1"'}>${d}</button>`;
    }
    pop.querySelector('.au-cal-title').textContent = title;
    pop.querySelector('.au-cal-grid').innerHTML = DOW.map((d) => `<div class="au-cal-dow" aria-hidden="true">${d}</div>`).join('') + cells;
    const on = pop.querySelector('.au-cal-day.on') || pop.querySelector('.au-cal-day.today') || pop.querySelector('.au-cal-day');
    if (on) on.focus();
  }

  function open(box, btn) {
    close(false);
    target = box; lastBtn = btn;
    btn.setAttribute('aria-expanded', 'true');
    const txt = box.querySelector('.au-date-txt');
    const p = C.parseDate(txt.value);
    focusDay = p.ok && p.iso ? p.iso : C.sydneyToday();
    view = monthStart(focusDay);
    pop = document.createElement('div');
    pop.id = 'au-cal-pop';
    pop.className = 'au-cal';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Choose a date. Weeks start on Monday. Dates are day first, dd/mm/yyyy.');
    pop.innerHTML = `<div class="au-cal-head">
        <button type="button" class="au-cal-nav" data-nav="-1" aria-label="Previous month">‹</button>
        <div class="au-cal-title" id="au-cal-title"></div>
        <button type="button" class="au-cal-nav" data-nav="1" aria-label="Next month">›</button>
      </div>
      <div class="au-cal-grid"></div>
      <div class="au-cal-foot"><button type="button" class="au-cal-today" type="button">Today</button></div>`;
    document.body.appendChild(pop);
    draw();
    place(box);
    document.addEventListener('mousedown', onDocDown, true);
    document.addEventListener('keydown', onDocKey, true);
    pop.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-nav]');
      if (nav) { view = addMonths(view, +nav.getAttribute('data-nav')); const dim = daysInMonth(view); focusDay = view.slice(0, 8) + String(Math.min(+focusDay.slice(8), dim)).padStart(2, '0'); draw(); return; }
      if (e.target.closest('.au-cal-today')) { pick(C.sydneyToday()); return; }
      const day = e.target.closest('.au-cal-day');
      if (day) pick(day.getAttribute('data-d'));
    });
    pop.addEventListener('keydown', onGridKey);
  }

  function onGridKey(e) {
    const keys = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (keys[e.key]) {
      e.preventDefault();
      focusDay = C.addDays(focusDay, keys[e.key]);
      if (focusDay.slice(0, 7) !== view.slice(0, 7)) view = monthStart(focusDay);
      draw();
      return;
    }
    if (e.key === 'Home') { e.preventDefault(); focusDay = C.addDays(focusDay, 1 - isoDow(focusDay)); draw(); return; }
    if (e.key === 'End') { e.preventDefault(); focusDay = C.addDays(focusDay, 7 - isoDow(focusDay)); draw(); return; }
    if (e.key === 'PageUp') { e.preventDefault(); view = addMonths(view, e.shiftKey ? -12 : -1); const dim = daysInMonth(view); focusDay = view.slice(0, 8) + String(Math.min(+focusDay.slice(8), dim)).padStart(2, '0'); draw(); return; }
    if (e.key === 'PageDown') { e.preventDefault(); view = addMonths(view, e.shiftKey ? 12 : 1); const dim = daysInMonth(view); focusDay = view.slice(0, 8) + String(Math.min(+focusDay.slice(8), dim)).padStart(2, '0'); draw(); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(focusDay); }
  }

  function place(box) {
    const r = (box.querySelector('.au-date-txt') || box).getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let left = r.left, top = r.bottom + 6;
    if (left + w > innerWidth - 8) left = Math.max(8, innerWidth - w - 8);
    if (top + h > innerHeight - 8 && r.top - 6 - h > 8) top = r.top - 6 - h;
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
  }

  function pick(iso) {
    if (!target) return;
    const txt = target.querySelector('.au-date-txt');
    if (txt) txt.value = C.fmtDate(iso);
    commit(target, { emit: true, force: true });
    close(false);
    if (txt) txt.focus();
  }

  function bind() {
    if (bind.done) return; bind.done = true;
    document.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('.au-date-btn');
      if (!btn) return;
      e.preventDefault();
      const box = btn.closest('[data-au-date]');
      if (!box) return;
      if (pop && target === box) close(true); else open(box, btn);
    });
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (!t || !t.classList) return;
      if (t.classList.contains('au-date-txt') || t.classList.contains('au-time-txt')) {
        const box = t.closest('[data-au-date]'); if (box) commit(box, { emit: true });
      }
    });
    document.addEventListener('keydown', (e) => {
      const t = e.target;
      if (!t || !t.classList) return;
      if ((t.classList.contains('au-date-txt') || t.classList.contains('au-time-txt')) && e.key === 'Enter') {
        e.preventDefault();
        const box = t.closest('[data-au-date]');
        if (box && commit(box, { emit: true })) {
          /* let the form submit after a valid value is written to the hidden field */
          const form = t.closest('form'); if (form && t.classList.contains('au-time-txt')) form.requestSubmit && form.requestSubmit();
        }
      }
    });
    document.addEventListener('focusout', (e) => {
      const box = e.target && e.target.closest && e.target.closest('[data-au-date]');
      if (!box) return;
      const to = e.relatedTarget;
      if (to && box.contains(to)) return;
      if (pop && target === box) return;
      commit(box, { emit: true });
    });
  }

  const api = { input: wrap, wrap, timeInput, commit, showErr, open, close, bind };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HubDate = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
    else bind();
  }
})(typeof window !== 'undefined' ? window : globalThis);
