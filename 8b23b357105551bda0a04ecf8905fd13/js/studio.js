/* Lola Jing's Smart Photo Studio - ₱0 on-device food photo enhancement (HTML5 Canvas).
   Crops to clean 4:3 framing, balances brightness/contrast, boosts warmth & vibrance,
   adds subtle studio lighting with a soft vignette. Presets + Before/After. */
(function () {
  const PRESETS = {
    warm:   { name: 'Warm Feast', brightness: 0.04, contrast: 0.12, saturation: 0.22, warmth: 0.10, vignette: 0.22, light: 0.10 },
    bright: { name: 'Bright Natural', brightness: 0.10, contrast: 0.06, saturation: 0.10, warmth: 0.03, vignette: 0.08, light: 0.06 },
    crisp:  { name: 'Crisp Studio', brightness: 0.03, contrast: 0.22, saturation: 0.14, warmth: 0.00, vignette: 0.28, light: 0.14 },
    original: { name: 'Original', brightness: 0, contrast: 0, saturation: 0, warmth: 0, vignette: 0, light: 0 },
  };
  const ORDER = ['warm', 'bright', 'crisp', 'original'];
  const OUT_W = 1200, OUT_H = 900;

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      if (src instanceof Blob) {
        const url = URL.createObjectURL(src); const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image')); };
        img.src = url;
      } else if (typeof src === 'string') {
        const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('Could not read that image')); img.src = src;
      } else resolve(src);
    });
  }

  // centre-crop to 4:3 and scale to 1200x900
  function frame(img) {
    const c = document.createElement('canvas'); c.width = OUT_W; c.height = OUT_H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const target = OUT_W / OUT_H; const r = img.width / img.height;
    let sw, sh;
    if (r > target) { sh = img.height; sw = sh * target; } else { sw = img.width; sh = sw / target; }
    const sx = (img.width - sw) / 2, sy = (img.height - sh) / 2;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, OUT_W, OUT_H);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, OUT_W, OUT_H);
    return c;
  }

  function apply(baseCanvas, presetKey) {
    const p = PRESETS[presetKey] || PRESETS.warm;
    const c = document.createElement('canvas'); c.width = baseCanvas.width; c.height = baseCanvas.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(baseCanvas, 0, 0);
    if (presetKey === 'original') return c;
    const W = c.width, H = c.height;
    const id = ctx.getImageData(0, 0, W, H); const d = id.data;
    // auto brightness: nudge average luminance toward a pleasant mid-bright level
    let sum = 0; for (let i = 0; i < d.length; i += 16) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const avg = sum / (d.length / 16);
    const autoB = Math.max(-0.08, Math.min(0.14, (135 - avg) / 255));
    const bright = (p.brightness + autoB) * 255;
    const cf = 1 + p.contrast;
    const cx = W / 2, cy = H * 0.45; const maxD = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        let r = d[i], g = d[i + 1], b = d[i + 2];
        // brightness
        r += bright; g += bright; b += bright;
        // contrast around mid grey
        r = (r - 128) * cf + 128; g = (g - 128) * cf + 128; b = (b - 128) * cf + 128;
        // warmth: lift reds, lower blues
        r += p.warmth * 28; g += p.warmth * 8; b -= p.warmth * 26;
        // vibrance: boost less-saturated pixels more, protect already vivid ones
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b); const sat = mx <= 0 ? 0 : (mx - mn) / mx;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const vib = 1 + p.saturation * (1 - sat * 0.7);
        r = lum + (r - lum) * vib; g = lum + (g - lum) * vib; b = lum + (b - lum) * vib;
        // studio lighting: gentle centre glow + vignette
        const dist = Math.hypot(x - cx, y - cy) / maxD;
        const f = 1 + p.light * (1 - dist) - p.vignette * Math.pow(dist, 2.2);
        r *= f; g *= f; b *= f;
        d[i] = r < 0 ? 0 : r > 255 ? 255 : r; d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g; d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      }
    }
    ctx.putImageData(id, 0, 0);
    return c;
  }

  async function process(src, presetKey = 'warm') {
    const img = await loadImage(src);
    return apply(frame(img), presetKey).toDataURL('image/jpeg', 0.86);
  }

  // Opens the studio sheet. Resolves with enhanced JPEG data URL, or null if cancelled.
  async function open(src, opts = {}) {
    const img = await loadImage(src);
    const base = frame(img);
    const cache = {};
    const get = (k) => (cache[k] ||= apply(base, k).toDataURL('image/jpeg', 0.86));
    let preset = opts.preset || 'warm'; let showBefore = false;
    return new Promise((resolve) => {
      const host = document.createElement('div');
      host.className = 'sheet studio-sheet'; host.id = 'studioSheet';
      host.innerHTML = `<div class="panel">
        <div class="row between"><h2 style="margin:0">✨ Smart Photo Studio</h2><button class="btn ghost sm" data-s="cancel">Cancel</button></div>
        <p class="small muted" style="margin:4px 0 8px">Free automatic food-photo enhancement. Pick a style, compare, then use the photo.</p>
        <div class="studio-stage"><img id="studioImg" alt="Dish photo preview"><span class="studio-tag" id="studioTag">After · Warm Feast</span></div>
        <div class="studio-presets" id="studioPresets">${ORDER.map((k) => `<button type="button" data-preset="${k}">${PRESETS[k].name}${k === 'warm' ? ' ★' : ''}</button>`).join('')}</div>
        <button class="btn big" id="studioBA" style="margin-top:10px">👀 Hold / tap to see Before</button>
        <button class="btn primary big" id="studioUse" style="margin-top:10px">✔ Use this photo</button>
      </div>`;
      document.body.appendChild(host);
      const im = host.querySelector('#studioImg'); const tag = host.querySelector('#studioTag');
      const beforeUrl = base.toDataURL('image/jpeg', 0.86);
      const paint = () => {
        im.src = showBefore ? beforeUrl : get(preset);
        tag.textContent = showBefore ? 'Before' : `After · ${PRESETS[preset].name}`;
        host.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('on', b.dataset.preset === preset && !showBefore));
      };
      host.querySelectorAll('[data-preset]').forEach((b) => b.onclick = () => { preset = b.dataset.preset; showBefore = false; pinned = false; paint(); label(); });
      const ba = host.querySelector('#studioBA');
      // Tap toggles Before/After; press-and-hold peeks at Before and returns to After on release.
      let pinned = false; let downAt = 0;
      const label = () => { ba.textContent = showBefore ? '✨ Tap to see After' : '👀 Hold / tap to see Before'; };
      ba.onpointerdown = () => { downAt = performance.now(); showBefore = true; paint(); label(); };
      ba.onpointerup = () => {
        const tap = performance.now() - downAt < 350;
        if (tap) pinned = !pinned;
        showBefore = pinned; paint(); label();
      };
      ba.onpointerleave = ba.onpointercancel = () => { if (downAt) { showBefore = pinned; paint(); label(); } };
      ba.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pinned = !pinned; showBefore = pinned; paint(); label(); } };
      const done = (v) => { host.remove(); resolve(v); };
      host.querySelector('[data-s=cancel]').onclick = () => done(null);
      host.querySelector('#studioUse').onclick = () => done(get(preset));
      host.dataset.studioPreset = preset;
      paint();
      window.LolaStudio._state = { getPreset: () => preset, get };
    });
  }

  window.LolaStudio = { PRESETS, process, open, frame, apply };
})();
