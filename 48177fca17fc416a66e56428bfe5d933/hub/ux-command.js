/* Autoprod Hub v0.6.0 — command / quick-add bar (Ctrl/Cmd+K) and keyboard shortcuts with a ? help overlay.
   Shortcuts are ignored while you type in a field. Nothing is sent anywhere. */
(function () {
  'use strict';
  const A = window.HubApp, X = window.HubUX;
  const { esc } = A;
  const $ = (s, el = document) => el.querySelector(s);
  const mod = () => (/Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘' : 'Ctrl');
  const NAV = [
    ['dashboard', 'Home dashboard', 'g d'], ['boards', 'Boards', 'g b'], ['mytasks', 'My tasks', 'g m'], ['bookings', 'Bookings', 'g k'],
    ['calendar', 'Calendar', 'g c'], ['leads', 'Leads', 'g l'], ['followups', 'Follow-ups', 'g f'], ['customers', 'Customers', 'g u'],
    ['marketing', 'Marketing', 'g e'], ['reports', 'Reports', 'g r'], ['social', 'Social', 'g o'], ['sales', 'Sales', 'g s'],
    ['products', 'Products', 'g p'], ['chat', 'Team chat', 'g h'], ['website', 'Website', 'g w'], ['ai', 'AI team', 'g a'],
    ['integrations', 'Integrations', 'g i'], ['account', 'Account / plan', 'g x'],
  ];
  const GKEY = {}; NAV.forEach(([v, , k]) => { GKEY[k.slice(-1)] = v; });

  function commands(q, mode) {
    const list = [];
    const qq = q.trim();
    const add = (id, label, icon, run, hint, words) => list.push({ id, label, icon, run, hint: hint || '', words: (label + ' ' + (words || '')).toLowerCase() });
    if (mode === 'task') {
      if (qq) add('new-task', 'Add task “' + qq + '”', 'mytasks', () => { X.addTask(qq); X.go('mytasks'); }, 'Enter');
      return list;
    }
    NAV.forEach(([v, label, k]) => add('go-' + v, 'Go to ' + label, v, () => X.go(v), k, 'open navigate view'));
    add('quick-task', 'New task…', 'mytasks', () => open('task'), 'n', 'add create todo item');
    add('quick-lead', 'New lead…', 'leads', () => clickUx('quick-lead'), '', 'add create deal');
    add('quick-fu', 'New follow-up…', 'followups', () => clickUx('quick-fu'), '', 'add reminder call back');
    add('quick-booking', 'New booking…', 'bookings', () => clickUx('quick-booking'), '', 'add appointment schedule');
    add('theme', 'Toggle light / dark mode', document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon', () => X.toggleTheme(), 't', 'theme dark light colour');
    add('help', 'Keyboard shortcuts', 'keyboard', () => help(), '?', 'help keys');
    A.BUSINESSES.filter((b) => b.id !== A.state.bizId).forEach((b) => add('biz-' + b.id, 'Switch to ' + b.name, 'switch', () => { const s = $('#biz-select'); s.value = b.id; s.dispatchEvent(new Event('change', { bubbles: true })); }, '', 'business change'));
    let out = qq ? list.filter((c) => qq.toLowerCase().split(/\s+/).every((w) => c.words.includes(w))) : list;
    if (qq) {
      out = out.concat([
        { id: 'add-task', label: 'Add task “' + qq + '”', icon: 'mytasks', hint: 'due today', run: () => { X.addTask(qq); X.go('mytasks'); } },
        { id: 'add-lead', label: 'Add lead “' + qq + '”', icon: 'leads', hint: 'stage New', run: () => { X.addLead(qq); X.go('leads'); } },
        { id: 'add-fu', label: 'Add follow-up “' + qq + '”', icon: 'followups', hint: 'due 5 pm', run: () => { X.addFollowUp(qq); X.go('followups'); } },
      ]);
    }
    return out;
  }
  const clickUx = (a) => { const b = document.createElement('button'); b.setAttribute('data-ux', a); b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); };

  /* ---------- palette ---------- */
  let P = null, lastFocus = null;
  function open(mode) {
    close(true); help(false);
    lastFocus = document.activeElement;
    P = { mode: mode || '', q: '', sel: 0, items: [] };
    const ov = document.createElement('div');
    ov.className = 'ux-overlay'; ov.id = 'ux-cmd';
    ov.innerHTML = `<div class="ux-palette" role="dialog" aria-modal="true" aria-label="${P.mode === 'task' ? 'Quick-add task' : 'Command bar'}">
      <input id="ux-cmd-input" type="text" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="ux-cmd-list" aria-autocomplete="list"
        placeholder="${P.mode === 'task' ? 'New task name… (Enter to add, due today, assigned to you)' : 'Type a command, a page, or text to quick-add…'}">
      <ul id="ux-cmd-list" role="listbox" aria-label="Commands"></ul>
      <div class="foot"><span><kbd>↑</kbd> <kbd>↓</kbd> choose</span><span><kbd>Enter</kbd> run</span><span><kbd>Esc</kbd> close</span><span><kbd>?</kbd> all shortcuts</span></div></div>`;
    document.body.appendChild(ov);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    const inp = $('#ux-cmd-input');
    inp.addEventListener('input', () => { P.q = inp.value; P.sel = 0; draw(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); P.sel = Math.min(P.items.length - 1, P.sel + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); P.sel = Math.max(0, P.sel - 1); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(P.sel); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') { e.preventDefault(); }
    });
    $('#ux-cmd-list').addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) run(+li.dataset.i); });
    draw(); inp.focus();
  }
  function draw() {
    if (!P) return;
    P.items = commands(P.q, P.mode);
    const ul = $('#ux-cmd-list');
    ul.innerHTML = P.items.length ? P.items.map((c, i) => `<li role="option" id="ux-opt-${i}" data-i="${i}" data-cmd="${esc(c.id)}" aria-selected="${i === P.sel}" class="${i === P.sel ? 'on' : ''}">${X.icon(c.icon)}<span>${esc(c.label)}</span>${c.hint ? `<span class="k">${esc(c.hint)}</span>` : ''}</li>`).join('')
      : `<li class="muted" aria-disabled="true">${P.mode === 'task' ? 'Type the task name, then press Enter.' : 'No matches.'}</li>`;
    $('#ux-cmd-input').setAttribute('aria-activedescendant', P.items.length ? 'ux-opt-' + P.sel : '');
    const on = ul.querySelector('li.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  function run(i) { const c = P && P.items[i]; if (!c) return; close(true); c.run(); }
  function close(silent) {
    const ov = $('#ux-cmd'); if (!ov) return false;
    ov.remove(); P = null;
    if (!silent && lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
    return true;
  }

  /* ---------- help overlay ---------- */
  function help(show) {
    const cur = $('#ux-help');
    if (cur) { cur.remove(); if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus(); return; }
    if (show === false) return;
    lastFocus = document.activeElement;
    const rows = [[`<kbd>${mod()}</kbd> <kbd>K</kbd>`, 'Command / quick-add bar'], ['<kbd>?</kbd>', 'This help'], ['<kbd>n</kbd>', 'New task (quick-add)'], ['<kbd>t</kbd>', 'Light / dark mode'],
      ['<kbd>/</kbd>', 'Search or filter on this page'], ['<kbd>Esc</kbd>', 'Close the bar, help, drawer or panel']]
      .concat(NAV.map(([, label, k]) => [k.split(' ').map((x) => `<kbd>${x}</kbd>`).join(' then '), 'Go to ' + label]));
    const ov = document.createElement('div');
    ov.className = 'ux-overlay'; ov.id = 'ux-help';
    ov.innerHTML = `<div class="ux-help" role="dialog" aria-modal="true" aria-labelledby="ux-help-title" tabindex="-1"><div class="row-btns" style="justify-content:space-between;align-items:center"><h3 id="ux-help-title" class="card-title" style="margin:0">Keyboard shortcuts</h3><button type="button" class="btn ghost sm" id="ux-help-close">Close</button></div>
      <p class="small muted">Shortcuts pause while you are typing in a field. Everything also works by tapping.</p>
      <table><tbody>${rows.map(([k, d]) => `<tr><td>${k}</td><td>${esc(d)}</td></tr>`).join('')}</tbody></table></div>`;
    document.body.appendChild(ov);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) help(false); });
    $('#ux-help-close').addEventListener('click', () => help(false));
    $('#ux-help-close').focus();
  }

  /* ---------- keys ---------- */
  const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  let gAt = 0;
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); if ($('#ux-cmd')) close(); else open(); return; }
    if (e.key === 'Escape') {
      if (close() || $('#ux-help')) { help(false); e.preventDefault(); return; }
      const x = document.querySelector('[data-wk-close]'); if (x) { e.preventDefault(); x.click(); return; }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || $('#ux-cmd')) return;
    if ($('#ux-help')) { if (e.key === '?') { e.preventDefault(); help(false); } return; }
    const k = e.key;
    if (gAt && Date.now() - gAt < 1200) { gAt = 0; const v = GKEY[k.toLowerCase()]; if (v) { e.preventDefault(); X.go(v); } return; }
    if (k === 'g') { gAt = Date.now(); return; }
    if (k === '?') { e.preventDefault(); help(); return; }
    if (k === 'n') { e.preventDefault(); open('task'); return; }
    if (k === 't') { e.preventDefault(); X.toggleTheme(); return; }
    if (k === '/') { const s = document.querySelector('#main input[type=search], #main #wk-search, #main input[placeholder*="Search" i]'); if (s) { e.preventDefault(); s.focus(); s.select && s.select(); } }
  });
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#btn-cmd')) open(); });

  window.HubUXCommand = { open, close, help, commands, NAV };
})();
