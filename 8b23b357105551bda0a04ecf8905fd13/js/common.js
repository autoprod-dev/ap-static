/* Shared helpers for Lola Jing's Boutique + Hub */
(function () {
  const C = window.LOLA_CONFIG;
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, storageKey: 'lola-auth' } });
  const CATEGORIES = ['Crispy Favourites', 'Snacks & Merienda', 'Ready-to-Cook', 'Pancit & Noodles', 'Viands / Ulam', 'Bilao & Party Trays', 'Lumpia & Merienda', 'Desserts & Kakanin', 'Drinks', 'Others'];
  const SLOTS = ['Morning (8am - 11am)', 'Midday (11am - 2pm)', 'Afternoon (2pm - 5pm)', 'Evening (5pm - 8pm)'];
  const SLOT_START = { 'Morning (8am - 11am)': 8, 'Midday (11am - 2pm)': 11, 'Afternoon (2pm - 5pm)': 14, 'Evening (5pm - 8pm)': 17 };
  const STATUS = { pending_payment: 'Pending Payment', paid: 'Paid', preparing: 'Preparing', ready: 'Ready / Delivered', cancelled: 'Cancelled' };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const photoUrl = (p) => !p ? '' : (/^https?:/.test(p) ? p : `${C.SUPABASE_URL}/storage/v1/object/public/lola-photos/${p}`);

  let toastT;
  function toast(msg, err = false) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; t.hidden = false; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, err ? 5000 : 2800);
  }

  // Manila date helpers
  function manilaNow() { return new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila' })); }
  function manilaDateStr(d = new Date()) {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    return p; // YYYY-MM-DD
  }
  function slotStart(dateStr, slot) {
    const h = SLOT_START[slot] ?? 8;
    return new Date(`${dateStr}T${String(h).padStart(2, '0')}:00:00+08:00`);
  }
  function fmtDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T12:00:00+08:00');
    return d.toLocaleDateString('en-PH', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Manila' });
  }
  function fmtDateTime(iso) {
    return new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  }

  async function loadSettings() {
    const { data, error } = await sb.from('lola_settings').select('*').eq('id', 1).single();
    if (error) throw error; return data;
  }
  async function loadDishes(staff = false) {
    let q = sb.from('lola_dishes').select('*').order('sort_order').order('created_at');
    if (!staff) q = q.eq('published', true);
    const { data, error } = await q; if (error) throw error; return data || [];
  }
  async function loadUsage(dateStr) {
    let q = sb.from('lola_stock_usage').select('*');
    if (dateStr) q = q.eq('for_date', dateStr);
    const { data, error } = await q; if (error) throw error; return data || [];
  }
  function remaining(dish, usage, dateStr) {
    if (dish.daily_limit === null || dish.daily_limit === undefined) return null;
    const u = usage.find((x) => x.dish_id === dish.id && x.for_date === dateStr);
    return Math.max(0, dish.daily_limit - (u ? u.used : 0));
  }

  // Resize/compress an image file in the browser -> JPEG data URL (keeps uploads small on PH mobile data)
  function fileToJpeg(file, maxSide = 1400, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image')); };
      img.src = url;
    });
  }
  function dataUrlToBlob(d) {
    const [h, b] = d.split(','); const mime = /data:(.*?);/.exec(h)[1];
    const bin = atob(b); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  async function uploadPhoto(dataUrl, folder = 'dishes') {
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await sb.storage.from('lola-photos').upload(path, dataUrlToBlob(dataUrl), { contentType: 'image/jpeg', upsert: false });
    if (error) throw error; return path;
  }


  // ---------- v1.2.0 UI helpers: icons, brand theming, illustrated dish art, celebrations ----------
  const IC = {
    cart: '<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20.5" r="1.3"/><circle cx="17" cy="20.5" r="1.3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
    store: '<path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>',
    bag: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
    qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2v2M18 18h2v2"/>',
    wallet: '<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-3v3M16 13.5h.01"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
    chef: '<path d="M7 14a4 4 0 1 1 1.5-7.7A4.5 4.5 0 0 1 16.4 6 4 4 0 1 1 17 14v6H7z"/><path d="M7 17h10"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
    megaphone: '<path d="M3 10v4h4l8 5V5L7 10zM18 9a4 4 0 0 1 0 6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15zM5 19l8-8"/>',
    heart: '<path d="M12 20s-8-4.6-8-10.2A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.8C20 15.4 12 20 12 20z"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-1.2-1-1.5-1-2.7 0-1 .8-1.5 2-1.5h2a4 4 0 0 0 4-4C21 6.5 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    gift: '<path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7S10.5 3 8 3.8 9 7 12 7zM12 7s1.5-4 4-3.2S15 7 12 7z"/>',
  };
  const icon = (n, cls = 'i') => '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>';

  const DEFAULT_LOGO = 'assets/lola-jings-logo.svg';
  function logoSrc(s) {
    const u = s && s.brand && s.brand.logo_url;
    if (!u) return DEFAULT_LOGO;
    if (/^(https?:|data:)/.test(u) || u.startsWith('assets/')) return u;
    return photoUrl(u);
  }
  const HEX = /^#[0-9a-f]{6}$/i;
  function mixHex(a, b, t) {
    const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  // Applies Hub-editable brand colours to CSS variables (works for Boutique, Hub and the live preview iframe)
  function applyBrand(s, doc = document) {
    const b = (s && s.brand) || {}; const r = doc.documentElement.style;
    const set = (k, v) => v ? r.setProperty(k, v) : r.removeProperty(k);
    const br = HEX.test(b.primary || '') ? b.primary : null;
    set('--brand', br); set('--brand-2', br && mixHex(br, '#ffffff', 0.1)); set('--brand-d', br && mixHex(br, '#000000', 0.25)); set('--brand-l', br && mixHex(br, '#ffffff', 0.86));
    const go = HEX.test(b.accent || '') ? b.accent : null;
    set('--gold', go); set('--gold-l', go && mixHex(go, '#ffffff', 0.82));
    const bg = HEX.test(b.background || '') ? b.background : null;
    set('--canvas', bg); set('--canvas-2', bg && mixHex(bg, '#8a6a4a', 0.07)); set('--paper', bg && mixHex(bg, '#ffffff', 0.6));
    const m = doc.querySelector('meta[name=theme-color]'); if (m) m.content = bg || '#FBF7F0';
  }

  // Warm illustrated placeholder for dishes without a photo yet
  function hash(s) { let h = 0; for (const ch of String(s || '')) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); }
  const TONES = [['#FCE6C8', '#F4C58E'], ['#F9DCCB', '#EDB08F'], ['#FBEBC0', '#F1CF7A'], ['#E8EFD9', '#C9DBA9'], ['#F6E0D2', '#E7B79A'], ['#FFF0D1', '#F7D28C']];
  function foodSvg(kind) {
    const G = '#E2A23F', GD = '#B8741F';
    const k = {
      nugget: '<g fill="' + G + '" stroke="' + GD + '" stroke-width="2.5">' + [[78, 88, -12], [118, 82, 14], [96, 118, 6], [132, 116, -20], [64, 122, 22]].map(([x, y, r]) => '<path transform="translate(' + x + ' ' + y + ') rotate(' + r + ')" d="M-20 -4c2-12 16-14 24-10s18 4 16 16-14 14-22 12-20-6-18-18z"/>').join('') + '</g><g fill="#FFE07A">' + '<circle cx="80" cy="84" r="2"/><circle cx="120" cy="80" r="2"/><circle cx="98" cy="114" r="2"/><circle cx="134" cy="112" r="2"/></g>',
      taco: '<path d="M40 128a60 60 0 0 1 120 0z" fill="#F0BE5A" stroke="' + GD + '" stroke-width="3"/><path d="M48 112q8-14 16-6t16-8 16 6 16-8 16 6 16-6 14 14" fill="none" stroke="#6BA34A" stroke-width="9" stroke-linecap="round"/><circle cx="76" cy="100" r="6" fill="#D9442E"/><circle cx="104" cy="94" r="6" fill="#D9442E"/><circle cx="128" cy="102" r="6" fill="#D9442E"/><path d="M60 110h80" stroke="#FFD84D" stroke-width="5" stroke-dasharray="6 7" stroke-linecap="round"/>',
      lumpia: [0, 1, 2, 3].map((i) => '<rect x="48" y="' + (70 + i * 20) + '" width="96" height="16" rx="8" fill="' + (i % 2 ? '#D9963A' : G) + '" stroke="' + GD + '" stroke-width="2.5" transform="rotate(-12 100 100)"/>').join('') + '<circle cx="146" cy="138" r="16" fill="#C8361F" stroke="#fff" stroke-width="4"/>',
      empanada: '<path d="M40 126Q100 36 160 126z" fill="#E9AE4C" stroke="' + GD + '" stroke-width="3"/>' + [52, 66, 80, 94, 108, 122, 136, 150].map((x) => '<circle cx="' + x + '" cy="126" r="6" fill="#D8963A" stroke="' + GD + '" stroke-width="2"/>').join('') + '<path d="M78 96q22-14 44 0" stroke="#F7D58C" stroke-width="4" fill="none" stroke-linecap="round"/>',
      galantina: [[74, 96], [118, 90], [98, 128]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="24" fill="#F2C9B5" stroke="#C98A6A" stroke-width="3"/><circle cx="' + x + '" cy="' + y + '" r="8" fill="#FFD54A"/><circle cx="' + (x - 12) + '" cy="' + (y - 6) + '" r="3" fill="#D9442E"/><circle cx="' + (x + 10) + '" cy="' + (y + 10) + '" r="3" fill="#6BA34A"/>').join(''),
      inasal: '<path d="M60 120c-10-26 18-56 50-48s38 40 18 54-58 20-68-6z" fill="#D9792F" stroke="#9C4B17" stroke-width="3"/><path d="M76 96l40 18M80 112l34 10M92 84l26 16" stroke="#7A3510" stroke-width="5" stroke-linecap="round" opacity=".7"/><path d="M126 128l18 14" stroke="#F4E9DA" stroke-width="9" stroke-linecap="round"/><circle cx="148" cy="146" r="7" fill="#F4E9DA"/><circle cx="58" cy="140" r="9" fill="#FFE07A" stroke="#E0B23A" stroke-width="2"/>',
      noodle: '<g fill="none" stroke="#F0A93A" stroke-width="5" stroke-linecap="round">' + [0, 1, 2, 3, 4].map((i) => '<path d="M' + (56 + i * 6) + ' ' + (86 + i * 9) + 'q22-14 44 0t44 0"/>').join('') + '</g><circle cx="80" cy="96" r="7" fill="#E8735A"/><circle cx="122" cy="112" r="7" fill="#E8735A"/><circle cx="100" cy="128" r="6" fill="#FFE07A"/>',
      flan: '<ellipse cx="100" cy="122" rx="54" ry="16" fill="#C9822B"/><path d="M58 120l8-36h68l8 36z" fill="#F7CC6A"/><ellipse cx="100" cy="84" rx="34" ry="10" fill="#B4661C"/>',
      bowl: '<path d="M44 102h112a56 50 0 0 1-112 0z" fill="#F4E9DA" stroke="#C9A37A" stroke-width="3"/><path d="M52 102q48-30 96 0" fill="#E2A23F"/><path class="s" d="M80 76q-8-10 0-20M100 72q-8-10 0-20M120 76q-8-10 0-20" stroke="#C9A37A" stroke-width="3" fill="none" stroke-linecap="round"/>',
    };
    return k[kind] || k.bowl;
  }
  function dishKind(d) {
    const n = (d.name + ' ' + d.category).toLowerCase();
    if (/nugget/.test(n)) return 'nugget'; if (/taco/.test(n)) return 'taco'; if (/shanghai|lumpia|spring roll/.test(n)) return 'lumpia';
    if (/empanada|pie/.test(n)) return 'empanada'; if (/galantina|embutido|hamon/.test(n)) return 'galantina'; if (/inasal|chicken|lechon|bbq|pork/.test(n)) return 'inasal';
    if (/pancit|noodle|bihon|canton|spaghetti|palabok/.test(n)) return 'noodle'; if (/flan|dessert|kakanin|cake|leche/.test(n)) return 'flan';
    return 'bowl';
  }
  function plateSvg(d, cls = 'plate') {
    return '<svg class="' + cls + '" viewBox="0 0 200 200" aria-hidden="true"><ellipse cx="100" cy="110" rx="92" ry="84" fill="#5a3a20" opacity=".10"/><circle cx="100" cy="100" r="90" fill="#FFFDF8"/><circle cx="100" cy="100" r="90" fill="none" stroke="#EADBC6" stroke-width="2"/><circle cx="100" cy="100" r="72" fill="#F7EFE3"/>' +
      '<path d="M34 122C52 56 140 40 168 82 146 136 72 152 34 122z" fill="#5E8C4A" opacity=".9"/><path d="M40 120C80 96 120 80 162 84" stroke="#3E6B30" stroke-width="2" fill="none"/>' + foodSvg(dishKind(d)) + '</svg>';
  }
  function dishArt(d, label = true) {
    const t = TONES[hash(d.name) % TONES.length];
    return '<div class="art" style="background:radial-gradient(70% 70% at 30% 20%,' + t[0] + ',' + t[1] + ')">' + plateSvg(d) + (label ? '<span class="art-label">Photo coming soon</span>' : '') + '</div>';
  }
  function confetti(n = 90) {
    const host = document.createElement('div'); host.className = 'confetti';
    const cols = ['#FFC21A', '#B84A27', '#3D6B52', '#1E2460', '#D49A3A', '#F28C6B'];
    for (let i = 0; i < n; i++) {
      const e = document.createElement('i');
      e.style.left = Math.random() * 100 + 'vw'; e.style.background = cols[i % cols.length];
      e.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px'); e.style.setProperty('--rot', (Math.random() * 900 - 450) + 'deg');
      e.style.animationDelay = Math.random() * 0.5 + 's'; e.style.animationDuration = 2 + Math.random() * 1.6 + 's';
      host.appendChild(e);
    }
    document.body.appendChild(host); setTimeout(() => host.remove(), 4500);
  }


  // ---------- v1.3.0 Booking Calendar & 5-day preorder helpers (Asia/Manila) ----------
  function formatLeadTime(hours) {
    const h = Math.max(0, Math.round(Number(hours || 0)));
    if (h < 24) return h + 'h';
    const d = Math.floor(h / 24), rem = h % 24;
    if (rem === 0) return d + (d === 1 ? ' day' : ' days') + ' (' + h + 'h)';
    return d + 'd ' + rem + 'h (' + h + 'h)';
  }
  function leadLabel(hours) { return formatLeadTime(hours); }
  function leadBadge(hours) { return 'Order ' + formatLeadTime(hours) + ' ahead'; }
  function blockedMap(raw) {
    const out = {};
    if (!raw) return out;
    if (Array.isArray(raw)) { raw.forEach((x) => { if (typeof x === 'string') out[x] = ''; else if (x && x.date) out[x.date] = x.reason || ''; }); return out; }
    if (typeof raw === 'object') { Object.keys(raw).forEach((k) => { if (/^\d{4}-\d{2}-\d{2}$/.test(k)) out[k] = String(raw[k] ?? ''); }); }
    return out;
  }
  function isBlocked(settings, dateStr) { return Object.prototype.hasOwnProperty.call(blockedMap(settings?.blocked_dates), dateStr); }
  function blockedReason(settings, dateStr) { return blockedMap(settings?.blocked_dates)[dateStr] || ''; }
  function dateHasSlot(settings, dateStr) {
    const lead = (settings?.lead_time_hours ?? 120) * 3600e3;
    return SLOTS.some((sl) => slotStart(dateStr, sl).getTime() >= Date.now() + lead);
  }
  function earliestAvailableDate(settings) {
    for (let i = 0; i < 180; i++) {
      const ds = manilaDateStr(new Date(Date.now() + i * 86400e3));
      if (dateHasSlot(settings, ds) && !isBlocked(settings, ds)) return ds;
    }
    return manilaDateStr(new Date(Date.now() + 5 * 86400e3));
  }
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function parseYM(dateStr) {
    const [y, m] = (dateStr || manilaDateStr()).split('-').map(Number);
    return { year: y, month: m };
  }
  function addMonths(ym, delta) {
    const d = new Date(Date.UTC(ym.year, ym.month - 1 + delta, 1));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
  }
  function monthGrid(year, month) {
    const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      cells.push({ dateStr, day });
    }
    return { year, month, label: MONTHS[month - 1] + ' ' + year, cells };
  }

  window.L = { C, sb, CATEGORIES, SLOTS, SLOT_START, STATUS, $, $$, esc, peso, photoUrl, toast, manilaNow, manilaDateStr, slotStart, fmtDate, fmtDateTime, loadSettings, loadDishes, loadUsage, remaining, fileToJpeg, dataUrlToBlob, uploadPhoto, icon, IC, applyBrand, logoSrc, DEFAULT_LOGO, dishArt, plateSvg, confetti, mixHex, formatLeadTime, leadLabel, leadBadge, blockedMap, isBlocked, blockedReason, dateHasSlot, earliestAvailableDate, parseYM, addMonths, monthGrid, VERSION: '1.3.0' };
})();
