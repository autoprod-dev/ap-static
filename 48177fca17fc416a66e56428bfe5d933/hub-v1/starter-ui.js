/* Autoprod Hub v0.8.2 — business profile + read-only feed cards (public links only, no OAuth, no scraping).
   Dashboard: business profile card (facts + public links + socials), order page card (Bypau), website status card
   (WeightClass HQ), Programs status panel (Autoprod). Settings: "Load business starter data". */
(function (root) {
  'use strict';
  const A = root.HubApp, HS = root.HubStore, S = root.HubStarter;
  if (!A || !HS || !S) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LIVE = HS.live;
  const PLAT_COLOR = { instagram: '#c026d3', facebook: '#2563eb', x: '#111827', youtube: '#dc2626' };

  const linkBtn = (href, text, cls) => `<a class="btn ${cls || ''} small" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;

  function profileCard(b) {
    const p = S.profiles()[b.id];
    if (!p) return '';
    const facts = (p.facts || []).map(([k, v]) => `<div style="display:flex;gap:8px;justify-content:space-between;border-bottom:1px solid var(--line,#e5e7eb);padding:6px 0"><span class="small muted">${esc(k)}</span><span class="small" style="text-align:right"><strong>${esc(v)}</strong></span></div>`).join('');
    const links = (p.links || []).map((l) => linkBtn(l.url, l.label + ' ↗', l.kind === 'order' ? 'primary' : '')).join('');
    const socials = (p.socials || []).map((s) => s.url
      ? `<a class="starter-social" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line,#e5e7eb);border-radius:999px;padding:6px 12px;text-decoration:none"><span aria-hidden="true" style="width:10px;height:10px;border-radius:50%;background:${PLAT_COLOR[s.platform] || '#6d28d9'}"></span><strong>${esc(s.label)}</strong> <span class="small muted">${esc(s.handle)}</span></a>`
      : `<span class="starter-social" style="display:inline-flex;align-items:center;gap:6px;border:1px dashed var(--line,#e5e7eb);border-radius:999px;padding:6px 12px"><strong>${esc(s.label)}</strong> <span class="small muted">link not listed publicly</span></span>`).join('');
    return `<div class="card" id="starter-profile" data-biz="${esc(b.id)}">
      <h3 class="card-title">Business profile · ${esc(p.name || b.name)}</h3>
      ${p.tagline ? `<p class="small">${esc(p.tagline)}</p>` : ''}
      ${facts}
      ${links ? `<div class="row-btns" style="margin-top:10px">${links}</div>` : ''}
      ${socials ? `<p class="small muted" style="margin:10px 0 6px">Social profiles (open in app or browser)</p><div style="display:flex;flex-wrap:wrap;gap:8px">${socials}</div>` : ''}
    </div>`;
  }

  function orderCard(b) {
    if (b.id !== 'biz_bypau') return '';
    return `<div class="card" id="starter-order"><h3 class="card-title">Order page · Bypau</h3>
      <p class="small">Customers order online at the Square online store. <strong>Pre-orders only · book 5+ days ahead · limited spots.</strong></p>
      <div class="row-btns">${linkBtn('https://bypau.square.site', 'Open Square online store ↗', 'primary')}${linkBtn('https://bypau.square.site/s/order', 'Order page ↗')}</div>
      <p class="hint">Read-only link. Live Square sync (orders, customers) needs the Square connection under Integrations.</p></div>`;
  }

  function websiteStatusCard(b) {
    if (b.id !== 'biz_wc') return '';
    const st = HS.getJSON('site_status', {}) || {};
    const s = st.biz_wc || {};
    const label = s.state === 'online' ? '<span class="pill green">Online</span>' : s.state === 'offline' ? '<span class="pill red">Not reachable</span>' : '<span class="pill">Not checked from the Hub</span>';
    return `<div class="card" id="starter-website"><h3 class="card-title">Website status · WeightClass HQ</h3>
      <p class="small"><strong>weightclassonline.com.au</strong> ${label}</p>
      <p class="small muted" id="site-status-note">${s.at ? 'Last checked: ' + esc(s.at) + (s.note ? ' · ' + esc(s.note) : '') : 'The Hub does not check the site automatically (browsers block cross-site checks). Open the site to confirm, or tap Check to try.'}</p>
      <div class="row-btns">${linkBtn('https://www.weightclassonline.com.au', 'Open website ↗', 'primary')}<button type="button" class="btn small" data-starter="site-check" id="site-check">Check</button></div></div>`;
  }

  function programsPanel() {
    const list = S.programs();
    if (!list.length) return '';
    const byStatus = {}; list.forEach((p) => { byStatus[p.status] = (byStatus[p.status] || 0) + 1; });
    return `<div class="card" id="starter-programs"><h3 class="card-title">Programs · status</h3>
      <p class="small muted">${Object.entries(byStatus).map(([s, n]) => `${esc(s)} ${n}`).join(' · ')} · from the Launchpad program list (4 Dec 2026)</p>
      <div style="display:grid;gap:8px">${list.map((p) => `<div class="starter-prog" data-program="${esc(p.id)}" style="border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:10px 12px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span aria-hidden="true">${esc(p.icon || '')}</span><strong>${esc(p.name)}</strong>
          ${p.version ? `<span class="small muted">${esc(p.version)}</span>` : ''}<span class="pill ${p.status === 'Live' ? 'green' : 'amber'}">${esc(p.status)}</span><span class="small muted">${esc(p.category)}</span></div>
        <p class="small" style="margin:6px 0">${esc(p.description)}</p>
        ${p.url ? linkBtn(p.url, 'Open ↗') : '<span class="small muted">Open from your Launchpad</span>'}
      </div>`).join('')}</div></div>`;
  }

  function settingsCard() {
    if (!LIVE) return '';
    const f = HS.getJSON(S.flag, null) || {};
    return `<div class="card" id="starter-settings"><h3 class="card-title">Business starter data</h3>
      <p class="small muted">Adds the business profiles (Bypau, WeightClass HQ, Autoprod), social profile links, starter boards ("Bypau orders", "Programs", "WeightClass HQ content &amp; marketing"), pipeline stages and the Bypau pickup booking type. Safe to run again: it only adds what is missing and never changes or deletes anything you created.</p>
      ${f.at ? `<p class="small muted">${f.autoApplied ? 'Loaded automatically' : 'Available'} on this device.</p>` : ''}
      <div class="row-btns"><button type="button" class="btn" data-starter="load" id="starter-load">Load business starter data</button></div>
      <p class="small" id="starter-msg" role="status"></p></div>`;
  }

  function inject() {
    const main = document.getElementById('main'); if (!main || !LIVE) return;
    const view = A.state.view; const b = A.biz();
    if (view === 'dashboard' && !document.getElementById('starter-dash')) {
      const inner = profileCard(b) + orderCard(b) + websiteStatusCard(b) + (b.id === 'biz_autoprod' ? programsPanel() : '');
      if (!inner) return;
      const html = `<div id="starter-dash" data-biz="${esc(b.id)}">${inner}</div>`;
      const hello = document.getElementById('ux-hello');
      if (hello) hello.insertAdjacentHTML('afterend', html);
      else { const h = main.querySelector('.view-head'); if (h) h.insertAdjacentHTML('afterend', html); else main.insertAdjacentHTML('afterbegin', html); }
    }
    if (view === 'account' && !document.getElementById('starter-settings')) {
      const bkp = main.querySelector('[id^=bkp-]');
      const card = bkp ? bkp.closest('.card') : null;
      if (card) card.insertAdjacentHTML('afterend', settingsCard()); else main.insertAdjacentHTML('beforeend', settingsCard());
    }
    if (view === 'website' && b.id === 'biz_wc' && !document.getElementById('starter-site-wrap')) main.insertAdjacentHTML('beforeend', `<div id="starter-site-wrap">${websiteStatusCard(b)}</div>`);
  }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-starter]'); if (!t) return;
    if (t.dataset.starter === 'load') {
      const r = S.apply();
      const added = Object.values(r).reduce((a, x) => a + x, 0);
      try { sessionStorage.setItem('aphub_starter_msg', added ? `Starter data loaded (${r.boards} board${r.boards === 1 ? '' : 's'}, ${r.bookingTypes} booking type${r.bookingTypes === 1 ? '' : 's'} added).` : 'Starter data is already loaded — nothing to add.'); } catch (x) { /* ignore */ }
      location.reload();
    }
    if (t.dataset.starter === 'site-check') {
      const note = document.getElementById('site-status-note');
      if (note) note.textContent = 'Checking…';
      const st = HS.getJSON('site_status', {}) || {};
      const at = new Date().toLocaleString('en-AU', { timeZone: 'Australia/Sydney', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      try {
        await fetch('https://www.weightclassonline.com.au/', { mode: 'no-cors', cache: 'no-store' });
        st.biz_wc = { state: 'online', at, note: 'site responded' };
      } catch (err) {
        st.biz_wc = { state: 'unknown', at, note: 'could not check from this browser (cross-site check blocked or offline) — open the website to confirm' };
      }
      HS.setJSON('site_status', st);
      A.render();
    }
  });

  root.HubStarterUI = { profileCard, orderCard, websiteStatusCard, programsPanel };
  if (root.HubHooks) root.HubHooks.add(inject);
  inject();
  try {
    const m = sessionStorage.getItem('aphub_starter_msg');
    if (m) { sessionStorage.removeItem('aphub_starter_msg'); setTimeout(() => { const el = document.getElementById('starter-msg'); if (el) el.textContent = m; if (A.toast) A.toast(m); }, 300); }
  } catch (x) { /* ignore */ }
})(window);
