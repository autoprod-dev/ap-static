/* Autoprod Hub — social analytics import engine (no network, no tokens, no live accounts).
   Reads the export files you download yourself from X, Meta Business Suite (Instagram + Facebook Page)
   and YouTube Studio, plus each platform's "download your data" JSON for comments / DMs.
   Auto-detects platform + type, maps columns tolerantly (AU dates dd/mm/yyyy, 1,234 / 1.2K numbers, BOM, ;-CSV,
   title lines above the header) and merges the rows into a business's social data without duplicates.
   Pure functions on plain objects, so it runs in the browser and in Node tests. Depends on square-import.js helpers. */
(function (root) {
  'use strict';
  const SQ = root.HubSquare || (typeof require === 'function' ? require('./square-import.js') : null);

  const PLATFORMS = { x: 'X', instagram: 'Instagram', facebook: 'Facebook Page', youtube: 'YouTube' };
  const PLAT_ORDER = ['x', 'instagram', 'facebook', 'youtube'];
  const KIND_LABEL = { posts: 'Post / video performance', daily: 'Daily metrics over time', engagement: 'Comments & messages', owner: 'Account info' };
  const KIND_ORDER = ['posts', 'daily', 'engagement'];
  const METRIC_LABEL = { followers: 'Followers (total)', followersNet: 'New followers / subscribers (net)', views: 'Views', impressions: 'Impressions', reach: 'Reach', engagements: 'Engagements', likes: 'Likes', comments: 'Comments', shares: 'Shares' };
  const platLabel = (p) => PLATFORMS[p] || (p === 'mixed' ? 'Several platforms' : p || '');

  /* ---------- small helpers ---------- */
  const norm = (h) => String(h == null ? '' : h).toLowerCase().replace(/[^a-z0-9]/g, '');
  const clip = (s, n) => { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const hash = (s) => { let h = 5381; s = String(s); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const unescapeHtml = (s) => String(s == null ? '' : s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const handleKey = (s) => norm(String(s || '').replace(/^@/, ''));

  /* Meta's JSON downloads store UTF-8 as latin-1 escapes ("Ã©" for "é"); repair when it looks like that. */
  function fixMojibake(s) {
    s = String(s == null ? '' : s);
    if (!/[\u00c2-\u00f4][\u0080-\u00bf]/.test(s)) return s;
    try {
      const codes = [...s].map((c) => c.charCodeAt(0));
      if (codes.some((c) => c > 255)) return s;
      return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(codes));
    } catch (e) { return s; }
  }

  function num(v) {
    if (v == null) return null;
    let s = String(v).trim();
    if (!s || /^(-|--|—|n\/a|na|null|no data|undefined)$/i.test(s)) return null;
    let mult = 1;
    const k = s.match(/^([-+]?[\d.,]+)\s*([kKmM])$/);
    if (k) { s = k[1]; mult = /k/i.test(k[2]) ? 1e3 : 1e6; }
    s = s.replace(/%$/, '').replace(/\s/g, '');
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '');
    else if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
    else s = s.replace(/,/g, '');
    const n = parseFloat(s);
    return isNaN(n) ? null : Math.round(n * mult * 100) / 100;
  }

  /* ---------- dates (AU) ---------- */
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function sydney(ms) {
    const f = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    const p = {}; f.formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
    return { date: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute };
  }
  function offMs(z) {
    if (!z || /^(Z|UTC|GMT)$/i.test(z)) return 0;
    const m = z.match(/^([+-])(\d{2}):?(\d{2})$/);
    return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) * 60000 : 0;
  }
  /* -> {date:'YYYY-MM-DD', time:'HH:MM'|''}. Values that carry a timezone (X, ISO "Z") are converted to Sydney time. */
  function parseDT(v, order) {
    let s = String(v == null ? '' : v).trim();
    if (!s) return { date: '', time: '' };
    if (/^\d{13}$/.test(s)) return sydney(+s);
    if (/^\d{10}$/.test(s)) return sydney(+s * 1000);
    let m = s.match(/^[A-Za-z]{3,9},?\s+([A-Za-z]{3,9})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})\s+(Z|[+-]\d{4})\s+(\d{4})$/);
    if (m) { const mi = MON.indexOf(m[1].slice(0, 3).toLowerCase()); if (mi > -1) return sydney(Date.UTC(+m[7], mi, +m[2], +m[3], +m[4], +m[5]) - offMs(m[6])); }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2})$/i);
    if (m) return sydney(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - offMs(m[7]));
    s = s.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, '');
    let time = '';
    const tm = s.match(/[\s,T]+(?:at\s+)?(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?)\s*(?:Z|UTC|GMT|AEDT|AEST)?$/i);
    if (tm) { s = s.slice(0, tm.index).trim(); const t = SQ.parseTime(tm[1]); time = t ? t.slice(0, 5) : ''; }
    return { date: SQ.parseDate(s, order) || '', time };
  }
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  /* ---------- reading files ---------- */
  const KNOWN_HEADERS = ['date', 'time', 'postid', 'tweetid', 'content', 'permalink', 'publishtime', 'platform', 'author', 'commentid', 'videotitle', 'impressions', 'reach', 'views', 'followers', 'likes', 'primary'];

  /* text -> source object: {type:'table', headers, rows, title} | {type:'json', data, archive} */
  function readSource(text, filename) {
    text = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    const t = text.trim();
    const arch = t.match(/^window\.YTD\.([A-Za-z0-9_]+)\.part\d+\s*=\s*/);
    if (arch) {
      let data;
      try { data = JSON.parse(t.slice(arch[0].length).replace(/;\s*$/, '')); } catch (e) { return { type: 'error', error: 'This looks like an X archive file but could not be read (' + e.message + ').' }; }
      return { type: 'json', archive: arch[1].toLowerCase(), data, filename };
    }
    if (/^[\[{]/.test(t)) {
      try {
        const data = JSON.parse(t);
        const tab = jsonToTable(data);
        if (tab) return Object.assign({ type: 'table', filename }, tab);
        return { type: 'json', archive: '', data, filename };
      } catch (e) { return { type: 'error', error: 'Could not read this JSON file (' + e.message + ').' }; }
    }
    const rows = SQ.parseCSV(text);
    if (!rows.length) return { type: 'error', error: 'The file is empty.' };
    const nonEmpty = (r) => r.filter((c) => String(c).trim() !== '').length;
    let h = -1;
    for (let i = 0; i < Math.min(6, rows.length - 1); i++) {
      if (/^sep=/i.test(String(rows[i][0]).trim()) && nonEmpty(rows[i]) <= 1) continue;
      if (nonEmpty(rows[i]) >= 2 && rows[i].some((c) => KNOWN_HEADERS.includes(norm(c)))) { h = i; break; }
    }
    if (h < 0) for (let i = 0; i < Math.min(6, rows.length - 1); i++) { if (nonEmpty(rows[i]) >= 2 && !/^sep=/i.test(String(rows[i][0]))) { h = i; break; } }
    if (h < 0) h = 0;
    const title = rows.slice(0, h).filter((r) => !/^sep=/i.test(String(r[0]).trim())).map((r) => r.filter(Boolean).join(' ')).join(' · ');
    return { type: 'table', filename, headers: rows[h].map((x) => String(x).trim()), rows: rows.slice(h + 1), title, headerLine: h + 1 };
  }

  /* A JSON array (or {data:[...]} / {items:[...]}) of flat objects behaves like a CSV. */
  function jsonToTable(data) {
    let arr = Array.isArray(data) ? data : null;
    if (!arr && data && typeof data === 'object') { const k = Object.keys(data).find((x) => Array.isArray(data[x]) && data[x].length && data[x].every((o) => o && typeof o === 'object' && !Array.isArray(o))); if (k) arr = data[k]; }
    if (!arr || !arr.length || !arr.every((o) => o && typeof o === 'object' && !Array.isArray(o))) return null;
    if (arr.some((o) => o.string_map_data || o.messageCreate || o.tweet || o.dmConversation || o.messages || Object.keys(o).some((k) => Array.isArray(o[k])))) return null;
    if (!Array.isArray(data) && (data.comments_v2 || data.messages || data.participants)) return null;
    const flat = (o, pre, out) => { Object.keys(o).forEach((k) => { const v = o[k]; if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, pre + k + '_', out); else if (!Array.isArray(v)) out[pre + k] = v; }); return out; };
    const flats = arr.map((o) => flat(o, '', {}));
    const headers = []; flats.forEach((o) => Object.keys(o).forEach((k) => { if (!headers.includes(k)) headers.push(k); }));
    if (headers.length < 2) return null;
    return { headers, rows: flats.map((o) => headers.map((k) => (o[k] == null ? '' : String(o[k])))), title: '', headerLine: 0, fromJson: true };
  }

  /* ---------- field maps ---------- */
  const POST_BASE = {
    id: ['tweetid', 'postid', 'mediaid', 'id'],
    url: ['tweetpermalink', 'postlink', 'permalink', 'posturl', 'link', 'url'],
    text: ['tweettext', 'posttext', 'description', 'caption', 'message', 'text', 'title'],
    date: ['time', 'publishtime', 'publishedat', 'postdate', 'createdat', 'created', 'published', 'date', 'timestamp'],
    type: ['posttype', 'type', 'mediatype', 'format'],
    views: ['views', 'plays', 'videoplays', 'videoviews'],
    reach: ['reach', 'accountsreached', 'lifetimepostreach', 'postreach'],
    impressions: ['impressions', 'lifetimepostimpressions', 'postimpressions'],
    likes: ['likes', 'favorites', 'favourites', 'likesandreactions', 'reactions', 'totalreactions'],
    comments: ['comments', 'replies'],
    shares: ['shares', 'retweets', 'reposts'],
    saves: ['saves', 'saved', 'bookmarks'],
    clicks: ['linkclicks', 'urlclicks', 'clicks'],
    engagements: ['engagements', 'totalengagements', 'interactions', 'totalinteractions'],
    follows: ['follows', 'newfollowers', 'followsgained'],
    watchHours: [],
    platformCol: ['platform', 'publishingplatform', 'network'],
  };
  const POST_LABEL = { id: 'Post / video ID', url: 'Link', text: 'Text / title', date: 'Published', type: 'Type', views: 'Views', reach: 'Reach', impressions: 'Impressions', likes: 'Likes / reactions', comments: 'Comments / replies', shares: 'Shares / reposts', saves: 'Saves', clicks: 'Link clicks', engagements: 'Engagements', follows: 'Follows / subscribers', watchHours: 'Watch time (hours)', platformCol: 'Platform' };
  const POST_FAMILY = {
    x: { views: [], id: ['tweetid', 'postid', 'id'], impressions: ['impressions'] },
    youtube: { id: ['content', 'videoid', 'id'], text: ['videotitle', 'title'], date: ['videopublishtime', 'publishtime', 'date'], views: ['views'], impressions: ['impressions'], follows: ['subscribers', 'subscribersgained'], watchHours: ['watchtimehours'], likes: ['likes'], comments: ['comments', 'commentsadded'], shares: ['shares'] },
  };
  const DAILY_DEFS = {
    date: ['date', 'day', 'time'],
    followers: ['followers', 'totalfollowers', 'followercount', 'pagefollowers'],
    followersNet: ['follows', 'newfollowers', 'newfollows', 'followersgained', 'followerchange', 'netfollowers', 'subscribers', 'subscribersgained', 'netsubscribers'],
    views: ['views', 'videoviews'],
    reach: ['reach'],
    impressions: ['impressions'],
    engagements: ['engagements', 'totalengagements', 'interactions'],
    likes: ['likes', 'favorites', 'reactions'],
    comments: ['comments', 'replies'],
    shares: ['shares', 'retweets', 'reposts'],
    posts: ['tweetspublished', 'postspublished', 'posts', 'postsandstories'],
    clicks: ['linkclicks', 'urlclicks', 'clicks'],
    watchHours: ['watchtimehours'],
    primary: ['primary'],
  };
  const DAILY_LABEL = { date: 'Date', followers: 'Followers (total)', followersNet: 'New followers (net)', views: 'Views', reach: 'Reach', impressions: 'Impressions', engagements: 'Engagements', likes: 'Likes', comments: 'Comments', shares: 'Shares / reposts', posts: 'Posts published', clicks: 'Clicks', watchHours: 'Watch time (hours)', primary: 'Metric column ("Primary")' };
  const ENG_DEFS = {
    platformCol: ['platform', 'network', 'channel', 'source'],
    kindCol: ['type', 'kind', 'messagetype'],
    dir: ['direction', 'dir'],
    author: ['author', 'from', 'fromname', 'name', 'sender', 'sendername', 'user', 'username', 'handle', 'commenter'],
    email: ['email', 'emailaddress'],
    phone: ['phone', 'mobile', 'phonenumber'],
    text: ['text', 'message', 'comment', 'commenttext', 'content', 'body'],
    date: ['date', 'time', 'timestamp', 'datetime', 'createdat', 'commentcreatetimestamp'],
    postRef: ['post', 'onpost', 'postid', 'postlink', 'videoid', 'link', 'url'],
    id: ['id', 'commentid', 'messageid'],
  };
  const ENG_LABEL = { platformCol: 'Platform', kindCol: 'Type (comment / DM)', dir: 'Direction', author: 'From', email: 'Email', phone: 'Phone', text: 'Message', date: 'Date', postRef: 'On post / video', id: 'ID' };

  function mapFields(defs, labels, headers, family) {
    const normed = headers.map(norm);
    const map = {}, report = [];
    Object.keys(defs).forEach((f) => {
      const aliases = (family && family[f]) || defs[f];
      let idx = -1;
      for (const a of aliases) { const i = normed.indexOf(a); if (i > -1) { idx = i; break; } }
      if (idx > -1) map[f] = idx;
      report.push({ field: f, label: labels[f] || f, columns: idx > -1 ? [headers[idx]] : [], found: idx > -1, req: false });
    });
    return { map, report };
  }

  /* ---------- platform / kind detection ---------- */
  function platFromWord(v) {
    const s = String(v || '').toLowerCase();
    if (/(^|[^a-z])(x|twitter|tweet)([^a-z]|$)/.test(s) || /^x$/.test(s)) return 'x';
    if (/insta|(^|[^a-z])ig([^a-z]|$)/.test(s)) return 'instagram';
    if (/facebook|(^|[^a-z])fb([^a-z]|$)|(^|[^a-z])page([^a-z]|$)/.test(s)) return 'facebook';
    if (/youtube|(^|[^a-z])yt([^a-z]|$)|table data|chart data|(^|[^a-z])totals?([^a-z]|$)/.test(s)) return 'youtube';
    return null;
  }

  function metaPlatform(tab, map, filename) {
    const votes = { instagram: 0, facebook: 0 };
    const col = (i) => tab.rows.map((r) => String(r[i] || ''));
    if (map.url != null) col(map.url).forEach((u) => { if (/instagram\.com/i.test(u)) votes.instagram++; else if (/facebook\.com|fb\.com|fb\.watch/i.test(u)) votes.facebook++; });
    if (map.type != null) col(map.type).forEach((t) => { if (/^ig\b|instagram|carousel|\bstory\b|\breel\b.*ig/i.test(t)) votes.instagram++; else if (/^fb\b|facebook/i.test(t)) votes.facebook++; });
    if (votes.instagram !== votes.facebook) return votes.instagram > votes.facebook ? 'instagram' : 'facebook';
    const hint = platFromWord(filename) || platFromWord(tab.title);
    return hint === 'instagram' || hint === 'facebook' ? hint : null;
  }

  function normPlat(v) {
    const p = platFromWord(v);
    return p === 'x' || p === 'instagram' || p === 'facebook' || p === 'youtube' ? p : null;
  }

  function detectTable(tab, filename) {
    const h = new Set(tab.headers.map(norm));
    const has = (...n) => n.some((x) => h.has(x));
    if (has('content') && has('videotitle', 'videopublishtime')) return { kind: 'posts', platform: 'youtube', family: 'youtube' };
    if (has('commentid') && has('commenttext') && has('commentcreatetimestamp', 'channelid')) return { kind: 'engagement', platform: 'youtube', family: 'youtube', takeout: true };
    if (has('tweetid', 'tweetpermalink', 'tweettext')) return { kind: 'posts', platform: 'x', family: 'x' };
    if (has('date', 'day') && has('tweetspublished', 'postspublished')) return { kind: 'daily', platform: 'x', family: 'x' };
    if (has('postid', 'postlink', 'posttext', 'id') && has('posttext', 'tweettext') && has('engagements', 'retweets', 'reposts') && !has('reach', 'publishtime')) return { kind: 'posts', platform: 'x', family: 'x' };
    if (has('postid', 'permalink', 'publishtime', 'mediaid') && has('reach', 'views', 'likes', 'reactions', 'impressions', 'comments')) return { kind: 'posts', platform: null, family: 'meta', meta: true };
    const metric = has('views', 'reach', 'impressions', 'engagements', 'retweets', 'likes', 'followers', 'follows', 'subscribers', 'primary');
    if (has('text', 'message', 'comment', 'commenttext', 'body') && has('author', 'from', 'fromname', 'sender', 'sendername', 'name', 'username', 'handle', 'user', 'commenter') && has('date', 'time', 'timestamp', 'datetime', 'createdat') && !has('reach', 'impressions', 'views', 'engagements', 'retweets')) return { kind: 'engagement', platform: null, family: '' };
    if (has('date', 'day') && metric) {
      let platform = null;
      if (has('watchtimehours', 'watchtime', 'subscribers', 'estimatedrevenue', 'averageviewduration')) platform = 'youtube';
      else if (has('engagements', 'retweets', 'urlclicks', 'userprofileclicks')) platform = 'x';
      return { kind: 'daily', platform, family: platform || '' };
    }
    return { kind: null, platform: null, family: '' };
  }

  function metricFromText(t) {
    t = String(t || '').toLowerCase();
    if (/follows|new follower|net follow|new subscriber|net subscriber|subscribers/.test(t)) return 'followersNet';
    if (/follower|audience|fans|likes?\s*\(page\)/.test(t)) return 'followers';
    if (/reach/.test(t)) return 'reach';
    if (/impression/.test(t)) return 'impressions';
    if (/view|plays/.test(t)) return 'views';
    if (/interaction|engagement/.test(t)) return 'engagements';
    if (/\blikes?\b|reaction/.test(t)) return 'likes';
    if (/comment/.test(t)) return 'comments';
    if (/share|repost|retweet/.test(t)) return 'shares';
    return null;
  }

  const baseAnalysis = (filename) => ({ filename, platform: null, platformLabel: '', kind: null, kindLabel: '', detected: { platform: false, kind: false }, needsPlatform: false, rowCount: 0, records: [], skipped: [], warnings: [], mapping: [], preview: [], dateNote: '', range: null, owner: null, thread: null });

  function finish(a) {
    a.kindLabel = KIND_LABEL[a.kind] || '';
    a.platformLabel = platLabel(a.platform);
    a.preview = a.records.slice(0, 6);
    const dates = a.records.map((r) => r.date).filter(Boolean).sort();
    a.range = dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null;
    return a;
  }

  /* ---------- table analysis ---------- */
  function analyseTable(tab, filename, opts) {
    const a = baseAnalysis(filename);
    a.rowCount = tab.rows.length;
    const det = detectTable(tab, filename);
    a.kind = opts.kind || det.kind; a.detected.kind = !opts.kind && !!det.kind;
    if (!a.kind) { a.warnings.push('Could not recognise this file from its columns (' + tab.headers.slice(0, 8).join(', ') + (tab.headers.length > 8 ? ', …' : '') + '). Use “Treat as” to choose, or check it is an export from X, Meta Business Suite or YouTube Studio.'); return finish(a); }
    let platform = opts.platform || det.platform;
    if (!platform && det.meta) platform = metaPlatform(tab, mapFields(POST_BASE, POST_LABEL, tab.headers).map, filename);
    if (!platform && a.kind !== 'engagement') platform = normPlat(filename) || normPlat(tab.title);
    a.platform = platform || null; a.detected.platform = !opts.platform && !!platform;
    const family = POST_FAMILY[platform] || (det.family === 'youtube' || det.family === 'x' ? POST_FAMILY[det.family] : null);

    /* column order for slashed dates */
    const dateVals = (idx) => tab.rows.map((r) => r[idx]).filter(Boolean);
    const noteDates = (idx) => {
      if (idx == null) return 'ymd';
      const d = SQ.detectDateOrder(dateVals(idx));
      const slashed = dateVals(idx).some((v) => /^\s*\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}/.test(v));
      if (slashed) a.dateNote = d.order === 'mdy' ? 'dates read as mm/dd/yyyy (clearly US order in this file)' : (d.ambiguous ? 'dates read as dd/mm/yyyy (Australian)' : 'dates read as dd/mm/yyyy');
      return d.order;
    };

    if (a.kind === 'posts') {
      const { map, report } = mapFields(POST_BASE, POST_LABEL, tab.headers, family);
      a.mapping = report;
      if (map.id == null && map.text == null && map.date == null) { a.warnings.push('No post ID, text or date column found.'); return finish(a); }
      const order = noteDates(map.date);
      const get = (r, f) => (map[f] == null ? '' : String(r[map[f]] == null ? '' : r[map[f]]).trim());
      tab.rows.forEach((r, i) => {
        const line = i + (tab.headerLine || 1) + 1;
        let id = get(r, 'id');
        if (/^total$/i.test(id) || /^total$/i.test(get(r, 'text'))) { a.skipped.push({ line, why: 'Totals row' }); return; }
        if (/^\d(\.\d+)?e\+?\d+$/i.test(id)) { a.warnings.push('Row ' + line + ': ID “' + id + '” was damaged by a spreadsheet (scientific notation) — matched on date and text instead.'); id = ''; }
        const dt = parseDT(get(r, 'date'), order);
        const text = unescapeHtml(get(r, 'text'));
        if (!id && !dt.date && !text) { a.skipped.push({ line, why: 'No ID, date or text' }); return; }
        if (get(r, 'date') && !dt.date) a.warnings.push('Row ' + line + ': date “' + get(r, 'date') + '” not understood.');
        let p = platform;
        if (map.platformCol != null) p = normPlat(get(r, 'platformCol')) || p;
        if (!p) { a.skipped.push({ line, why: 'Platform unknown' }); return; }
        const rec = { platform: p, id, date: dt.date, time: dt.time, text: clip(text, 400), url: get(r, 'url'), type: get(r, 'type') };
        ['views', 'reach', 'impressions', 'likes', 'comments', 'shares', 'saves', 'clicks', 'engagements', 'follows', 'watchHours'].forEach((f) => { rec[f] = map[f] == null ? null : num(r[map[f]]); });
        rec.key = postKey(rec);
        a.records.push(rec);
      });
      if (!platform && map.platformCol == null) { a.needsPlatform = true; a.warnings.unshift('Could not tell whether this is an Instagram or a Facebook export — choose the platform under “Treat as”.'); }
      if (platform && platform !== 'x' && !a.records.some((r) => r.reach != null || r.views != null || r.impressions != null)) a.warnings.push('No reach / views columns found — only likes and comments will be shown.');
      return finish(a);
    }

    if (a.kind === 'daily') {
      const { map, report } = mapFields(DAILY_DEFS, DAILY_LABEL, tab.headers, family);
      a.mapping = report;
      if (map.date == null) { a.warnings.push('No Date column found.'); return finish(a); }
      let metricName = null;
      if (map.primary != null) {
        metricName = opts.metric || metricFromText(tab.title) || metricFromText(filename);
        a.metric = metricName; a.needsMetric = !metricName;
        if (!metricName) a.warnings.unshift('This file has a single “Primary” metric column and the Hub could not tell which metric it is — choose it under “Metric”.');
      }
      if (!platform) { a.needsPlatform = true; a.warnings.unshift('Could not tell which platform this is — choose it under “Treat as”.'); }
      const order = noteDates(map.date);
      tab.rows.forEach((r, i) => {
        const line = i + (tab.headerLine || 1) + 1;
        const date = parseDT(r[map.date], order).date;
        if (!date) { a.skipped.push({ line, why: /^total/i.test(String(r[map.date])) ? 'Totals row' : 'No usable date' }); return; }
        const rec = { platform, date };
        Object.keys(DAILY_DEFS).forEach((f) => { if (f === 'date' || f === 'primary') return; if (map[f] != null) { const v = num(r[map[f]]); if (v != null) rec[f] = v; } });
        if (map.primary != null && metricName) { const v = num(r[map.primary]); if (v != null) rec[metricName] = v; }
        if (Object.keys(rec).length <= 2) { a.skipped.push({ line, why: 'No numbers' }); return; }
        rec.key = platform + ':' + date;
        a.records.push(rec);
      });
      if (!platform) a.records = [];
      return finish(a);
    }

    /* engagement (comments / DMs) from CSV */
    const { map, report } = mapFields(ENG_DEFS, ENG_LABEL, tab.headers);
    a.mapping = report;
    if (map.text == null) { a.warnings.push('No message / comment text column found.'); return finish(a); }
    const order = noteDates(map.date);
    const get = (r, f) => (map[f] == null ? '' : String(r[map[f]] == null ? '' : r[map[f]]).trim());
    const mixed = map.platformCol != null;
    if (mixed && !platform) a.platform = 'mixed';
    if (!mixed && !platform) { a.needsPlatform = true; a.warnings.unshift('No Platform column — choose the platform under “Treat as”.'); }
    tab.rows.forEach((r, i) => {
      const line = i + (tab.headerLine || 1) + 1;
      let text = get(r, 'text');
      if (det.takeout) text = takeoutText(text);
      if (!text) { a.skipped.push({ line, why: 'No message text' }); return; }
      const p = (mixed && normPlat(get(r, 'platformCol'))) || platform;
      if (!p) { a.skipped.push({ line, why: 'Platform unknown' }); return; }
      const dt = parseDT(get(r, 'date'), order);
      const kindTxt = get(r, 'kindCol').toLowerCase();
      const kind = /dm|direct|message|inbox|dm/.test(kindTxt) ? 'dm' : 'comment';
      const dirTxt = get(r, 'dir').toLowerCase();
      const dir = det.takeout || /^(out|sent|outgoing|me|from me)/.test(dirTxt) ? 'out' : 'in';
      const email = get(r, 'email') || (text.match(/[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/) || [''])[0];
      const phone = get(r, 'phone') || ((text.match(/(?:\+?61|0)[\s-]?\(?[2-478]\)?(?:[\s-]?\d){8}/) || [''])[0]).trim();
      a.records.push(engRecord({ platform: p, kind, dir, author: get(r, 'author') || '', text, date: dt.date, time: dt.time, url: '', postRef: get(r, 'postRef'), id: get(r, 'id'), email: email.toLowerCase(), phone }));
    });
    return finish(a);
  }

  function takeoutText(s) {
    try { const j = JSON.parse(s); if (j && Array.isArray(j.takeoutSegments)) return j.takeoutSegments.map((x) => x.text || '').join(''); } catch (e) { /* plain */ }
    return s;
  }

  /* ---------- record keys ---------- */
  function postKey(p) {
    if (p.id) return p.platform + ':' + String(p.id).toLowerCase();
    return p.platform + ':h:' + hash(p.date + '|' + p.time + '|' + p.text.slice(0, 60).toLowerCase());
  }
  function engRecord(o) {
    const r = { platform: o.platform, kind: o.kind, dir: o.dir, author: clip(o.author, 80), text: clip(o.text, 600), date: o.date || '', time: o.time || '', url: o.url || '', postRef: clip(o.postRef || '', 200), email: o.email || '', phone: o.phone || '', id: o.id ? String(o.id) : '' };
    r.key = r.platform + ':' + r.kind + ':' + (r.id ? 'i:' + r.id : 'h:' + hash(r.author.toLowerCase() + '|' + r.date + '|' + r.time + '|' + r.text.slice(0, 80).toLowerCase()));
    return r;
  }

  /* ---------- JSON analysis (data downloads) ---------- */
  const isOwner = (name, owner) => !!owner && handleKey(name) === handleKey(owner);

  function analyseJson(src, filename, opts) {
    const a = baseAnalysis(filename);
    const data = src.data, arch = src.archive || '';
    const owners = opts.owners || {};
    if (arch === 'tweets' || arch === 'tweet' || /^tweets?-?part/.test(arch)) {
      a.kind = 'posts'; a.platform = 'x'; a.detected = { platform: true, kind: true };
      const list = Array.isArray(data) ? data : [];
      a.rowCount = list.length;
      list.forEach((e, i) => {
        const t = e.tweet || e;
        const id = String(t.id_str || t.id || '');
        const dt = parseDT(t.created_at);
        const text = unescapeHtml(t.full_text || t.text || '');
        if (!id && !text) { a.skipped.push({ line: i + 1, why: 'No ID or text' }); return; }
        const rt = /^RT @/.test(text);
        const rec = { platform: 'x', id, date: dt.date, time: dt.time, text: clip(text, 400), url: id ? 'https://x.com/i/status/' + id : '', type: rt ? 'Repost' : (t.in_reply_to_status_id_str ? 'Reply' : 'Post'), views: null, reach: null, impressions: null, likes: num(t.favorite_count), comments: null, shares: num(t.retweet_count), saves: null, clicks: null, engagements: null, follows: null, watchHours: null };
        rec.key = postKey(rec); a.records.push(rec);
      });
      a.warnings.push('X archives hold likes and reposts only — impressions need the Analytics CSV (merged by Tweet ID if you import both).');
      return finish(a);
    }
    if (arch === 'direct_messages' || arch === 'direct_messages_group' || /^direct_messages/.test(arch)) {
      a.kind = 'engagement'; a.platform = 'x'; a.detected = { platform: true, kind: true };
      const convs = (Array.isArray(data) ? data : []).map((c) => c.dmConversation || c);
      a.rowCount = convs.reduce((s, c) => s + (c.messages || []).length, 0);
      let owner = owners.x ? String(owners.x).replace(/^@/, '') : '';
      const ids = convs.map((c) => new Set((c.messages || []).map((m) => (m.messageCreate || {}).senderId).filter(Boolean)));
      if (!owner || !convs.some((c) => (c.messages || []).some((m) => String((m.messageCreate || {}).senderId) === owner))) {
        owner = '';
        if (convs.length > 1) { const all = [...ids[0] || []].filter((x) => ids.every((s) => s.has(x))); if (all.length === 1) owner = all[0]; }
      }
      a.owner = owner || null;
      convs.forEach((c) => (c.messages || []).forEach((m, i) => {
        const mc = m.messageCreate; if (!mc) return;
        const text = unescapeHtml(mc.text || '');
        if (!text) { a.skipped.push({ line: i + 1, why: 'No text (media only)' }); return; }
        const dt = parseDT(mc.createdAt);
        const out = !!owner && String(mc.senderId) === owner;
        const other = out ? mc.recipientId : mc.senderId;
        a.records.push(engRecord({ platform: 'x', kind: 'dm', dir: out ? 'out' : 'in', author: out ? 'You' : 'X user ' + other, text, date: dt.date, time: dt.time, id: mc.id ? (c.conversationId || '') + '/' + mc.id : '' }));
      }));
      if (!owner) a.warnings.push('Could not tell which side is you (X archives only give numeric IDs). All messages are shown as received — import account.js too, or add several conversations, to separate your own.');
      return finish(a);
    }
    if (arch === 'account') {
      a.kind = 'owner'; a.platform = 'x'; a.detected = { platform: true, kind: true };
      const acc = (Array.isArray(data) && data[0] && data[0].account) || {};
      a.owner = acc.accountId ? String(acc.accountId) : null; a.username = acc.username || '';
      a.records = a.owner ? [{ platform: 'x', accountId: a.owner, username: a.username }] : [];
      a.warnings.push('Only the account ID and @handle are used (to tell your own DMs from received ones). Email and phone in this file are ignored and not stored.');
      return finish(a);
    }
    if (arch) {
      a.warnings.push('X archive file “' + arch + '” is not used by the Hub' + (arch === 'follower' ? ' — it lists follower accounts without dates, so it cannot give followers over time (use a Date + Followers CSV for that).' : '. Use tweets.js and direct-messages.js.'));
      return finish(a);
    }
    /* Facebook: comments.json */
    if (data && typeof data === 'object' && Array.isArray(data.comments_v2)) {
      a.kind = 'engagement'; a.platform = opts.platform || 'facebook'; a.detected = { platform: !opts.platform, kind: true };
      a.rowCount = data.comments_v2.length;
      const owner = owners.facebook || '';
      data.comments_v2.forEach((e, i) => {
        const inner = ((e.data || []).find((d) => d.comment) || {}).comment || {};
        const text = fixMojibake(inner.comment || '');
        if (!text) { a.skipped.push({ line: i + 1, why: 'No comment text (media only)' }); return; }
        const ts = inner.timestamp || e.timestamp; const dt = ts ? sydney(+ts * 1000) : { date: '', time: '' };
        const author = fixMojibake(inner.author || '');
        const dir = owner && author && !isOwner(author, owner) ? 'in' : 'out';
        a.records.push(engRecord({ platform: a.platform, kind: 'comment', dir, author, text, date: dt.date, time: dt.time, postRef: fixMojibake(e.title || '') }));
      });
      a.warnings.push('Facebook’s data download only lists comments made by your own account, so they are kept as “sent” and do not appear in the Leads feed. For received comments use the Comments & messages CSV template.');
      return finish(a);
    }
    /* Instagram post_comments / reels_comments: [{string_map_data:{Comment,Media Owner,Time}}] possibly wrapped */
    const arrays = [];
    const walk = (o, d) => { if (d > 3 || !o) return; if (Array.isArray(o)) { arrays.push(o); return; } if (typeof o === 'object') Object.keys(o).forEach((k) => walk(o[k], d + 1)); };
    walk(data, 0);
    const smd = arrays.find((arr) => arr.length && arr.every((x) => x && x.string_map_data));
    if (smd) {
      a.kind = 'engagement'; a.platform = opts.platform || 'instagram'; a.detected = { platform: !opts.platform, kind: true };
      a.rowCount = smd.length;
      smd.forEach((e, i) => {
        const m = e.string_map_data || {};
        const g = (k) => { const key = Object.keys(m).find((x) => norm(x) === norm(k)); return key ? m[key] : {}; };
        const text = fixMojibake(g('Comment').value || '');
        if (!text) { a.skipped.push({ line: i + 1, why: 'No comment text' }); return; }
        const ts = g('Time').timestamp || g('Timestamp').timestamp; const dt = ts ? sydney(+ts * 1000) : { date: '', time: '' };
        a.records.push(engRecord({ platform: a.platform, kind: 'comment', dir: 'out', author: owners.instagram || 'You', text, date: dt.date, time: dt.time, postRef: fixMojibake(g('Media Owner').value || '') }));
      });
      a.warnings.push('Instagram’s data download lists comments made by your own account only, so they are kept as “sent” and do not appear in the Leads feed.');
      return finish(a);
    }
    /* Instagram / Messenger thread: {participants, messages:[{sender_name, timestamp_ms, content}]} */
    if (data && typeof data === 'object' && Array.isArray(data.messages) && (data.participants || data.messages.some((m) => m.sender_name))) {
      a.kind = 'engagement';
      let platform = opts.platform || platFromWord(data.thread_path) || platFromWord(filename);
      platform = platform === 'instagram' || platform === 'facebook' ? platform : null;
      if (!platform && /instagram/i.test(data.thread_path || '')) platform = 'instagram';
      a.platform = platform; a.detected = { platform: !opts.platform && !!platform, kind: true };
      if (!platform) { a.needsPlatform = true; a.warnings.push('Could not tell whether this is an Instagram or a Facebook (Messenger) conversation — choose the platform under “Treat as”.'); }
      a.rowCount = data.messages.length;
      const parts = (data.participants || []).map((p) => fixMojibake(p.name || ''));
      a.thread = { platform, participants: parts, title: fixMojibake(data.title || '') };
      const owner = (platform && owners[platform]) || '';
      a.owner = owner || null;
      if (platform) data.messages.forEach((m, i) => {
        const text = fixMojibake(m.content || '');
        if (!text || /^(.* )?(sent an attachment|liked a message|reacted .* to your message)\.?$/i.test(text)) { a.skipped.push({ line: i + 1, why: 'No text (attachment or reaction)' }); return; }
        const dt = m.timestamp_ms ? sydney(+m.timestamp_ms) : { date: '', time: '' };
        const sender = fixMojibake(m.sender_name || '');
        const out = isOwner(sender, owner);
        a.records.push(engRecord({ platform, kind: 'dm', dir: out ? 'out' : 'in', author: sender, text, date: dt.date, time: dt.time, id: m.timestamp_ms ? 'dm:' + hash(a.thread.title + '|' + parts.join(',')) + ':' + m.timestamp_ms : '' }));
      });
      if (platform && !owner) a.warnings.push('Your own name on this platform is not set, so every message is treated as received. Enter it under “Your name on each platform” to separate your own messages.');
      return finish(a);
    }
    a.warnings.push('This JSON file is not a format the Hub knows. Supported: X archive tweets.js / direct-messages.js / account.js, Instagram post_comments / messages, Facebook comments.json / messages, or a plain JSON list of rows with the same column names as the CSV exports.');
    return finish(a);
  }

  function analyse(src, filename, opts) {
    opts = opts || {};
    if (!src || src.type === 'error') { const a = baseAnalysis(filename); a.warnings.push((src && src.error) || 'Could not read this file.'); return finish(a); }
    const a = src.type === 'json' ? analyseJson(src, filename, opts) : analyseTable(src, filename, opts);
    if (opts.kind && src.type === 'json' && a.kind !== opts.kind) a.warnings.push('“Treat as” only applies to CSV files.');
    return a;
  }

  /* Analyse a batch; for threads with unknown owner, infer "you" as the participant common to 2+ threads. */
  function analyseAll(items, owners) {
    owners = Object.assign({}, owners || {});
    const run = () => items.map((it) => analyse(it.src, it.name, { platform: it.platform, kind: it.kind, metric: it.metric, owners }));
    let res = run();
    const accts = res.filter((a) => a.kind === 'owner' && a.owner);
    if (accts.length && !owners.x) { owners.x = accts[0].owner; res = run(); }
    ['instagram', 'facebook'].forEach((p) => {
      if (owners[p]) return;
      const th = res.filter((a) => a.thread && a.thread.platform === p);
      if (th.length > 1) {
        const common = th[0].thread.participants.filter((n) => th.every((t) => t.thread.participants.includes(n)));
        if (common.length === 1) { owners[p] = common[0]; res = run(); }
      }
    });
    return { analyses: res, owners };
  }

  /* ---------- merging ---------- */
  const POST_FIELDS = ['date', 'time', 'text', 'url', 'type', 'views', 'reach', 'impressions', 'likes', 'comments', 'shares', 'saves', 'clicks', 'engagements', 'follows', 'watchHours'];
  const DAILY_FIELDS = ['date', 'followers', 'followersNet', 'views', 'reach', 'impressions', 'engagements', 'likes', 'comments', 'shares', 'posts', 'clicks', 'watchHours'];
  const ENG_FIELDS = ['author', 'text', 'date', 'time', 'url', 'postRef', 'email', 'phone', 'dir'];

  function mergeList(list, recs, fields, extraNew) {
    const idx = new Map(list.map((x, i) => [x.key, i]));
    const before = new Map(); // key -> JSON of the stored record before this import
    const fresh = new Set();
    recs.forEach((r) => {
      const i = idx.get(r.key);
      if (i == null) {
        const n = { key: r.key, platform: r.platform };
        fields.forEach((f) => { if (r[f] != null && r[f] !== '') n[f] = r[f]; });
        if (r.id) n.id = r.id; if (r.kind) n.kind = r.kind;
        if (extraNew) extraNew(n);
        list.push(n); idx.set(r.key, list.length - 1); fresh.add(r.key); return;
      }
      const cur = list[i];
      if (!before.has(r.key) && !fresh.has(r.key)) before.set(r.key, JSON.stringify(cur));
      fields.forEach((f) => { if (r[f] != null && r[f] !== '') cur[f] = r[f]; });
    });
    const res = { added: fresh.size, updated: 0, unchanged: 0 };
    before.forEach((json, key) => { if (JSON.stringify(list[idx.get(key)]) !== json) res.updated++; else res.unchanged++; });
    return res;
  }

  /* Merge analysed files into `data` ({posts, daily, engagement, owners}) in place. */
  function applyImport(data, analyses) {
    data.posts = data.posts || []; data.daily = data.daily || []; data.engagement = data.engagement || []; data.owners = data.owners || {};
    const res = { files: [], posts: null, daily: null, engagement: null, byPlatform: {} };
    const add = (k, r) => { res[k] = res[k] || { added: 0, updated: 0, unchanged: 0 }; ['added', 'updated', 'unchanged'].forEach((x) => { res[k][x] += r[x]; }); };
    const ok = analyses.filter((a) => a.kind && a.records.length && !a.needsPlatform && !(a.needsMetric));
    ok.filter((a) => a.kind === 'owner').forEach((a) => { if (a.owner) data.owners.x = a.owner; });
    ['posts', 'daily', 'engagement'].forEach((k) => {
      const recs = ok.filter((a) => a.kind === k).reduce((acc, a) => acc.concat(a.records), []);
      if (!recs.length) return;
      const r = mergeList(data[k], recs, k === 'posts' ? POST_FIELDS : k === 'daily' ? DAILY_FIELDS : ENG_FIELDS);
      add(k, r);
      recs.forEach((x) => { res.byPlatform[x.platform] = res.byPlatform[x.platform] || { posts: 0, daily: 0, engagement: 0 }; res.byPlatform[x.platform][k]++; });
    });
    analyses.forEach((a) => res.files.push({ filename: a.filename, kind: a.kind, platform: a.platform, rows: a.rowCount, imported: ok.includes(a) ? a.records.length : 0, skipped: a.skipped.length }));
    return res;
  }

  /* ---------- summaries for the dashboard ---------- */
  const exposure = (p) => (p.views > 0 ? p.views : p.impressions > 0 ? p.impressions : p.reach > 0 ? p.reach : 0);
  /* Engagements: the export's own total when it has one, otherwise likes + comments + shares + saves. */
  const eng = (p) => (p.engagements != null ? p.engagements : (p.likes || 0) + (p.comments || 0) + (p.shares || 0) + (p.saves || 0));
  const denom = (p) => (p.reach > 0 ? p.reach : p.views > 0 ? p.views : p.impressions > 0 ? p.impressions : 0);

  function latestDate(data) {
    const all = [].concat((data.posts || []).map((p) => p.date), (data.daily || []).map((d) => d.date)).filter(Boolean).sort();
    return all.length ? all[all.length - 1] : '';
  }
  function rangeFor(data, days) {
    const to = latestDate(data);
    if (!to || !days) return { from: '', to: '' };
    return { from: addDays(to, -days + 1), to };
  }
  const inRange = (d, r) => !!d && (!r || ((!r.from || d >= r.from) && (!r.to || d <= r.to)));

  function platformStats(data, range) {
    const out = {};
    PLAT_ORDER.forEach((p) => {
      const posts = (data.posts || []).filter((x) => x.platform === p && inRange(x.date, range));
      const daily = (data.daily || []).filter((x) => x.platform === p && inRange(x.date, range)).sort((a, b) => (a.date < b.date ? -1 : 1));
      const allDaily = (data.daily || []).filter((x) => x.platform === p).sort((a, b) => (a.date < b.date ? -1 : 1));
      if (!posts.length && !daily.length) return;
      const sum = (arr, f) => arr.reduce((s, x) => s + (x[f] || 0), 0);
      const dViews = daily.some((d) => d.views > 0) ? sum(daily, 'views') : daily.some((d) => d.impressions > 0) ? sum(daily, 'impressions') : daily.some((d) => d.reach > 0) ? sum(daily, 'reach') : 0;
      const pViews = posts.reduce((s, x) => s + exposure(x), 0);
      const dEng = daily.some((d) => d.engagements > 0) ? sum(daily, 'engagements') : (sum(daily, 'likes') + sum(daily, 'comments') + sum(daily, 'shares'));
      const pEng = posts.reduce((s, x) => s + eng(x), 0);
      const absFol = allDaily.filter((d) => d.followers != null && inRange(d.date, range));
      const net = daily.filter((d) => d.followersNet != null);
      const rated = posts.filter((x) => denom(x) > 0 && eng(x) > 0);
      const rateDen = rated.reduce((s, x) => s + denom(x), 0);
      const lastFol = absFol.length ? absFol[absFol.length - 1] : null, firstFol = absFol.length ? absFol[0] : null;
      out[p] = {
        platform: p, posts: posts.length,
        exposure: dViews || pViews, exposureFrom: dViews ? 'daily' : 'posts',
        engagements: dEng || pEng, engagementsFrom: dEng ? 'daily' : 'posts',
        rate: rateDen ? rated.reduce((s, x) => s + eng(x), 0) / rateDen : null,
        likes: sum(posts, 'likes'), comments: sum(posts, 'comments'), shares: sum(posts, 'shares'),
        followers: lastFol ? lastFol.followers : null, followersDate: lastFol ? lastFol.date : '',
        followersChange: lastFol && firstFol && absFol.length > 1 ? lastFol.followers - firstFol.followers : (net.length ? sum(net, 'followersNet') : null),
        followersChangeKind: absFol.length > 1 ? 'total' : (net.length ? 'net' : ''),
      };
    });
    return out;
  }

  /* Daily series for one platform+metric. metric: exposure | engagements | followers */
  function series(data, platform, metric, range) {
    const daily = (data.daily || []).filter((x) => x.platform === platform && inRange(x.date, range)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const posts = (data.posts || []).filter((x) => x.platform === platform && inRange(x.date, range));
    let pts = [], note = '';
    if (metric === 'followers') {
      const abs = daily.filter((d) => d.followers != null);
      if (abs.length) pts = abs.map((d) => ({ date: d.date, value: d.followers }));
      else {
        const net = daily.filter((d) => d.followersNet != null); let c = 0;
        pts = net.map((d) => { c += d.followersNet; return { date: d.date, value: c }; });
        if (pts.length) note = 'cumulative net change';
      }
    } else if (metric === 'engagements') {
      const d = daily.map((x) => ({ date: x.date, value: x.engagements != null ? x.engagements : ((x.likes || 0) + (x.comments || 0) + (x.shares || 0)) })).filter((x) => x.value > 0 || daily.some((y) => y.engagements != null));
      if (d.some((x) => x.value > 0)) pts = d;
      else pts = byDate(posts, eng);
      if (!d.some((x) => x.value > 0) && pts.length) note = 'from posts';
    } else {
      const d = daily.map((x) => ({ date: x.date, value: x.views > 0 ? x.views : x.impressions > 0 ? x.impressions : x.reach > 0 ? x.reach : 0 }));
      if (d.some((x) => x.value > 0)) pts = d;
      else { pts = byDate(posts, exposure); if (pts.length) note = 'from posts'; }
    }
    return { platform, points: pts, note };
  }
  function byDate(posts, fn) {
    const m = {}; posts.forEach((p) => { if (p.date) m[p.date] = (m[p.date] || 0) + fn(p); });
    return Object.keys(m).sort().map((d) => ({ date: d, value: m[d] }));
  }

  function topPosts(data, opts) {
    opts = opts || {};
    const by = opts.by || 'engagements';
    const val = (p) => (by === 'exposure' ? exposure(p) : by === 'engagements' ? eng(p) : (p[by] || 0));
    return (data.posts || []).filter((p) => (!opts.platform || p.platform === opts.platform) && inRange(p.date, opts.range))
      .slice().sort((a, b) => val(b) - val(a) || (b.date > a.date ? 1 : -1)).slice(0, opts.n || 10);
  }

  /* ---------- engagement feed helpers ---------- */
  const INTENT_RE = /(how much|price|pricing|cost|quote|book(ing)?|order|buy|purchase|available|availability|interested|enquir|inquir|sign me up|contact me|call me|dm me|email me|catering|deliver|stockist|wholesale|appointment|reserve|hire|demo|trial|where can i|do you (do|have|offer|ship))/i;
  function intentOf(item) {
    if (item.email || item.phone) return 'Contact details';
    if (INTENT_RE.test(item.text || '')) return 'Buying signal';
    if (/\?/.test(item.text || '')) return 'Question';
    return '';
  }

  const api = {
    PLATFORMS, PLAT_ORDER, KIND_LABEL, KIND_ORDER, METRIC_LABEL, platLabel,
    readSource, analyse, analyseAll, applyImport, jsonToTable,
    platformStats, series, topPosts, rangeFor, latestDate, exposure, eng, denom, intentOf, inRange, addDays,
    num, parseDT, fixMojibake, hash, postKey, normPlat, clip,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HubSocial = api;
})(typeof window !== 'undefined' ? window : globalThis);
