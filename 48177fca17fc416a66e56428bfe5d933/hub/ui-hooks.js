/* Autoprod Hub — render hook for add-on modules. app.js's own navigation calls its internal render(), so
   wrapping HubApp.render alone misses screen changes. This observes #main and re-runs registered hooks after
   every redraw (hooks must be idempotent: check for their own element before inserting). */
(function (root) {
  'use strict';
  const hooks = [];
  let queued = false;
  function run() {
    queued = false;
    hooks.forEach((f) => { try { f(); } catch (e) { console.warn('hub hook failed', e); } });
  }
  function schedule() { if (!queued) { queued = true; Promise.resolve().then(run); } }
  function start() {
    const main = document.getElementById('main');
    if (!main) return;
    new MutationObserver(schedule).observe(main, { childList: true });
    schedule();
  }
  root.HubHooks = { add(f) { hooks.push(f); schedule(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
