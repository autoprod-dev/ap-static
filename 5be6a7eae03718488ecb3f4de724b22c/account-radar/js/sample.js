/*! Account Radar by Autoprod v1.0.1 - sample data tagging and automatic clean-up when real data arrives */
(function(){
'use strict';
const AR=window.AR,ACT=AR.ACT;
const COLS=['customers','subs','quotes','opps','actions','notes'];
/* tag the seed */
const seed0=AR.seed;AR.seed=()=>{const d=seed0();COLS.forEach(k=>(d[k]||[]).forEach(x=>{x.isSample=true;}));(d.customers||[]).forEach(c=>{(c.contacts||[]).forEach(x=>{x.isSample=true;});(c.activity||[]).forEach(x=>{x.isSample=true;});});(d.prices||[]).forEach(p=>{p.isSample=true;});return d;};
/* tag older saved data that has no tags yet */
AR.tagSamples=db=>{
  if(db.sampleTagged)return;
  const legacy=db.sample===true;
  const isS=c=>legacy||/\(sample\)/i.test(c.name||'');
  const ids=new Set();
  (db.customers||[]).forEach(c=>{if(isS(c)){c.isSample=true;ids.add(c.id);(c.contacts||[]).forEach(x=>{x.isSample=true;});(c.activity||[]).forEach(x=>{x.isSample=true;});}});
  ['subs','quotes','opps','actions','notes'].forEach(k=>(db[k]||[]).forEach(x=>{if(legacy||ids.has(x.custId))x.isSample=true;}));
  if(legacy)(db.prices||[]).forEach(p=>{p.isSample=true;});
  db.sampleTagged=true;};
const m0=AR.migrate;AR.migrate=db=>{m0(db);AR.tagSamples(db);return db;};
AR.hasSamples=()=>COLS.some(k=>(AR.db[k]||[]).some(x=>x.isSample));
/* remove sample records from a db object (settings are never touched) */
AR.stripSamples=db=>{
  const gone=new Set((db.customers||[]).filter(c=>c.isSample).map(c=>c.id));
  db.customers=(db.customers||[]).filter(c=>!c.isSample);
  db.customers.forEach(c=>{if(c.contacts)c.contacts=c.contacts.filter(x=>!x.isSample);if(c.activity)c.activity=c.activity.filter(x=>!x.isSample);});
  ['subs','quotes','opps','actions','notes'].forEach(k=>{db[k]=(db[k]||[]).filter(x=>!x.isSample&&!gone.has(x.custId));});
  if(db.snap)Object.keys(db.snap).forEach(m=>{gone.forEach(id=>{delete db.snap[m][id];});});
  db.dismissed=(db.dismissed||[]).filter(d=>!gone.has(String(d).split('|')[0])&&!gone.has(d));
  db.sample=false;
  if(!db.quotes.length&&db.seq)db.seq.quote=0;
  return gone.size;};
/* called right before real data is merged; remembers the state for Undo */
AR.beforeRealData=()=>{
  if(!AR.hasSamples())return false;
  AR.sampleUndo={at:Date.now(),json:JSON.stringify(AR.db)};
  try{localStorage.setItem('accountRadar.sampleUndo',AR.sampleUndo.json);}catch(e){}
  AR.stripSamples(AR.db);AR.samplesCleared=true;return true;};
AR.undoSampleClear=()=>{
  let j=AR.sampleUndo&&AR.sampleUndo.json;if(!j){try{j=localStorage.getItem('accountRadar.sampleUndo');}catch(e){}}
  if(!j)return false;AR.db=JSON.parse(j);AR.migrate(AR.db);AR.sampleUndo=null;AR.samplesCleared=false;
  try{localStorage.removeItem('accountRadar.sampleUndo');localStorage.removeItem('accountRadar.undo');}catch(e){}
  AR.undo=null;AR.save();return true;};
/* wrap Smart Import run (covers file upload, drag and drop, paste and the sample batch) */
const run0=AR.si.run;
AR.si.run=()=>{const items=AR.si.items.filter(i=>i.type&&i.type!=='skip'&&i.type!=='unknown');if(!items.length)return run0();
  const cleared=AR.beforeRealData();run0();
  if(cleared&&AR.si.results){AR.si.results.samplesCleared=true;AR.render();}};
const dry0=AR.si.dry;
AR.si.dry=()=>{if(!AR.hasSamples())return dry0();const keep=AR.db,clone=JSON.parse(JSON.stringify(AR.db));AR.stripSamples(clone);AR.db=clone;let r;try{r=dry0();}finally{AR.db=keep;}return r;};
ACT.siundo=()=>{if(AR.samplesCleared||(!AR.undo&&AR.sampleUndo)){if(!confirm('Undo? The sample data comes back and the import is reversed.'))return;if(AR.undoSampleClear()){AR.si.results=null;AR.toast('Undone: sample data restored');AR.render();}return;}
  if(!AR.undo)return;if(!confirm('Undo the last import? Everything goes back to how it was before it ran.'))return;AR.db=JSON.parse(AR.undo.json);AR.undo=null;try{localStorage.removeItem('accountRadar.undo');}catch(e){}AR.save();AR.si.results=null;AR.toast('Last import undone');AR.render();};
ACT.sampleundo=ACT.siundo;
ACT.clearsamples=()=>{if(!AR.hasSamples())return;if(!confirm('Remove all sample data? Your settings and price list stay. You can undo this.'))return;
  AR.sampleUndo={at:Date.now(),json:JSON.stringify(AR.db)};try{localStorage.setItem('accountRadar.sampleUndo',AR.sampleUndo.json);}catch(e){}
  AR.stripSamples(AR.db);AR.samplesCleared=true;AR.save();AR.toast('Sample data removed');AR.render();};
ACT.sampleundobar=()=>{if(AR.undoSampleClear()){AR.toast('Sample data restored');AR.render();}};
/* result notice */
const vi0=AR.VIEWS.import;
AR.VIEWS.import=function(){let h=vi0.apply(this,arguments);const r=AR.si.results;
  if(r&&r.samplesCleared)h='<div class="card notice" id="samplenotice"><h2>✅ Sample data removed, your data imported</h2><p class="small muted">The made-up sample records were removed before your files were added. Your settings were kept.</p><div class="row mt2"><button class="btn" data-act="sampleundo">↶ Undo (restore sample data)</button></div></div>'+h;
  return h;};
/* banner across the app */
const ch0=AR.chrome;
AR.chrome=function(){ch0.apply(this,arguments);const b=document.getElementById('banner');if(!b)return;
  b.querySelectorAll('.samplebar').forEach(x=>x.remove());
  if(AR.hasSamples())b.insertAdjacentHTML('beforeend','<div class="samplebar" id="samplebar"><span>🧪 <b>Sample data</b> is loaded so you can try the app. It clears itself when you import your own files.</span><button class="btn sm" data-act="clearsamples">Clear sample data</button></div>');
  else if(AR.samplesCleared&&AR.sampleUndo)b.insertAdjacentHTML('beforeend','<div class="samplebar done" id="samplebar"><span>Sample data removed.</span><button class="btn sm" data-act="sampleundobar">↶ Undo</button><button class="btn sm ghost" data-act="sampledismiss" aria-label="Dismiss">✕</button></div>');};
ACT.sampledismiss=()=>{AR.samplesCleared=false;AR.render();};
/* fill gaps in imported/restored records so views never crash on missing fields */
AR.normalize=db=>{
  (db.customers||[]).forEach(c=>{c.contacts=c.contacts||[];c.activity=c.activity||[];if(c.industry==null)c.industry='Not set';if(c.domain==null)c.domain='';if(c.notes==null)c.notes='';if(c.size==null)c.size=0;if(c.lastContact==null)c.lastContact='';if(!c.name)c.name='Unnamed customer';});
  ['subs','quotes','opps','actions','notes'].forEach(k=>{db[k]=db[k]||[];});
  db.prices=db.prices&&db.prices.length?db.prices:AR.PRICES();db.settings=db.settings||{};db.snap=db.snap||{};db.seq=db.seq||{quote:0};db.dismissed=db.dismissed||[];
  return db;};
/* restore backup: if the backup holds real data and samples are still here, keep current settings and offer Undo */
const rs0=AR.ON.restore;
AR.ON.restore=t=>{const f=t.files[0];if(!f||!AR.hasSamples())return rs0(t);
  const rd=new FileReader();rd.onload=()=>{let d;try{d=JSON.parse(rd.result);if(d.v!==1||!Array.isArray(d.customers)||!Array.isArray(d.subs))throw new Error('Not an Account Radar backup');}catch(e){AR.toast('Restore failed: '+e.message);return;}
    if(!confirm('Replace all current data with this backup?'))return;
    const before=JSON.stringify(AR.db),keepSettings=JSON.parse(JSON.stringify(AR.db.settings));
    AR.db=d;AR.normalize(AR.db);AR.migrate(AR.db);
    const real=!AR.hasSamples();
    if(real){AR.db.settings=keepSettings;AR.sampleUndo={at:Date.now(),json:before};try{localStorage.setItem('accountRadar.sampleUndo',before);}catch(e){}AR.samplesCleared=true;}
    else AR.db.settings=Object.assign(AR.defaults(),AR.db.settings);
    AR.save();AR.applyTheme();AR.toast(real?'Sample data removed, your data imported':'Backup restored');AR.render();};
  rd.readAsText(f);};
})();
