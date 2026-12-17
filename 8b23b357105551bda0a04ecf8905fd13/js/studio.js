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
  function frame(img, FW = OUT_W, FH = OUT_H) {
    const W0 = FW, H0 = FH;
    const c = document.createElement('canvas'); c.width = W0; c.height = H0;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const target = W0 / H0; const r = img.width / img.height;
    let sw, sh;
    if (r > target) { sh = img.height; sw = sh * target; } else { sw = img.width; sh = sw / target; }
    const sx = (img.width - sw) / 2, sy = (img.height - sh) / 2;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W0, H0);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W0, H0);
    return c;
  }

  function apply(baseCanvas, presetKey, amt = 1) {
    const p0 = PRESETS[presetKey] || PRESETS.warm;
    const p = amt === 1 ? p0 : Object.fromEntries(Object.entries(p0).map(([k, v]) => [k, typeof v === 'number' ? v * amt : v]));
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
    const mini = frame(img, 240, 180);
    const cache = {};
    const get = (k) => (cache[k] ||= apply(base, k).toDataURL('image/jpeg', 0.86));
    let preset = opts.preset || 'warm'; let showBefore = false; let amt = 100; let custom = null;
    const current = () => (amt === 100 || preset === 'original') ? get(preset) : custom;
    return new Promise((resolve) => {
      const host = document.createElement('div');
      host.className = 'sheet studio-sheet'; host.id = 'studioSheet';
      host.innerHTML = `<div class="panel">
        <div class="panel-head"><h2 style="margin:0">✨ Smart Photo Studio</h2><button class="btn ghost sm" data-s="cancel">Cancel</button></div>
        <p class="small muted" style="margin:4px 0 10px">Free automatic food-photo enhancement. Pick a style, compare, fine-tune, then use the photo.</p>
        <div class="studio-stage" id="studioStage"><img id="studioImg" alt="Dish photo preview"><img class="studio-before" id="studioBefore" alt=""><span class="split-line" id="splitLine"></span><span class="studio-tag" id="studioTag">After · Warm Feast</span><span class="studio-tag b2" id="studioTagB">Before</span></div>
        <div class="studio-presets" id="studioPresets">${ORDER.map((k) => `<button type="button" data-preset="${k}"><img alt="" data-thumb="${k}">${PRESETS[k].name}${k === 'warm' ? ' ★' : ''}</button>`).join('')}</div>
        <button class="btn big ghost" id="studioBA" style="margin-top:10px">👀 Hold / tap to see Before</button>
        <div class="studio-sliders">
          <label for="studioAmt">Strength <output id="studioAmtOut">100%</output></label><input type="range" id="studioAmt" min="0" max="150" step="10" value="100">
          <label for="studioSplit">Compare slider (drag to reveal Before) <output id="studioSplitOut">0%</output></label><input type="range" id="studioSplit" min="0" max="100" step="1" value="0">
        </div>
        <button class="btn primary big" id="studioUse" style="margin-top:10px">✔ Use this photo</button>
      </div>`;
      document.body.appendChild(host);
      const im = host.querySelector('#studioImg'); const tag = host.querySelector('#studioTag');
      const beforeUrl = base.toDataURL('image/jpeg', 0.86);
      host.querySelector('#studioBefore').src = beforeUrl;
      // preset thumbnails (tiny, fast)
      setTimeout(() => host.querySelectorAll('[data-thumb]').forEach((t) => { t.src = apply(mini, t.dataset.thumb).toDataURL('image/jpeg', 0.8); }), 30);
      const paint = () => {
        im.src = showBefore ? beforeUrl : current();
        tag.textContent = showBefore ? 'Before' : `After · ${PRESETS[preset].name}${amt !== 100 && preset !== 'original' ? ' ' + amt + '%' : ''}`;
        host.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('on', b.dataset.preset === preset && !showBefore));
      };
      let amtT;
      const amtIn = host.querySelector('#studioAmt');
      amtIn.oninput = () => {
        amt = +amtIn.value; host.querySelector('#studioAmtOut').textContent = amt + '%';
        clearTimeout(amtT); amtT = setTimeout(() => { custom = amt === 100 ? null : apply(base, preset, amt / 100).toDataURL('image/jpeg', 0.86); paint(); }, 120);
      };
      const split = host.querySelector('#studioSplit'); const bimg = host.querySelector('#studioBefore'); const line = host.querySelector('#splitLine'); const tagB = host.querySelector('#studioTagB');
      split.oninput = () => { const v = +split.value; host.querySelector('#studioSplitOut').textContent = v + '%'; bimg.style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)'; line.style.display = v > 0 && v < 100 ? 'block' : 'none'; line.style.left = v + '%'; tagB.style.display = v > 0 ? 'block' : 'none'; };
      host.querySelectorAll('[data-preset]').forEach((b) => b.onclick = () => { preset = b.dataset.preset; showBefore = false; pinned = false; custom = amt === 100 || preset === 'original' ? null : apply(base, preset, amt / 100).toDataURL('image/jpeg', 0.86); paint(); label(); });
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
      host.querySelector('#studioUse').onclick = () => done(current());
      host.dataset.studioPreset = preset;
      paint();
      window.LolaStudio._state = { getPreset: () => preset, get };
    });
  }

  window.LolaStudio = { PRESETS, process, open, frame, apply };
})();
