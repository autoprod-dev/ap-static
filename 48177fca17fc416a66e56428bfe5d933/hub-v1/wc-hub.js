/* Autoprod Hub v0.9.9 — WeightClass HQ business metrics (read-only).
   Shows client records (not removed), linked-to-coach, coaches, sign-ups as people
   (raw row counts in small type), active subscriptions (status = active), revenue
   and recent activity ONLY from a server-side aggregate feed (wc-hub-feed).
   No WeightClass key is in this file.
   Signed-out: owner sign-in required, dashes, no sample numbers.
   Signed-in: the feed is called with the Bypau owner session. 401/403 ask the
   owner to sign in again; 404 means the feed was not found. Never claims the
   feed is undeployed just because the visitor is signed out.
   EXAMPLE figures appear only under ?dev=samples. Owner gate reuses the Bypau sign-in session
   (aphub:bypau-auth). */
(function (root) {
  'use strict';
  const A = root.HubApp, HS = root.HubStore;
  if (!A || !HS) return;
  const CFG = (root.AUTOPROD_HUB_CONFIG && root.AUTOPROD_HUB_CONFIG.wcHubFeed) || {};
  const BIZ = 'biz_wc';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function sydneyStamp(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      const parts = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
      const g = (t) => (parts.find((p) => p.type === t) || {}).value || '';
      return `${g('day')}/${g('month')}/${g('year')} ${g('hour')}:${g('minute')}`;
    } catch (e) { return ''; }
  }

  function ownerSession() {
    const s = HS.getJSON('bypau-auth', null);
    return s && s.access_token ? s : null;
  }

  function samplesMode() { return !!(HS && HS.samples); }

  const SIGNED_OUT = 'Owner only. Sign in on Bypau → Integrations to load live WeightClass figures. No numbers are shown until you sign in.';
  const FEED_NOT_FOUND = 'The read-only WeightClass feed could not be found. No numbers are shown.';
  const AUTH_FAILED = 'Could not load WeightClass metrics. Sign in again as the Hub owner. No numbers are shown.';

  /* Samples only. Never used in live mode. */
  const SAMPLE = {
    clientsNotRemoved: 12,
    linkedToAccount: 4,
    coaches: 2,
    signups7: 2,
    signups7Raw: 3,
    signups30: 5,
    signups30Raw: 8,
    activeSubscriptions: 1,
    revenueLabel: 'EXAMPLE',
    activity: [
      { label: 'New client signed up', at: '2026-12-04T03:02:00Z' },
      { label: 'New signup', at: '2026-12-03T22:10:00Z' },
    ],
  };

  let feed = null; // { ok, metrics } from server, memory only — never written to disk
  let feedError = '';
  let feedMissing = false; // HTTP 404 from the feed URL

  function tile(label, value, hint) {
    const shown = value == null || value === '' ? '—' : String(value);
    const hintHtml = hint ? `<div class="small muted" data-wc-hint="${esc(label)}">${esc(hint)}</div>` : '';
    return `<div style="border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:10px 12px">
      <div class="small muted">${esc(label)}</div>
      <strong style="font-size:1.25rem" data-wc-metric="${esc(label)}">${esc(shown)}</strong>
      ${hintHtml}
    </div>`;
  }

  function rawHint(n) {
    if (n == null || n === '') return '';
    const v = Number(n);
    if (isNaN(v)) return '';
    return v === 1 ? '1 raw row' : `${v} raw rows`;
  }

  function activityList(items) {
    if (!items || !items.length) return '<p class="small muted">No recent activity to show.</p>';
    return `<ul class="small" id="wc-hub-activity" style="margin:6px 0 0;padding-left:18px">${items.map((it) => {
      const when = sydneyStamp(it.at);
      return `<li>${esc(it.label || 'Activity')}${when ? ' · ' + esc(when) : ''}</li>`;
    }).join('')}</ul>`;
  }

  function card() {
    const signed = ownerSession();
    const example = samplesMode();
    const data = example ? SAMPLE : (feed && feed.ok ? feed.metrics : null);
    const connected = !!(data && !example);
    let status;
    if (example) status = '<span class="pill amber">EXAMPLE</span>';
    else if (connected) status = '<span class="pill green">Read-only feed</span>';
    else if (!signed) status = '<span class="pill amber" id="wc-hub-state">Owner sign-in required</span>';
    else if (feedError) status = '<span class="pill amber" id="wc-hub-state">Could not load</span>';
    else if (feedMissing) status = '<span class="pill amber" id="wc-hub-state">Feed not found</span>';
    else status = '<span class="pill amber" id="wc-hub-state">Waiting for feed</span>';

    const tiles = data ? [
      tile('Client records (not removed)', data.clientsNotRemoved),
      tile('Linked to a coach account', data.linkedToAccount),
      tile('Coaches', data.coaches),
      tile('Sign-ups (7 days)', data.signups7, rawHint(data.signups7Raw)),
      tile('Sign-ups (30 days)', data.signups30, rawHint(data.signups30Raw)),
      tile('Active subscriptions', data.activeSubscriptions),
      tile('Revenue', data.revenueLabel || (data.revenue == null ? null : data.revenue)),
    ].join('') : [
      tile('Client records (not removed)', null),
      tile('Linked to a coach account', null),
      tile('Coaches', null),
      tile('Sign-ups (7 days)', null),
      tile('Sign-ups (30 days)', null),
      tile('Active subscriptions', null),
      tile('Revenue', null),
    ].join('');

    let ownerLine;
    if (!signed) {
      ownerLine = '<p class="small muted" id="wc-hub-owner">Owner only. Sign in on Bypau → Integrations to load live WeightClass figures.</p>';
    } else if (connected || example) {
      ownerLine = '<p class="small muted" id="wc-hub-owner">Signed in as the Hub owner. Figures are aggregate counts only — no names or emails.</p>';
    } else {
      ownerLine = '<p class="small muted" id="wc-hub-owner">Signed in as the Hub owner. Figures appear once the feed responds.</p>';
    }

    let reason = '';
    if (example) reason = '<p class="note" id="wc-hub-reason">EXAMPLE data for ?dev=samples only. Not live WeightClass HQ figures.</p>';
    else if (connected) reason = '';
    else if (!signed) reason = `<p class="note" id="wc-hub-reason">${esc(SIGNED_OUT)}</p>`;
    else if (feedMissing && !feedError) reason = `<p class="note" id="wc-hub-reason">${esc(FEED_NOT_FOUND)}</p>`;

    const emptyActivity = !signed
      ? '<p class="small muted" id="wc-hub-activity-empty">Sign in as the Hub owner to load activity.</p>'
      : (feedMissing
          ? '<p class="small muted" id="wc-hub-activity-empty">The feed was not found — no activity loaded.</p>'
          : '<p class="small muted" id="wc-hub-activity-empty">No activity loaded.</p>');

    return `<div class="card" id="wc-hub-metrics" data-biz="biz_wc">
      <h3 class="card-title">WeightClass HQ · business metrics ${status}</h3>
      <p class="small muted">Read-only. Client records that have not been removed, how many are linked to a coach account, coaches, sign-ups as people (raw rows in small type), subscriptions with status active, revenue and recent activity. No names or emails.</p>
      ${ownerLine}
      ${reason}
      ${feedError ? `<p class="note warn" id="wc-hub-error">${esc(feedError)}</p>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-top:8px">${tiles}</div>
      <p class="small" style="margin-top:10px"><strong>Recent activity</strong> <span class="muted">(Sydney time)</span></p>
      ${data ? activityList(data.activity) : emptyActivity}
    </div>`;
  }

  function inject() {
    const main = document.getElementById('main'); if (!main) return;
    const b = A.biz();
    if (A.state.view !== 'dashboard' || !b || b.id !== BIZ) return;
    if (document.getElementById('wc-hub-metrics')) return;
    const dash = document.getElementById('starter-dash');
    const html = card();
    if (dash) dash.insertAdjacentHTML('beforeend', html);
    else {
      const hello = document.getElementById('ux-hello');
      if (hello) hello.insertAdjacentHTML('afterend', html);
      else main.insertAdjacentHTML('beforeend', html);
    }
  }

  function sumObj(o) {
    if (!o || typeof o !== 'object') return null;
    let n = 0;
    Object.keys(o).forEach((k) => { const v = Number(o[k]); if (!isNaN(v)) n += v; });
    return n;
  }

  function normalize(metrics) {
    if (!metrics || typeof metrics !== 'object') return null;
    const clients = metrics.clients && typeof metrics.clients === 'object' ? metrics.clients : {};
    const activity = Array.isArray(metrics.recent_activity) ? metrics.recent_activity.map((it) => ({
      label: String((it && (it.type || it.label)) || 'activity').replace(/_/g, ' '),
      at: it && (it.at || it.ts) || '',
    })) : [];
    const people7 = metrics.signups_7d_people != null ? metrics.signups_7d_people : sumObj(metrics.signups_7d_people_by_role);
    const people30 = metrics.signups_30d_people != null ? metrics.signups_30d_people : sumObj(metrics.signups_30d_people_by_role);
    const linked = clients.linked_to_account_not_removed != null
      ? clients.linked_to_account_not_removed
      : clients.linked_to_account;
    return {
      clientsNotRemoved: clients.active != null ? clients.active : clients.total,
      clientsTotal: clients.total,
      linkedToAccount: linked,
      linkedToAccountAll: clients.linked_to_account,
      coaches: metrics.coaches,
      signups7: people7,
      signups7Raw: metrics.signups_7d_raw,
      signups30: people30,
      signups30Raw: metrics.signups_30d_raw,
      activeSubscriptions: metrics.active_subscriptions != null ? metrics.active_subscriptions : metrics.active_paying_subscriptions,
      revenue: metrics.revenue,
      activity,
    };
  }

  async function loadFeed() {
    if (samplesMode()) return;
    const url = CFG.url || '';
    if (!url) { feedError = ''; feedMissing = false; return; }
    const s = ownerSession();
    if (!s || !s.access_token) return;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: (root.AUTOPROD_HUB_CONFIG && root.AUTOPROD_HUB_CONFIG.bypauCloud && root.AUTOPROD_HUB_CONFIG.bypauCloud.publishableKey) || '',
          Authorization: 'Bearer ' + s.access_token,
        },
        body: '{}',
      });
      let body = null;
      try { body = await res.json(); } catch (e) { body = null; }
      if (res.status === 404) {
        feed = null;
        feedError = '';
        feedMissing = true;
        return;
      }
      if (res.status === 401 || res.status === 403) {
        feed = null;
        feedMissing = false;
        feedError = AUTH_FAILED;
        return;
      }
      if (!res.ok || !body || body.ok === false) {
        feed = null;
        feedMissing = false;
        feedError = 'Could not load WeightClass metrics (' + (body && body.error ? body.error : 'HTTP ' + res.status) + '). No numbers are shown.';
        return;
      }
      feed = { ok: true, metrics: normalize(body.metrics || body) };
      feedError = '';
      feedMissing = false;
    } catch (e) {
      feed = null;
      feedMissing = false;
      feedError = 'Could not reach the WeightClass metrics feed. No numbers are shown.';
    }
  }

  if (root.HubHooks) root.HubHooks.add(inject);
  inject();
  loadFeed().then(() => {
    const el = document.getElementById('wc-hub-metrics');
    if (el) el.remove();
    inject();
    if (root.HubV1 && root.HubV1.onWc) root.HubV1.onWc();
  }).catch(() => {});
  /* v1.0: card + metrics are exported so the Pulse and business screens can show them (read-only, memory only). */
  root.HubWcMetrics = { connected: () => !!(feed && feed.ok), signedOutReason: SIGNED_OUT, card, metrics: () => (feed && feed.ok ? feed.metrics : null) };
})(window);
