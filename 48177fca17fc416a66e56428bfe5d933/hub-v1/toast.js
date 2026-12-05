/* Autoprod Hub v0.6.0 — toast queue. Toasts stack (newest nearest the bottom edge) and never overlap.
   At most `max` are visible; when another arrives the oldest visible one is dismissed early, and anything
   beyond the waiting limit is dropped. An identical message that is already showing is bumped (×2) instead of
   repeated. Each toast auto-dismisses after `duration` ms (longer for long messages); click to dismiss.
   The queue logic is pure (timers injected) and unit-tested in tests/work.unit.js; mount() wires it to the DOM. */
(function (root) {
  'use strict';
  function createQueue(opts) {
    opts = Object.assign({ max: 3, duration: 3200, perChar: 25, maxDuration: 7000, setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h), onChange: () => {} }, opts || {});
    let seq = 0;
    const visible = []; // newest last
    const timeFor = (msg) => Math.min(opts.maxDuration, opts.duration + Math.max(0, String(msg).length - 60) * opts.perChar);
    function arm(t) { if (t.timer) opts.clearTimer(t.timer); t.timer = opts.setTimer(() => dismiss(t.id), timeFor(t.msg)); }
    function dismiss(id) {
      const i = visible.findIndex((t) => t.id === id);
      if (i < 0) return false;
      const [t] = visible.splice(i, 1); if (t.timer) opts.clearTimer(t.timer);
      opts.onChange(list()); return true;
    }
    function push(msg, kind) {
      msg = String(msg == null ? '' : msg);
      const same = visible.find((t) => t.msg === msg);
      if (same) { same.count++; arm(same); visible.splice(visible.indexOf(same), 1); visible.push(same); opts.onChange(list()); return same.id; }
      const t = { id: ++seq, msg, kind: kind || 'info', count: 1, timer: null };
      visible.push(t); arm(t);
      while (visible.length > opts.max) { const old = visible.shift(); if (old.timer) opts.clearTimer(old.timer); }
      opts.onChange(list());
      return t.id;
    }
    function clear() { visible.splice(0).forEach((t) => t.timer && opts.clearTimer(t.timer)); opts.onChange(list()); }
    const list = () => visible.map((t) => ({ id: t.id, msg: t.msg, kind: t.kind, count: t.count }));
    return { push, dismiss, clear, list, timeFor, get max() { return opts.max; } };
  }
  /* DOM: a fixed bottom-centre stack; DOM order is newest first (so `.toast` matches the latest message). */
  function mount(doc, opts) {
    let box = doc.getElementById('toast-stack');
    if (!box) { box = doc.createElement('div'); box.id = 'toast-stack'; box.className = 'toast-stack'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); doc.body.appendChild(box); }
    const q = createQueue(Object.assign({}, opts, {
      onChange(items) {
        const want = items.slice().reverse();
        const have = new Map([...box.children].map((el) => [+el.dataset.toastId, el]));
        have.forEach((el, id) => { if (!want.some((t) => t.id === id)) el.remove(); });
        want.forEach((t, i) => {
          let el = have.get(t.id);
          if (!el) { el = doc.createElement('div'); el.className = 'toast'; el.dataset.toastId = t.id; el.title = 'Click to dismiss'; el.addEventListener('click', () => q.dismiss(t.id)); }
          el.textContent = t.msg + (t.count > 1 ? ' ×' + t.count : '');
          if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
        });
      },
    }));
    return q;
  }
  const api = { createQueue, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HubToast = api;
})(typeof window !== 'undefined' ? window : globalThis);
