/* Autoprod Hub v0.5.0 (timeline extended in v0.6.0) — CRM / pipeline / follow-ups / marketing drafts / reporting logic.
   Pure functions (no DOM), unit-tested in tests/crm.unit.js. Data lives per business in browser localStorage
   (key autoprod_hub_crm_v1, handled by app.js). Nothing is sent anywhere; no tokens are requested or stored. */
(function (root) {
  'use strict';
  const TZ = 'Australia/Sydney';

  const SOURCES = [['social', 'Social'], ['square', 'Square'], ['manual', 'Manual'], ['web', 'Web form']];
  const sourceLabel = (s) => (SOURCES.find((x) => x[0] === s) || [s, s || 'Manual'])[1];
  const DEFAULT_STAGES = [
    { id: 'st_new', name: 'New', kind: 'open', prob: 10 },
    { id: 'st_contacted', name: 'Contacted', kind: 'open', prob: 20 },
    { id: 'st_qualified', name: 'Qualified', kind: 'open', prob: 50 },
    { id: 'st_won', name: 'Won', kind: 'won', prob: 100 },
    { id: 'st_lost', name: 'Lost', kind: 'lost', prob: 0 },
  ];
  const LEGACY_STAGE = { new: 'st_new', warm: 'st_qualified', won: 'st_won', lost: 'st_lost' };
  const FIELD_TYPES = [['text', 'Text'], ['number', 'Number'], ['date', 'Date']];

  let seq = 0;
  const newId = (p) => p + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const lc = (s) => String(s == null ? '' : s).trim().toLowerCase();
  const hash = (s) => { let h = 5381; s = String(s); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const hashNum = (s) => parseInt(hash(s), 36);

  /* ---------- Sydney clock ---------- */
  let clock = () => new Date();
  const setClock = (fn) => { clock = fn || (() => new Date()); };
  function sydneyParts(d) {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const o = {}; f.formatToParts(d || clock()).forEach((p) => { o[p.type] = p.value; });
    return o;
  }
  const sydneyNow = (d) => { const p = sydneyParts(d); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
  const sydneyToday = (d) => sydneyNow(d).slice(0, 10);
  /* Add whole days to a YYYY-MM-DD string (calendar arithmetic, no timezone). */
  function addDays(ymd, n) {
    const [y, m, d] = ymd.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d + n));
    return t.toISOString().slice(0, 10);
  }
  const normAt = (at) => { at = String(at || ''); return at.length === 10 ? at + 'T00:00' : at.slice(0, 16); };
  /* v0.6.1: every date shown or typed is dd/mm/yyyy (en-AU), regardless of the browser locale.
     Storage stays ISO (YYYY-MM-DD or YYYY-MM-DDTHH:MM, Sydney wall-clock). Times are 24-hour HH:MM. */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad2 = (n) => String(n).padStart(2, '0');
  function validYmd(y, mo, d) {
    y = +y; mo = +mo; d = +d;
    if (!isFinite(y) || !isFinite(mo) || !isFinite(d) || mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return '';
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return '';
    return y + '-' + pad2(mo) + '-' + pad2(d);
  }
  function fmtDate(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }
  function fmtTime(hm) {
    const m = String(hm || '').match(/(\d{1,2}):(\d{2})/);
    return m ? pad2(+m[1]) + ':' + m[2] : '';
  }
  function fmtAt(at, withTime) {
    const p = parseDateTime(at);
    if (!p.ok || !p.iso) {
      const m = String(at || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/);
      if (!m) return at || '';
      return fmtDate(m[1] + '-' + m[2] + '-' + m[3]) + (withTime !== false && m[4] ? ' ' + fmtTime(m[4]) : '');
    }
    const hasTime = p.iso.length > 10 && p.iso.slice(11, 16) && !(withTime === false);
    return fmtDate(p.iso) + (hasTime && withTime !== false ? ' ' + fmtTime(p.iso.slice(11, 16)) : '');
  }
  /* Reformat a stored or imported date that may already be “1 Dec 2026”, ISO, or dd/mm/yyyy. Leaves non-dates alone. */
  function fmtLoose(s, withTime) {
    s = String(s == null ? '' : s).trim();
    if (!s) return '';
    const p = parseDateTime(s);
    return p.ok && p.iso ? fmtAt(p.iso, withTime) : s;
  }
  const DATE_ERR = 'Enter the date as dd/mm/yyyy (for example 03/12/2026 or 3-12-2026).';
  const DATE_BAD = 'That isn’t a real calendar day. Use dd/mm/yyyy, with the day first (for example 31/01/2026).';
  const TIME_ERR = 'Enter the time in 24-hour format as HH:MM (for example 14:30).';
  const TIME_BAD = 'That isn’t a valid time. Use 24-hour HH:MM between 00:00 and 23:59.';
  function parseDate(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return { ok: true, iso: '', error: '' };
    /* Do not split on spaces first — “3 Dec 2026” must stay intact. Only peel a trailing clock off a numeric/ISO date. */
    const head = (s.match(/^(\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2}|\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})(?:[T\s].*)?$/) || [s, s])[1];
    let m = head.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/);
    if (m) {
      const iso = validYmd(+m[1], +m[2], +m[3]);
      return iso ? { ok: true, iso, error: '' } : { ok: false, iso: '', error: DATE_BAD };
    }
    m = head.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
    if (m) {
      let d = +m[1], mo = +m[2], y = +m[3];
      if (y < 100) y += 2000;
      const iso = validYmd(y, mo, d);
      return iso ? { ok: true, iso, error: '' } : { ok: false, iso: '', error: DATE_BAD };
    }
    m = head.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([A-Za-z]{3,})\.?,?[\s\-]+(\d{2,4})$/);
    if (m) {
      const mi = MON.findIndex((x) => x.toLowerCase() === m[2].slice(0, 3).toLowerCase());
      let y = +m[3]; if (y < 100) y += 2000;
      const iso = mi >= 0 ? validYmd(y, mi + 1, +m[1]) : '';
      return iso ? { ok: true, iso, error: '' } : { ok: false, iso: '', error: DATE_BAD };
    }
    m = head.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})$/);
    if (m) {
      const mi = MON.findIndex((x) => x.toLowerCase() === m[1].slice(0, 3).toLowerCase());
      let y = +m[3]; if (y < 100) y += 2000;
      const iso = mi >= 0 ? validYmd(y, mi + 1, +m[2]) : '';
      return iso ? { ok: true, iso, error: '' } : { ok: false, iso: '', error: DATE_BAD };
    }
    return { ok: false, iso: '', error: DATE_ERR };
  }
  function parseTime(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return { ok: true, hm: '', error: '' };
    let m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m?)?$/i);
    if (!m) m = s.match(/^(\d{3,4})\s*([ap]m?)?$/i);
    if (!m) m = s.match(/^(\d{1,2})\s*([ap]m?)$/i);
    if (!m) m = s.match(/^(\d{1,2})$/);
    if (!m) return { ok: false, hm: '', error: TIME_ERR };
    let h, min = 0, ap = '';
    if (m[0].indexOf(':') >= 0) { h = +m[1]; min = +m[2]; ap = m[3] || ''; }
    else if (m[1] && m[1].length >= 3 && !/[ap]/i.test(m[1])) { const n = m[1]; h = +n.slice(0, n.length - 2); min = +n.slice(-2); ap = m[2] || ''; }
    else { h = +m[1]; min = 0; ap = m[2] || ''; }
    if (ap) {
      const pm = /^p/i.test(ap);
      if (h < 1 || h > 12) return { ok: false, hm: '', error: TIME_BAD };
      if (pm && h < 12) h += 12;
      if (!pm && h === 12) h = 0;
    }
    if (h < 0 || h > 23 || min < 0 || min > 59) return { ok: false, hm: '', error: TIME_BAD };
    return { ok: true, hm: pad2(h) + ':' + pad2(min), error: '' };
  }
  function parseDateTime(raw, timeRaw) {
    const s = String(raw == null ? '' : raw).trim();
    if (timeRaw != null && String(timeRaw).trim() !== '') {
      const d = parseDate(s);
      if (!d.ok) return { ok: false, iso: '', error: d.error };
      if (!d.iso) return { ok: false, iso: '', error: DATE_ERR };
      const t = parseTime(timeRaw);
      if (!t.ok) return { ok: false, iso: '', error: t.error };
      return { ok: true, iso: d.iso + 'T' + (t.hm || '00:00'), error: '' };
    }
    if (!s) return { ok: true, iso: '', error: '' };
    const isoM = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s](\d{1,2}:\d{2}(?::\d{2})?)(?:\.\d+)?)?/);
    if (isoM && /^\d{4}-\d{2}-\d{2}$/.test(isoM[1])) {
      const d = parseDate(isoM[1]);
      if (!d.ok) return d;
      if (!isoM[2]) return d;
      const t = parseTime(isoM[2].slice(0, 5));
      if (!t.ok) return { ok: false, iso: '', error: t.error };
      return { ok: true, iso: d.iso + 'T' + t.hm, error: '' };
    }
    const parts = s.split(/\s+/);
    const last = parts[parts.length - 1];
    const looksLikeClock = /^\d{1,2}:\d{2}/.test(last) || /[ap]m\.?$/i.test(last);
    const compact = /^\d{3,4}$/.test(last);
    if (parts.length >= 2 && (looksLikeClock || compact)) {
      const d = parseDate(parts.slice(0, -1).join(' '));
      /* A trailing 4-digit year (as in “3 Dec 2026”) must not be read as a compact time.
         Only split when the remainder is already a complete date, or the last token is clearly a clock. */
      if (d.ok && d.iso) {
        const t = parseTime(last);
        if (!t.ok) return { ok: false, iso: '', error: t.error };
        return { ok: true, iso: d.iso + 'T' + t.hm, error: '' };
      }
      if (looksLikeClock) {
        if (!d.ok) return d;
        return { ok: false, iso: '', error: DATE_ERR };
      }
    }
    return parseDate(s);
  }

  /* ---------- store ---------- */
  function emptyCrm() {
    return { v: 1, stages: clone(DEFAULT_STAGES), leads: [], timeline: [], fieldDefs: [], tasks: [], segments: [], campaigns: [], sequences: [], dismissed: [], mergeLog: [], owners: [], migrated: { legacy: false, socialLeadIds: [] } };
  }
  function normaliseCrm(c) {
    const e = emptyCrm();
    c = Object.assign(e, c || {});
    ['stages', 'leads', 'timeline', 'fieldDefs', 'tasks', 'segments', 'campaigns', 'sequences', 'dismissed', 'mergeLog', 'owners'].forEach((k) => { if (!Array.isArray(c[k])) c[k] = e[k]; });
    if (!c.stages.length) c.stages = clone(DEFAULT_STAGES);
    c.migrated = Object.assign({ legacy: false, socialLeadIds: [] }, c.migrated || {});
    return c;
  }

  /* ---------- stages ---------- */
  const stageById = (crm, id) => crm.stages.find((s) => s.id === id);
  const stageName = (crm, id) => (stageById(crm, id) || { name: '(removed stage)' }).name;
  const isOpen = (crm, leadOrStageId) => { const s = stageById(crm, typeof leadOrStageId === 'string' ? leadOrStageId : leadOrStageId.stage); return !s || s.kind === 'open'; };
  const cleanName = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  function addStage(crm, name, kind) {
    name = cleanName(name);
    if (!name) return { error: 'Give the stage a name.' };
    if (crm.stages.some((s) => lc(s.name) === lc(name))) return { error: 'A stage called “' + name + '” already exists.' };
    const st = { id: newId('st_'), name, kind: kind || 'open', prob: kind === 'won' ? 100 : kind === 'lost' ? 0 : 30 };
    // new open stages go before the first won/lost stage so the board still reads left to right
    let at = crm.stages.length;
    if (st.kind === 'open') { const i = crm.stages.findIndex((s) => s.kind !== 'open'); if (i >= 0) at = i; }
    crm.stages.splice(at, 0, st);
    return { stage: st };
  }
  function renameStage(crm, id, name) {
    const s = stageById(crm, id); name = cleanName(name);
    if (!s) return { error: 'Stage not found.' };
    if (!name) return { error: 'Stage names cannot be blank.' };
    if (crm.stages.some((x) => x.id !== id && lc(x.name) === lc(name))) return { error: 'A stage called “' + name + '” already exists.' };
    s.name = name; return { stage: s };
  }
  function setStageKind(crm, id, kind) {
    const s = stageById(crm, id); if (!s) return { error: 'Stage not found.' };
    if (s.kind === 'open' && kind !== 'open' && crm.stages.filter((x) => x.kind === 'open').length <= 1) return { error: 'Keep at least one open stage.' };
    s.kind = kind; if (kind === 'won') s.prob = 100; if (kind === 'lost') s.prob = 0; if (kind === 'open' && (s.prob === 0 || s.prob === 100)) s.prob = 30;
    return { stage: s };
  }
  function setStageProb(crm, id, prob) {
    const s = stageById(crm, id); if (!s) return;
    const n = Math.max(0, Math.min(100, Math.round(Number(prob) || 0)));
    s.prob = s.kind === 'won' ? 100 : s.kind === 'lost' ? 0 : n;
  }
  function moveStageOrder(crm, id, dir) {
    const i = crm.stages.findIndex((s) => s.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= crm.stages.length) return false;
    const t = crm.stages[i]; crm.stages[i] = crm.stages[j]; crm.stages[j] = t; return true;
  }
  /* Delete a stage. Leads in it are moved to `targetId` (required when the stage has leads). */
  function deleteStage(crm, id, targetId) {
    const s = stageById(crm, id); if (!s) return { error: 'Stage not found.' };
    if (crm.stages.length <= 1) return { error: 'Keep at least one stage.' };
    if (s.kind === 'open' && crm.stages.filter((x) => x.kind === 'open').length <= 1) return { error: 'Keep at least one open stage.' };
    const inIt = crm.leads.filter((l) => l.stage === id);
    if (inIt.length) {
      const t = stageById(crm, targetId);
      if (!t || t.id === id) return { error: 'Choose which stage the ' + inIt.length + ' lead' + (inIt.length === 1 ? '' : 's') + ' should move to.' };
      inIt.forEach((l) => moveLead(crm, l.id, t.id, 'Stage “' + s.name + '” was removed'));
    }
    crm.leads.forEach((l) => { l.history = (l.history || []).filter((h) => h.stage !== id); });
    crm.stages = crm.stages.filter((x) => x.id !== id);
    crm.segments.forEach((sg) => { sg.stages = (sg.stages || []).filter((x) => x !== id); });
    return { moved: inIt.length };
  }

  /* ---------- leads ---------- */
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? Math.round(n * 100) / 100 : 0; };
  function logTimeline(crm, contactId, type, text, extra) {
    if (!contactId) return null;
    const e = Object.assign({ id: newId('tl_'), contactId, type, at: sydneyNow(), text: String(text || '') }, extra || {});
    crm.timeline.push(e); return e;
  }
  function addLead(crm, f) {
    const stage = stageById(crm, f.stage) ? f.stage : crm.stages[0].id;
    const l = {
      id: f.id || newId('ld_'), contactId: f.contactId || '', name: String(f.name || '').trim() || 'Unnamed lead', email: f.email || '', phone: f.phone || '',
      source: SOURCES.some((s) => s[0] === f.source) ? f.source : 'manual', sourceDetail: f.sourceDetail || '', value: num(f.value), owner: String(f.owner || '').trim(),
      stage, signal: f.signal || '', notes: f.notes || '', platform: f.platform || '', engKey: f.engKey || '', example: !!f.example,
      at: f.at || sydneyNow(), history: [{ stage, at: f.at || sydneyNow() }],
    };
    crm.leads.push(l);
    if (l.owner && !crm.owners.includes(l.owner)) crm.owners.push(l.owner);
    if (!f.silent) logTimeline(crm, l.contactId, 'system', 'Lead created in ' + stageName(crm, stage) + (l.value ? ' · ' + audFmt(l.value) : ''), { leadId: l.id });
    return l;
  }
  function moveLead(crm, leadId, stageId, why) {
    const l = crm.leads.find((x) => x.id === leadId), s = stageById(crm, stageId);
    if (!l || !s || l.stage === stageId) return false;
    const from = stageName(crm, l.stage);
    l.stage = stageId; (l.history = l.history || []).push({ stage: stageId, at: sydneyNow() });
    logTimeline(crm, l.contactId, 'system', 'Lead moved ' + from + ' → ' + s.name + (why ? ' (' + why + ')' : ''), { leadId: l.id });
    return true;
  }
  function audFmt(n) { return (n < 0 ? '−' : '') + 'A$' + Math.abs(n).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  /* ---------- migration from v0.4.0 ---------- */
  const legacySource = (s) => {
    s = lc(s);
    if (/website|web form|landing|\bform\b|\bweb\b/.test(s)) return 'web';
    if (/instagram|facebook|\bx\b|twitter|youtube|reddit|tiktok|social|\bdm\b|comment|reply|bio/.test(s)) return 'social';
    if (/square|pos\b/.test(s)) return 'square';
    return 'manual';
  };
  const sampleValue = (name) => 300 + (hashNum('v|' + name) % 36) * 50;
  const exampleEmail = (name) => lc(name).replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '') + '@example.com';
  const exampleOwners = ['Alex (ops)', 'Sam', 'Gerard'];
  const slug = (s) => lc(s).replace(/[^a-z0-9]+/g, '.');

  /* ctx: { legacyLeads: {new:[],warm:[],won:[],lost:[]}, socLeads: [], customers: [], example: boolean, bizName } */
  function migrate(crm, ctx) {
    let changed = false;
    if (!crm.migrated.legacy) {
      crm.migrated.legacy = true; changed = true;
      const ll = ctx.legacyLeads || {};
      Object.keys(LEGACY_STAGE).forEach((k) => (ll[k] || []).forEach((x) => {
        const c = (ctx.customers || []).find((y) => lc(y.name) === lc(x.name));
        addLead(crm, {
          id: 'ld_ex_' + hash(ctx.bizName + '|' + x.name), name: x.name, stage: LEGACY_STAGE[k], source: legacySource(x.source), sourceDetail: x.source, signal: x.signal,
          value: sampleValue(x.name), owner: exampleOwners[hashNum(x.name) % exampleOwners.length], contactId: c ? c.id : '',
          email: c ? c.email : exampleEmail(x.name), phone: c ? c.phone : '', example: true, silent: true, at: '2026-11-20T09:00',
        });
      }));
    }
    (ctx.socLeads || []).forEach((sl) => {
      if (crm.migrated.socialLeadIds.includes(sl.id)) return;
      crm.migrated.socialLeadIds.push(sl.id); changed = true;
      const ct = (ctx.customers || []).find((c) => c.socialRef === sl.engKey || (c.socialRefs || []).includes(sl.engKey)); // contact added via "Add to CRM" in v0.4.0
      addLead(crm, {
        contactId: ct ? ct.id : '', id: 'ld_' + sl.id, name: sl.name, stage: LEGACY_STAGE[sl.stage] || 'st_new', source: 'social', sourceDetail: sl.source, signal: sl.signal, email: sl.email, phone: sl.phone,
        platform: sl.platform, engKey: sl.engKey, at: (sl.at || '').slice(0, 16), silent: true,
      });
    });
    return changed;
  }
  /* Example follow-ups / drafts for the sample businesses only (labelled EXAMPLE). */
  function seedExamples(crm, ctx) {
    if (crm.migrated.examples) return false;
    crm.migrated.examples = true;
    const today = sydneyToday();
    const L = crm.leads.filter((l) => l.example);
    const pick = (i) => L[i % Math.max(L.length, 1)];
    if (L.length) {
      [[0, -2, '10:00', 'Call to follow up the enquiry'], [1, 0, '23:59', 'Send pricing details'], [2, 3, '09:30', 'Check in after demo']].forEach(([i, d, t, title], n) => {
        const l = pick(i); if (!l) return;
        crm.tasks.push({ id: 'tk_ex_' + n + '_' + hash(ctx.bizName), title: '[EXAMPLE] ' + title + ' — ' + l.name, due: addDays(today, d) + 'T' + t, done: false, leadId: l.id, contactId: l.contactId || '', notes: 'EXAMPLE follow-up', example: true, createdAt: sydneyNow() });
      });
      crm.segments.push({ id: 'sg_ex_' + hash(ctx.bizName), name: '[EXAMPLE] Open leads — New or Contacted', tags: [], tagMode: 'any', stages: ['st_new', 'st_contacted'], example: true });
      crm.sequences.push({
        id: 'sq_ex_' + hash(ctx.bizName), name: '[EXAMPLE] Welcome follow-up', channel: 'email', segmentId: 'sg_ex_' + hash(ctx.bizName), status: 'Draft', example: true,
        steps: [
          { id: 's1', channel: 'email', delayN: 0, delayUnit: 'hours', subject: 'Thanks for getting in touch, {{first_name}}', body: 'Hi {{first_name}},\n\nThanks for your enquiry with ' + ctx.bizName + '. [EXAMPLE draft — nothing is sent.]' },
          { id: 's2', channel: 'sms', delayN: 2, delayUnit: 'days', subject: '', body: 'Hi {{first_name}}, just checking you got our email. — ' + ctx.bizName + ' [EXAMPLE]' },
          { id: 's3', channel: 'email', delayN: 5, delayUnit: 'days', subject: 'Still keen, {{first_name}}?', body: 'Hi {{first_name}}, a last note from us. [EXAMPLE draft]' },
        ],
      });
      crm.campaigns.push({ id: 'cp_ex_' + hash(ctx.bizName), name: '[EXAMPLE] Summer update', channel: 'email', segmentId: '', subject: 'News from ' + ctx.bizName, body: 'Hi {{first_name}},\n\nHere is our summer update. [EXAMPLE draft — nothing is sent.]', status: 'Draft', example: true });
    }
    return true;
  }

  /* ---------- people, tags ---------- */
  const phoneKey = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 8 ? d.slice(-9) : ''; };
  const normName = (n) => lc(n).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const nameKey = (n) => normName(n).split(' ').filter(Boolean).sort().join(' ');
  const allTags = (customers) => Array.from(new Set(customers.reduce((a, c) => a.concat(c.tags || []), []))).sort((a, b) => a.localeCompare(b));
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'there';

  /* ---------- duplicates ---------- */
  const pairKey = (a, b) => [a, b].sort().join('|');
  function findDuplicates(customers, dismissed) {
    const dis = new Set(dismissed || []);
    const pairs = new Map();
    const add = (a, b, reason) => {
      if (a.id === b.id) return;
      const k = pairKey(a.id, b.id); if (dis.has(k)) return;
      const p = pairs.get(k) || { key: k, a, b, reasons: [] };
      if (!p.reasons.includes(reason)) p.reasons.push(reason);
      pairs.set(k, p);
    };
    const groups = (keyFn, reason) => {
      const m = new Map();
      customers.forEach((c) => { const k = keyFn(c); if (k) (m.get(k) || m.set(k, []).get(k)).push(c); });
      m.forEach((list) => { for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) add(list[i], list[j], reason); });
    };
    groups((c) => lc(c.email), 'same email');
    groups((c) => phoneKey(c.phone), 'same phone');
    groups((c) => { const k = nameKey(c.name); return k.length >= 3 && !/^unknown/.test(k) ? k : ''; }, 'same name');
    const score = (p) => p.reasons.length * 10 + (p.reasons.includes('same email') ? 5 : 0) + (p.reasons.includes('same phone') ? 3 : 0);
    return Array.from(pairs.values()).sort((x, y) => score(y) - score(x) || x.a.name.localeCompare(y.a.name));
  }

  /* ---------- timeline ---------- */
  function socialFor(contact, engagement) {
    const refs = new Set([contact.socialRef].concat(contact.socialRefs || []).filter(Boolean));
    const email = lc(contact.email), nm = normName(contact.name), social = (contact.tags || []).includes('Social') || refs.size;
    return (engagement || []).filter((e) => e.dir === 'in' && (refs.has(e.key) || (email && lc(e.email) === email) || (social && nm && normName(e.author) === nm)));
  }
  const ordersFor = (contact, sales) => (sales || []).filter((s) => s.contactId === contact.id);
  function timelineFor(contact, ctx) {
    const out = [];
    ctx.crm.timeline.filter((t) => t.contactId === contact.id).forEach((t) => out.push({ id: t.id, type: t.type, at: normAt(t.at), text: t.text, manual: t.type !== 'system', leadId: t.leadId }));
    socialFor(contact, ctx.engagement).forEach((e) => out.push({ id: 'soc_' + e.key, type: 'social', at: normAt(e.date + (e.time ? 'T' + e.time : '')), text: e.text, platform: e.platform, kind: e.kind, postRef: e.postRef }));
    ordersFor(contact, ctx.sales).forEach((s) => out.push({ id: 'ord_' + s.id, type: 'order', at: normAt(s.when || s.date), text: (s.items && s.items.length ? s.items.slice(0, 3).map((i) => i.qty + '× ' + i.name).join(', ') : 'Square sale') + (s.items && s.items.length > 3 ? ' +' + (s.items.length - 3) + ' more' : ''), amount: s.total != null ? s.total : s.net, txnId: s.txnId }));
    // v0.6.0: board items linked to this contact (or one of its leads) and bookings for the contact
    (ctx.workItems || []).forEach((x) => out.push({ id: 'wk_' + x.item.id, type: 'work', at: normAt(x.item.createdAt), text: x.item.name, boardName: x.board.name, boardId: x.board.id, itemId: x.item.id, status: x.status || '', due: x.due || '' }));
    (ctx.bookings || []).forEach((bk) => out.push({ id: 'bk_' + bk.id, type: 'booking', at: normAt(bk.start), text: (bk.typeName || 'Booking') + (bk.staffName ? ' with ' + bk.staffName : '') + ' · ' + bk.start.slice(11) + '–' + bk.end.slice(11) + (bk.status === 'cancelled' ? ' (cancelled)' : ''), bookingId: bk.id, cancelled: bk.status === 'cancelled' }));
    return out.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  }

  /* ---------- merge ---------- */
  const blank = (v) => v == null || String(v).trim() === '';
  function mergeContacts(data, crm, primaryId, otherId) {
    const p = data.customers.find((c) => c.id === primaryId), o = data.customers.find((c) => c.id === otherId);
    if (!p || !o || p.id === o.id) return { error: 'Pick two different contacts.' };
    const diffs = [];
    ['name', 'email', 'phone', 'company', 'address'].forEach((k) => {
      if (blank(p[k]) && !blank(o[k])) p[k] = o[k];
      else if (!blank(o[k]) && lc(p[k]) !== lc(o[k])) diffs.push(k + ': ' + o[k]);
    });
    if (!blank(o.notes) && o.notes !== p.notes) p.notes = blank(p.notes) ? o.notes : p.notes + ' · ' + o.notes;
    p.tags = Array.from(new Set((p.tags || []).concat(o.tags || [])));
    p.custom = Object.assign({}, o.custom || {}, p.custom || {});
    Object.keys(p.custom).forEach((k) => { if (blank(p.custom[k]) && !blank((o.custom || {})[k])) p.custom[k] = o.custom[k]; });
    p.socialRefs = Array.from(new Set([p.socialRef, o.socialRef].concat(p.socialRefs || [], o.socialRefs || []).filter(Boolean)));
    if (p.socialRefs.length && !p.socialRef) p.socialRef = p.socialRefs[0];
    const sqIds = Array.from(new Set([p.squareId, o.squareId].concat(p.squareIds || [], o.squareIds || []).filter(Boolean)));
    if (sqIds.length) { p.squareId = p.squareId || sqIds[0]; p.squareIds = sqIds; }
    p.aliasNames = Array.from(new Set((p.aliasNames || []).concat(o.aliasNames || [], lc(o.name) !== lc(p.name) ? [o.name] : [])));
    if (o.visits != null) p.visits = (p.visits || 0) + o.visits;
    if (o.totalSpend != null) p.totalSpend = Math.round(((p.totalSpend || 0) + o.totalSpend) * 100) / 100;
    if (o.firstVisit && (!p.firstVisit || String(o.firstVisit) < String(p.firstVisit))) p.firstVisit = o.firstVisit;
    if (o.lastVisit && (!p.lastVisit || String(o.lastVisit) > String(p.lastVisit))) p.lastVisit = o.lastVisit;
    if (o.source === 'square' && p.source !== 'square' && !p.squareId) p.source = 'square';
    let sales = 0, leads = 0, tasks = 0, tl = 0;
    (data.sales || []).forEach((s) => { if (s.contactId === o.id) { s.contactId = p.id; sales++; } });
    crm.leads.forEach((l) => { if (l.contactId === o.id) { l.contactId = p.id; leads++; } });
    crm.tasks.forEach((t) => { if (t.contactId === o.id) { t.contactId = p.id; tasks++; } });
    crm.timeline.forEach((t) => { if (t.contactId === o.id) { t.contactId = p.id; tl++; } });
    data.customers.splice(data.customers.indexOf(o), 1);
    crm.dismissed = crm.dismissed.filter((k) => !k.split('|').includes(o.id));
    logTimeline(crm, p.id, 'system', 'Merged duplicate contact “' + o.name + '”' + (diffs.length ? ' (other details kept in this note — ' + diffs.join('; ') + ')' : ''));
    crm.mergeLog.push({ at: sydneyNow(), keptId: p.id, removed: { id: o.id, name: o.name, email: o.email, phone: o.phone } });
    return { sales, leads, tasks, timeline: tl, primary: p };
  }
  /* Preview without touching real data. */
  function mergePreview(data, crm, primaryId, otherId, engagement) {
    const ctx0 = { crm, sales: data.sales, engagement };
    const p0 = data.customers.find((c) => c.id === primaryId), o0 = data.customers.find((c) => c.id === otherId);
    if (!p0 || !o0) return null;
    const before = { a: timelineFor(p0, ctx0).length, b: timelineFor(o0, ctx0).length };
    const d = { customers: clone(data.customers), sales: clone(data.sales || []) }, c = clone(crm);
    const r = mergeContacts(d, c, primaryId, otherId);
    if (r.error) return null;
    const merged = d.customers.find((x) => x.id === primaryId);
    const cnt = (list, f) => list.filter(f).length;
    return {
      merged, before,
      after: { timeline: timelineFor(merged, { crm: c, sales: d.sales, engagement }).length, leads: cnt(c.leads, (l) => l.contactId === primaryId), orders: ordersFor(merged, d.sales).length, tasks: cnt(c.tasks, (t) => t.contactId === primaryId), tags: merged.tags.length },
      moved: { leads: r.leads, orders: r.sales, tasks: r.tasks, notes: r.timeline },
    };
  }

  /* ---------- follow-ups ---------- */
  const dueOf = (t) => { const d = String(t.due || ''); return d.length === 10 ? d + 'T23:59' : d.slice(0, 16); };
  function taskBucket(t, now) {
    now = now || sydneyNow();
    if (t.done) return 'done';
    const due = dueOf(t);
    if (due < now) return 'overdue';
    return due.slice(0, 10) === now.slice(0, 10) ? 'today' : 'upcoming';
  }
  /* Lists: overdue = due before now; today = due today (Sydney) and not done, including ones whose time has passed. */
  function taskLists(tasks, now) {
    now = now || sydneyNow();
    const today = now.slice(0, 10);
    const open = tasks.filter((t) => !t.done).sort((a, b) => (dueOf(a) < dueOf(b) ? -1 : 1));
    return {
      overdue: open.filter((t) => dueOf(t) < now),
      today: open.filter((t) => dueOf(t).slice(0, 10) === today),
      upcoming: open.filter((t) => dueOf(t).slice(0, 10) > today),
      done: tasks.filter((t) => t.done).sort((a, b) => ((b.doneAt || '') < (a.doneAt || '') ? -1 : 1)),
    };
  }
  function addTask(crm, f) {
    const lead = f.leadId ? crm.leads.find((l) => l.id === f.leadId) : null;
    const t = { id: newId('tk_'), title: String(f.title || '').trim(), due: f.due, done: false, leadId: f.leadId || '', contactId: f.contactId || (lead && lead.contactId) || '', notes: f.notes || '', createdAt: sydneyNow(), example: false };
    crm.tasks.push(t);
    if (t.contactId) logTimeline(crm, t.contactId, 'system', 'Follow-up added: ' + t.title + ' (due ' + fmtAt(t.due) + ')', { leadId: t.leadId });
    return t;
  }
  function toggleTask(crm, id) {
    const t = crm.tasks.find((x) => x.id === id); if (!t) return null;
    t.done = !t.done; t.doneAt = t.done ? sydneyNow() : '';
    if (t.contactId) logTimeline(crm, t.contactId, 'system', (t.done ? 'Follow-up done: ' : 'Follow-up reopened: ') + t.title, { leadId: t.leadId });
    return t;
  }

  /* ---------- marketing: segments, recipients, sequences ---------- */
  /* "People" = contacts plus leads that have no contact yet (they still have a name / email / phone). */
  function people(crm, customers) {
    const out = customers.map((c) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone, tags: c.tags || [], emailSub: c.emailSub, unlinkedLead: false }));
    crm.leads.filter((l) => !l.contactId || !customers.some((c) => c.id === l.contactId)).forEach((l) => out.push({ id: 'lead:' + l.id, name: l.name, email: l.email, phone: l.phone, tags: [], emailSub: '', unlinkedLead: true }));
    return out;
  }
  function segmentMatches(crm, customers, seg) {
    const stages = (seg && seg.stages) || [], tags = (seg && seg.tags) || [];
    return people(crm, customers).filter((p) => {
      let okTags = true, okStage = true;
      if (tags.length) okTags = (seg.tagMode === 'all') ? tags.every((t) => p.tags.includes(t)) : tags.some((t) => p.tags.includes(t));
      if (stages.length) okStage = crm.leads.some((l) => stages.includes(l.stage) && (p.unlinkedLead ? 'lead:' + l.id === p.id : l.contactId === p.id));
      return okTags && okStage;
    });
  }
  function recipientPreview(crm, customers, seg, channel) {
    const matched = seg ? segmentMatches(crm, customers, seg) : people(crm, customers);
    const res = { matched: matched.length, eligible: [], noAddress: 0, optedOut: 0 };
    matched.forEach((p) => {
      if (channel === 'sms') {
        if (!phoneKey(p.phone)) res.noAddress++; else if (p.tags.includes('SMS opt-out')) res.optedOut++; else res.eligible.push(p);
      } else if (!/@/.test(p.email || '')) res.noAddress++;
      else if (/^unsub/i.test(p.emailSub || '') || p.tags.includes('Unsubscribed')) res.optedOut++;
      else res.eligible.push(p);
    });
    return res;
  }
  const unitHours = (u) => (u === 'days' ? 24 : 1);
  function sequenceSchedule(steps) {
    let t = 0;
    return steps.map((s, i) => { t += (Number(s.delayN) || 0) * unitHours(s.delayUnit); return { index: i, totalHours: t, label: offsetLabel(t) }; });
  }
  function offsetLabel(h) {
    if (!h) return 'Straight away';
    const d = Math.floor(h / 24), r = h % 24;
    return (d ? d + ' day' + (d === 1 ? '' : 's') : '') + (d && r ? ' ' : '') + (r ? r + ' hour' + (r === 1 ? '' : 's') : '') + ' after enrolment';
  }
  const delayLabel = (n, u) => { n = Number(n) || 0; return n ? 'Wait ' + n + ' ' + (n === 1 ? u.replace(/s$/, '') : u) : 'No wait'; };
  const fillFields = (tpl, contact, bizName) => String(tpl || '').replace(/\{\{\s*first_name\s*\}\}/g, firstName(contact && contact.name)).replace(/\{\{\s*name\s*\}\}/g, (contact && contact.name) || 'there').replace(/\{\{\s*business\s*\}\}/g, bizName || '');
  const smsParts = (s) => { const n = String(s || '').length; return n <= 160 ? (n ? 1 : 0) : Math.ceil(n / 153); };

  /* ---------- reporting ---------- */
  function report(crm) {
    const stages = crm.stages, leads = crm.leads, total = leads.length;
    const open = stages.filter((s) => s.kind === 'open');
    const pos = (id) => open.findIndex((s) => s.id === id);
    const isKind = (l, k) => { const s = stageById(crm, l.stage); return s && s.kind === k; };
    const sum = (list) => Math.round(list.reduce((a, l) => a + (l.value || 0), 0) * 100) / 100;
    const maxPos = (l) => {
      if (isKind(l, 'won')) return Infinity;
      let m = Math.max(0, pos(l.stage)); // every lead entered the pipeline at the first open stage
      (l.history || []).forEach((h) => { m = Math.max(m, pos(h.stage)); });
      return m;
    };
    const openLeads = leads.filter((l) => isKind(l, 'open'));
    const weighted = Math.round(openLeads.reduce((a, l) => a + (l.value || 0) * ((stageById(crm, l.stage) || {}).prob || 0) / 100, 0) * 100) / 100;
    const byStage = stages.map((s) => {
      const here = leads.filter((l) => l.stage === s.id);
      const row = { id: s.id, name: s.name, kind: s.kind, prob: s.prob, count: here.length, value: sum(here), reached: null, pctAll: total ? here.length / total : null, fromPrev: null };
      if (s.kind === 'open') { const p = pos(s.id); row.reached = leads.filter((l) => maxPos(l) >= p).length; row.pctAll = total ? row.reached / total : null; }
      return row;
    });
    let prev = null;
    byStage.forEach((r) => { if (r.kind === 'open') { r.fromPrev = prev == null ? (total ? r.reached / total : null) : (prev ? r.reached / prev : null); prev = r.reached; } });
    const bySource = SOURCES.map(([k, label]) => {
      const ls = leads.filter((l) => l.source === k);
      const won = ls.filter((l) => isKind(l, 'won')), lost = ls.filter((l) => isKind(l, 'lost')), op = ls.filter((l) => isKind(l, 'open'));
      return { source: k, label, count: ls.length, won: won.length, lost: lost.length, open: op.length, openValue: sum(op), wonValue: sum(won), conv: ls.length ? won.length / ls.length : null, winRate: won.length + lost.length ? won.length / (won.length + lost.length) : null };
    });
    const won = leads.filter((l) => isKind(l, 'won')), lost = leads.filter((l) => isKind(l, 'lost'));
    return { total, open: openLeads.length, pipeline: sum(openLeads), weighted, won: won.length, wonValue: sum(won), lost: lost.length, lostValue: sum(lost), conv: total ? won.length / total : null, winRate: won.length + lost.length ? won.length / (won.length + lost.length) : null, byStage, bySource };
  }

  /* Remove references to contacts that no longer exist (e.g. after resetting Square data). Returns true if anything changed. */
  function reconcile(crm, customers) {
    const ids = new Set(customers.map((c) => c.id)); let ch = false;
    crm.leads.forEach((l) => { if (l.contactId && !ids.has(l.contactId)) { l.contactId = ''; ch = true; } });
    crm.tasks.forEach((t) => { if (t.contactId && !ids.has(t.contactId)) { t.contactId = ''; ch = true; } });
    const n = crm.timeline.length; crm.timeline = crm.timeline.filter((t) => ids.has(t.contactId)); if (crm.timeline.length !== n) ch = true;
    crm.leads.forEach((l) => { if (!stageById(crm, l.stage)) { l.stage = crm.stages[0].id; ch = true; } });
    return ch;
  }

  const api = {
    TZ, SOURCES, sourceLabel, DEFAULT_STAGES, FIELD_TYPES, newId, clone, hash, lc, setClock, sydneyNow, sydneyToday, addDays, normAt, pad2, validYmd, fmtDate, fmtTime, fmtAt, fmtLoose, parseDate, parseTime, parseDateTime, DATE_ERR, DATE_BAD, TIME_ERR, TIME_BAD,
    emptyCrm, normaliseCrm, stageById, stageName, isOpen, addStage, renameStage, setStageKind, setStageProb, moveStageOrder, deleteStage,
    num, addLead, moveLead, logTimeline, migrate, seedExamples, legacySource, phoneKey, normName, allTags, firstName,
    findDuplicates, pairKey, socialFor, ordersFor, timelineFor, mergeContacts, mergePreview,
    dueOf, taskBucket, taskLists, addTask, toggleTask, people, segmentMatches, recipientPreview, sequenceSchedule, offsetLabel, delayLabel, fillFields, smsParts,
    report, reconcile, audFmt,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HubCRM = api;
})(typeof window !== 'undefined' ? window : globalThis);
