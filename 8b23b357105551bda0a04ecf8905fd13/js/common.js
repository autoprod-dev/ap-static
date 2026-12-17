/* Shared helpers for Lola Jing's Boutique + Hub */
(function () {
  const C = window.LOLA_CONFIG;
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, storageKey: 'lola-auth' } });
  const CATEGORIES = ['Pancit & Noodles', 'Viands / Ulam', 'Bilao & Party Trays', 'Lumpia & Merienda', 'Desserts & Kakanin', 'Drinks', 'Others'];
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
    t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; t.hidden = false;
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

  window.L = { C, sb, CATEGORIES, SLOTS, SLOT_START, STATUS, $, $$, esc, peso, photoUrl, toast, manilaNow, manilaDateStr, slotStart, fmtDate, fmtDateTime, loadSettings, loadDishes, loadUsage, remaining, fileToJpeg, dataUrlToBlob, uploadPhoto };
})();
