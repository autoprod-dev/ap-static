/* Autoprod Hub v1.0.1 — Launchpad sheet.
   Header apps-grid button (not a sixth tab). Program list is fetched at runtime from the
   private Launchpad live JSON, so new programs appear without a Hub redeploy. Status dots
   are a lightweight check of each program's live URL when the sheet opens, and every ~60s
   while it stays open. Nothing here sends, posts or writes to Square. */
(function (root) {
  'use strict';
  const DATA_URL = 'https://autoprod-dev.github.io/ap-static/af1f34fa6baf35e5fdfd04c24d7a4fd1/launchpad/programs.json';
  const HOME_URL = 'https://autoprod-dev.github.io/ap-static/af1f34fa6baf35e5fdfd04c24d7a4fd1/launchpad/';
  const REFRESH_MS = 60000;
  const PING_MS = 5000;
  const ORDER = { Live: 0, Test: 1, Prototype: 2 };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, el) => (el || document).querySelector(s);

  let open = false;
  let timer = 0;
  let gen = 0;
  let data = null;
  let statuses = {}; // id -> 'up' | 'down' | 'unknown' | 'checking' | 'offline'
  let loadError = '';
  let checkedAt = 0;

  function firstSentence(text) {
    const s = String(text == null ? '' : text).trim();
    if (!s) return '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch !== '.' && ch !== '!' && ch !== '?') continue;
      const prev = s[i - 1] || '';
      const next = s[i + 1] || '';
      if (ch === '.' && /\d/.test(prev) && /\d/.test(next)) continue;
      if (next === '' || /\s/.test(next)) return s.slice(0, i + 1).trim();
    }
    return s;
  }
  function summaryLine(text) {
    const full = String(text == null ? '' : text).trim();
    const first = firstSentence(full);
    if (!first) return '';
    if (first.length < full.length) return first.replace(/[.…]+$/, '') + '…';
    return first;
  }
  function resolveIcon(src) {
    const s = String(src || '').trim();
    if (!s) return '';
    if (/^(https?:|data:)/i.test(s)) return s;
    try { return new URL(s, HOME_URL).href; } catch (e) { return ''; }
  }
  function initialsOf(p) {
    const icon = String(p.icon || '').trim();
    if (/^[A-Za-z0-9]{1,3}$/.test(icon)) return icon.toUpperCase();
    const parts = String(p.name || '').split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0] || '?').slice(0, 2).toUpperCase();
  }
  function tile(p) {
    const src = resolveIcon(p.iconSrc);
    const accent = p.accent || '#5b3df5';
    if (src) return `<span class="v1-lp-tile" style="--c:${esc(accent)}"><img src="${esc(src)}" alt=""></span>`;
    const icon = String(p.icon || '').trim();
    const mark = icon && !/^[A-Za-z0-9]{1,3}$/.test(icon) ? icon : initialsOf(p);
    return `<span class="v1-lp-tile" style="--c:${esc(accent)}" aria-hidden="true">${esc(mark)}</span>`;
  }
  function canPing(url) {
    if (!url || !/^https:\/\//i.test(url)) return false;
    try {
      const u = new URL(url);
      if (u.hostname === 'docs.google.com' || u.hostname === 'drive.google.com') return false;
      return true;
    } catch (e) { return false; }
  }
  function isSelf(url) {
    try {
      const u = new URL(url, location.href);
      const here = location.origin + location.pathname.replace(/index\.html$/, '');
      const there = u.origin + u.pathname.replace(/index\.html$/, '');
      return here.replace(/\/$/, '') === there.replace(/\/$/, '');
    } catch (e) { return false; }
  }
  async function ping(url) {
    if (isSelf(url)) return 'up';
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), PING_MS);
    const opts = { cache: 'no-store', signal: ctrl.signal, redirect: 'follow', mode: 'cors' };
    try {
      let r = await fetch(url, Object.assign({ method: 'HEAD' }, opts));
      if (r.status === 405 || r.status === 501) r = await fetch(url, Object.assign({ method: 'GET' }, opts));
      return r.ok ? 'up' : 'down';
    } catch (e) {
      try {
        const r = await fetch(url, Object.assign({ method: 'GET' }, opts));
        return r.ok ? 'up' : 'down';
      } catch (e2) {
        return 'unknown';
      }
    } finally {
      clearTimeout(to);
    }
  }
  async function loadList() {
    loadError = '';
    const res = await fetch(DATA_URL, { cache: 'no-store', mode: 'cors' });
    if (!res.ok) throw new Error('Launchpad list returned ' + res.status);
    const json = await res.json();
    if (!json || !Array.isArray(json.programs)) throw new Error('Launchpad list was not in the expected shape');
    const list = json.programs.slice();
    list.sort((a, b) => (ORDER[a.status] || 9) - (ORDER[b.status] || 9) || String(a.name || '').localeCompare(String(b.name || ''), 'en'));
    return { title: json.title || 'Launchpad', updated: json.updated || '', programs: list };
  }
  async function checkStatuses(list, myGen) {
    const jobs = list.map(async (p) => {
      if (myGen !== gen) return;
      const url = p.url;
      if (!url) { statuses[p.id] = 'offline'; return; }
      if (!canPing(url)) { statuses[p.id] = 'unknown'; return; }
      statuses[p.id] = statuses[p.id] || 'checking';
      paint();
      statuses[p.id] = await ping(url);
    });
    await Promise.all(jobs);
    if (myGen !== gen) return;
    checkedAt = Date.now();
    paint();
  }
  function statusLabel(st) {
    return { up: 'Up', down: 'Down', unknown: 'Status unknown', checking: 'Checking', offline: 'Not online' }[st] || 'Checking';
  }
  function fmtChecked() {
    if (!checkedAt) return 'Checking which programs are up…';
    const sec = Math.max(0, Math.round((Date.now() - checkedAt) / 1000));
    if (sec < 5) return 'Status checked just now';
    if (sec < 60) return 'Status checked ' + sec + 's ago';
    return 'Status checked ' + Math.round(sec / 60) + ' min ago';
  }
  function row(p) {
    const full = String(p.description || '').trim();
    const summary = summaryLine(full);
    const details = full
      ? `<details class="v1-lp-more"><summary>Details</summary><div class="v1-lp-full">${esc(full)}</div></details>`
      : '';
    const st = statuses[p.id] || (p.url ? 'checking' : 'offline');
    const status = p.status || 'Prototype';
    const openBtn = p.url
      ? `<a class="v1-lp-open" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${isSelf(p.url) ? 'You’re here' : 'Open'}</a>`
      : `<span class="v1-lp-offline">${esc(p.offlineLabel || 'On this computer')}</span>`;
    return `<article class="v1-lp-row" data-id="${esc(p.id || '')}">
      ${tile(p)}
      <div class="v1-lp-meta">
        <div class="v1-lp-title-row">
          <h3 class="v1-lp-name">${esc(p.name || '')}</h3>
          <span class="v1-lp-dot ${esc(st)}" title="${esc(statusLabel(st))}" aria-label="${esc(statusLabel(st))}"></span>
          <span class="v1-lp-badge">${esc(status)}</span>
        </div>
        <p class="v1-lp-sum">${esc(summary)}</p>
        ${details}
        <div class="v1-lp-actions">${openBtn}</div>
      </div>
    </article>`;
  }
  function groupHtml(list) {
    const groups = [];
    const seen = new Set();
    ['Live', 'Test', 'Prototype'].forEach((st) => {
      const items = list.filter((p) => (p.status || 'Prototype') === st);
      if (!items.length) return;
      seen.add(st);
      groups.push(`<section class="v1-lp-group"><h3 class="v1-lp-group-h">${esc(st)}</h3>${items.map(row).join('')}</section>`);
    });
    const other = list.filter((p) => !seen.has(p.status || 'Prototype'));
    if (other.length) groups.push(`<section class="v1-lp-group">${other.map(row).join('')}</section>`);
    return groups.join('');
  }
  function panelHtml() {
    let body;
    if (loadError) {
      body = `<p class="v1-lp-err">Couldn’t load the Launchpad list. ${esc(loadError)} You can still open the full Launchpad.</p>`;
    } else if (!data) {
      body = `<p class="v1-muted">Loading programs…</p>`;
    } else {
      body = groupHtml(data.programs);
    }
    return `<div class="v1-sheet-bg" data-lp="close"></div>
      <div class="v1-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="v1-lp-title">
        <div class="v1-sheet-grab" aria-hidden="true"></div>
        <div class="v1-sheet-head">
          <h2 id="v1-lp-title">Launchpad</h2>
          <button type="button" class="v1-icon plain" data-lp="close" aria-label="Close Launchpad">✕</button>
        </div>
        <p class="v1-lp-lead">Your programs, fetched live from Launchpad. Tap Details for the full description.</p>
        <div class="v1-lp-toolbar">
          <p class="v1-lp-stamp" id="v1-lp-stamp">${esc(data ? fmtChecked() : 'Loading…')}</p>
          <a class="v1-lp-full-link" href="${esc(HOME_URL)}" target="_blank" rel="noopener noreferrer">Open full Launchpad ↗</a>
        </div>
        <div class="v1-lp-list" id="v1-lp-list">${body}</div>
      </div>`;
  }
  function ensure() {
    let sh = $('#v1-launchpad');
    if (!sh) {
      sh = document.createElement('div');
      sh.id = 'v1-launchpad';
      sh.className = 'v1-sheet v1-lp';
      sh.hidden = true;
      document.body.appendChild(sh);
      sh.addEventListener('click', (e) => {
        if (e.target.closest('[data-lp="close"]')) { e.preventDefault(); closeSheet(); }
      });
    }
    return sh;
  }
  function paint() {
    if (!open) return;
    const sh = ensure();
    const list = $('#v1-lp-list', sh);
    const stamp = $('#v1-lp-stamp', sh);
    if (list && data && !loadError) list.innerHTML = groupHtml(data.programs);
    else if (list && loadError) list.innerHTML = `<p class="v1-lp-err">Couldn’t load the Launchpad list. ${esc(loadError)} You can still open the full Launchpad.</p>`;
    if (stamp) stamp.textContent = data ? fmtChecked() : (loadError ? 'Could not load' : 'Loading…');
  }
  async function refresh(kind) {
    const myGen = gen;
    try {
      if (kind === 'list' || !data) data = await loadList();
      if (myGen !== gen) return;
      paint();
      if (data) await checkStatuses(data.programs, myGen);
    } catch (e) {
      if (myGen !== gen) return;
      loadError = 'Check your connection and try again.';
      data = null;
      paint();
    }
  }
  function openSheet() {
    const sh = ensure();
    open = true;
    gen += 1;
    sh.innerHTML = panelHtml();
    sh.hidden = false;
    requestAnimationFrame(() => sh.classList.add('open'));
    const btn = $('#btn-launchpad');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    clearInterval(timer);
    refresh('list');
    timer = setInterval(() => { if (open) refresh('status'); }, REFRESH_MS);
  }
  function closeSheet() {
    open = false;
    gen += 1;
    clearInterval(timer);
    timer = 0;
    const sh = $('#v1-launchpad');
    if (sh) { sh.classList.remove('open'); sh.hidden = true; }
    const btn = $('#btn-launchpad');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }
  function toggle() { open ? closeSheet() : openSheet(); }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('#btn-launchpad');
    if (!btn) return;
    e.preventDefault();
    toggle();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) { e.preventDefault(); closeSheet(); }
  });

  root.HubLaunchpad = {
    VERSION: '1.0.1',
    DATA_URL,
    HOME_URL,
    open: openSheet,
    close: closeSheet,
    isOpen: () => open,
    summaryLine,
    _test: { firstSentence, resolveIcon, initialsOf, canPing, isSelf }
  };
})(window);
