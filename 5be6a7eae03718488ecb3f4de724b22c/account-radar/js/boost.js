/*! Account Radar by Autoprod v1.0.3 - productivity boost: Morning Command Centre, Boss Brief, Leads hub, Pre-Call Card, Calendar alerts, Blind-Spot Detector, motion */
(function(){
'use strict';
const AR=window.AR,E=AR.esc,$=AR.$,M=AR.money,V=AR.VIEWS,ACT=AR.ACT,ON=AR.ON;
const T=()=>AR.today();
const RM=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- data helpers ---------------- */
AR.sampleLeads=()=>{const d=n=>AR.addDays(T(),n);return [
 {id:'l1',name:'Quezon City Imaging Clinic (sample)',industry:'Healthcare (imaging)',size:45,stage:'Hot',value:780000,contact:'Dr. Lea Ramos',role:'Medical Director',email:'lea.ramos@qc-imaging.example',phone:'0917 555 0211',lastContact:d(-5),nextTouch:d(0),close:d(21),notes:'Met at a healthcare IT expo. Wants Microsoft 365 Business Premium plus device management for 45 staff.'},
 {id:'l2',name:'Subic Bay Port Services (sample)',industry:'Logistics',size:130,stage:'Proposal',value:1450000,contact:'Marco Villanueva',role:'IT Head',email:'marco.villanueva@subic-port.example',phone:'0917 555 0222',lastContact:d(-2),nextTouch:d(2),close:d(35),notes:'Proposal sent for E3 and a managed SOC. Comparing two resellers.'},
 {id:'l3',name:'Baguio Highland University (sample)',industry:'Education (university)',size:600,stage:'Discovery',value:3200000,contact:'Prof. Carmela Dy',role:'VP for Administration',email:'carmela.dy@bhu.example',phone:'0917 555 0233',lastContact:d(-9),nextTouch:d(-1),close:d(70),notes:'Education licensing for faculty and students. Budget cycle starts in the new year.'},
 {id:'l4',name:'Clark Aero Parts Inc (sample)',industry:'Manufacturing',size:80,stage:'New',value:520000,contact:'Dennis Ocampo',role:'General Manager',email:'dennis.ocampo@clark-aero.example',phone:'0917 555 0244',lastContact:d(-1),nextTouch:d(3),close:d(60),notes:'Referral from an existing customer. Currently on legacy Office licences.'}
].map(l=>Object.assign(l,{activity:[],isSample:true}));};
AR.LEADS=()=>AR.db.leads||[];
AR.lead=id=>AR.LEADS().find(l=>l.id===id);
AR.isLead=id=>!!AR.lead(id);
/* one lookup for customers and leads */
AR.acct=id=>AR.cust(id)||AR.lead(id);
AR.acctName=id=>{const a=AR.acct(id);return a?a.name:'(unknown)';};
AR.STAGES_LEAD=['New','Discovery','Proposal','Hot'];
AR.stageChip=s=>'<span class="chip '+(s==='Hot'?'hot':s==='Proposal'?'u3':s==='Discovery'?'info':'end')+'">'+(s==='Hot'?'🔥 ':'')+E(s)+'</span>';

/* migration: leads list, sample leads for existing sample data, queue state */
const mig0=AR.migrate;
AR.migrate=db=>{mig0(db);
  if(!Array.isArray(db.leads)){db.leads=[];
    const samples=(db.customers||[]).some(c=>c.isSample)||db.sample===true;
    if(samples&&!db.leadsSeeded){db.leads=AR.sampleLeads();db.leadsSeeded=true;}}
  if(db.sample===true&&!db.leadsSeeded){db.leads=db.leads.concat(AR.sampleLeads());db.leadsSeeded=true;}
  db.queueDone=db.queueDone||{};db.blindDone=db.blindDone||{};
  db.quotes.forEach(q=>{if(!q.statusOn)q.statusOn=q.date;if(q.isSample&&q.status==='Licensing review'&&!q.sampleAged){q.statusOn=AR.addDays(T(),-4);q.sampleAged=true;}});
  return db;};
/* sample clean-up includes leads */
const hs0=AR.hasSamples;AR.hasSamples=()=>hs0()||AR.LEADS().some(l=>l.isSample);
const ss0=AR.stripSamples;AR.stripSamples=db=>{const n=ss0(db);db.leads=(db.leads||[]).filter(l=>!l.isSample);return n;};
const tg0=AR.tagSamples;AR.tagSamples=db=>{const had=db.sampleTagged;tg0(db);if(!had&&db.sample===true)(db.leads||[]).forEach(l=>{l.isSample=true;});};

/* quote status date */
const qs0=ON.qstatus;ON.qstatus=t=>{const q=AR.db.quotes.find(x=>x.id===t.dataset.id);if(q)q.statusOn=T();if(qs0)qs0(t,arguments[1]);};

/* ---------------- gone quiet ---------------- */
AR.goneQuiet=()=>{
  const out=[],S=AR.db.settings,t=T();
  AR.LEADS().forEach(l=>{const ds=AR.daysSince(l.lastContact);if((l.stage==='Hot'||l.stage==='Proposal')&&(ds==null||ds>=3))out.push({kind:'lead',id:l.id,name:l.name,days:ds,why:(l.stage==='Hot'?'Hot lead':'Proposal lead')+' not touched for '+(ds==null?'a while':ds+' days')});});
  AR.db.quotes.filter(q=>q.status==='Sent').forEach(q=>{const ds=AR.diffDays(t,q.statusOn||q.date);if(ds>=5)out.push({kind:'quote',id:q.id,custId:q.custId,name:AR.custName(q.custId),days:ds,why:'Quote '+q.ref+' sent '+ds+' days ago, no reply logged'});});
  AR.db.customers.forEach(c=>{const ds=AR.daysSince(AR.lastContact(c));if(ds==null||ds>=S.staleDays)out.push({kind:'client',id:c.id,name:c.name,days:ds,why:'Client not contacted for '+(ds==null?'a long time':ds+' days')});});
  return out;};
AR.quietFor=id=>AR.goneQuiet().find(g=>(g.kind==='quote'?g.custId:g.id)===id);

/* ---------------- blind spots ---------------- */
AR.quarterEnd=()=>{const t=T(),y=+t.slice(0,4),m=+t.slice(5,7);const ends=[[3,31],[6,30],[9,30],[12,31]];
  for(const e of ends){if(m<=e[0]){const d=y+'-'+String(e[0]).padStart(2,'0')+'-'+e[1];return{date:d,days:AR.diffDays(d,t),q:'Q'+({9:1,12:2,3:3,6:4})[e[0]]+' FY'+(e[0]===12?String(y+1).slice(2):String(y+1).slice(2))};}}
  return null;};
AR.blindSpots=()=>{
  const out=[],t=T(),done=AR.db.blindDone||{};
  AR.db.quotes.filter(q=>q.status==='Licensing review').forEach(q=>{const ds=AR.diffDays(t,q.statusOn||q.date);if(ds>3)out.push({id:'lic|'+q.id,icon:'🧾',tone:'u2',title:'Quote '+q.ref+' stuck in Licensing review',detail:AR.custName(q.custId)+' · '+ds+' days in review · '+M(AR.quoteTotals(q).sell),custId:q.custId,act:'quote',ref:q.id});});
  const seen=new Set();
  AR.subs().map(s=>({s,i:AR.subInfo(s)})).filter(x=>x.s.term!=='P1M'&&x.i.days>=0&&x.i.days<=90).sort((a,b)=>a.i.days-b.i.days).forEach(x=>{const c=AR.cust(x.s.custId);if(!c||seen.has(c.id))return;seen.add(c.id);
    const ds=AR.daysSince(AR.lastContact(c));if(ds==null||ds>30)out.push({id:'ren|'+c.id,icon:'⏰',tone:'u2',title:'Renewal in '+x.i.days+' days, no call in the last 30',detail:c.name+' · '+x.s.offer+' · '+M(x.i.annual)+' a year · last contact '+(ds==null?'never':ds+' days ago'),custId:c.id});});
  AR.db.customers.forEach(c=>{if((c.contacts||[]).length<=1)out.push({id:'one|'+c.id,icon:'👤',tone:'info',title:'Single-contact account',detail:c.name+' · only '+((c.contacts||[]).length?'one contact ('+c.contacts[0].name+')':'no contacts')+' on file. Risky if that person leaves.',custId:c.id});});
  const qe=AR.quarterEnd();if(qe&&qe.days<=30)out.push({id:'qe|'+qe.date,icon:'📅',tone:'ok',title:'Microsoft quarter-end in '+qe.days+' days ('+AR.fmtDate(qe.date)+')',detail:'Vendor quarter-end push: a good time to ask about promos and close open proposals before '+AR.fmtDate(qe.date)+'. Check current offers in Partner Center.',link:'#/pipeline'});
  return out.filter(b=>!done[b.id]);};

/* ---------------- command centre queue ---------------- */
AR.queue=()=>{
  const t=T(),qd=AR.db.queueDone||{},out=[];
  const add=o=>{if(qd[o.id]===t||(qd[o.id]&&qd[o.id]>t))return;out.push(o);};
  AR.subs().map(s=>({s,i:AR.subInfo(s)})).forEach(x=>{const s=x.s,i=x.i;
    if(i.win)add({id:'win|'+s.id,type:'window',tone:'u1',icon:'⏱',custId:s.custId,title:AR.custName(s.custId),why:(i.win.kind==='before'?'Cancel deadline':'Cancel/reduce window')+' on '+s.offer+(i.win.endMs-Date.now()<36e5*48?' closes soon':'')+' ('+AR.fmtLeft(i.win.endMs-Date.now())+(i.win.kind==='after'?' left':'')+')',value:i.annual,date:i.win.closes,cal:'Cancel window: '+AR.custName(s.custId),pulse:true});
    else if(i.bucket==='b1'&&s.term!=='P1M')add({id:'ren|'+s.id,type:'renewal',tone:'u1',icon:'⏰',custId:s.custId,title:AR.custName(s.custId),why:s.offer+' renews in '+i.days+' days ('+AR.fmtDate(s.end)+')',value:i.annual,date:s.end,cal:'Renewal: '+AR.custName(s.custId)+' · '+s.offer});
    else if(i.bucket==='ended'&&i.days>=-30&&s.term!=='P1M')add({id:'end|'+s.id,type:'renewal',tone:'u1',icon:'⏰',custId:s.custId,title:AR.custName(s.custId),why:s.offer+' passed its end date '+(-i.days)+' days ago: confirm it renewed',value:i.annual,date:t,cal:'Check renewal: '+AR.custName(s.custId)});
  });
  AR.db.actions.filter(a=>!a.done&&a.due&&a.due<=t).forEach(a=>{const od=AR.diffDays(t,a.due);add({id:'act|'+a.id,type:'action',tone:od>0?'u1':'u2',icon:'✅',custId:a.custId,actionId:a.id,title:a.custId?AR.custName(a.custId):'Task',why:(od>0?'Overdue '+od+'d: ':'Due today: ')+a.text,value:a.custId?AR.custMonthly(a.custId)*12*0.25:0,date:a.due,cal:'Task: '+a.text});});
  AR.db.quotes.forEach(q=>{const ds=AR.diffDays(t,q.statusOn||q.date),v=AR.quoteTotals(q).sell;
    if(q.status==='Sent'&&ds>5)add({id:'qs|'+q.id,type:'quote',tone:'u2',icon:'🧾',custId:q.custId,quoteId:q.id,title:AR.custName(q.custId),why:'Quote '+q.ref+' sent '+ds+' days ago with no reply',value:v,date:q.valid||t,cal:'Follow up quote '+q.ref+': '+AR.custName(q.custId)});
    else if(q.status==='Licensing review'&&ds>3)add({id:'ql|'+q.id,type:'quote',tone:'u2',icon:'🧾',custId:q.custId,quoteId:q.id,title:AR.custName(q.custId),why:'Quote '+q.ref+' stuck in Licensing review for '+ds+' days',value:v,date:t,cal:'Chase licensing review '+q.ref});
  });
  AR.LEADS().forEach(l=>{const ds=AR.daysSince(l.lastContact);const hot=(l.stage==='Hot'||l.stage==='Proposal')&&(ds==null||ds>3);const dueNext=l.nextTouch&&l.nextTouch<=t;
    if(hot||dueNext)add({id:'lead|'+l.id,type:'lead',tone:l.stage==='Hot'?'u1':'u2',icon:'🎯',leadId:l.id,title:l.name,why:(hot?l.stage+' lead not touched for '+(ds==null?'a while':ds+' days'):'Follow-up due '+AR.fmtDate(l.nextTouch))+' · '+l.stage,value:+l.value||0,date:l.nextTouch||t,cal:'Follow up lead: '+l.name});});
  return out.sort((a,b)=>b.value-a.value);};

/* ---------------- calendar .ics ---------------- */
const icsEsc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
const icsDate=d=>d.replace(/-/g,'');
const icsStamp=()=>new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
AR.makeICS=ev=>{
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Autoprod//Account Radar//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  ev.forEach(e=>{L.push('BEGIN:VEVENT','UID:'+(e.uid||AR.uid('ar'))+'@account-radar.autoprod','DTSTAMP:'+icsStamp(),
    'DTSTART;VALUE=DATE:'+icsDate(e.date),'DTEND;VALUE=DATE:'+icsDate(AR.addDays(e.date,1)),'SUMMARY:'+icsEsc(e.title),'DESCRIPTION:'+icsEsc((e.desc||'')+' (Added from Account Radar by Autoprod. Nothing was sent to anyone.)'),'TRANSP:TRANSPARENT');
    [['-P1D','Tomorrow'],['-PT1H','In 1 hour']].forEach(a=>{L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc(a[1]+': '+e.title),'TRIGGER:'+a[0],'END:VALARM');});
    L.push('END:VEVENT');});
  L.push('END:VCALENDAR');
  const fold=l=>{const o=[];let cur='';for(const ch of l){if(new TextEncoder().encode(cur+ch).length>73){o.push(cur);cur=' '+ch;}else cur+=ch;}o.push(cur);return o.join('\r\n');};
  return L.map(fold).join('\r\n')+'\r\n';};
AR.saveICS=(name,ev)=>{const ok=ev.filter(e=>e.date&&/^\d{4}-\d{2}-\d{2}$/.test(e.date));if(!ok.length){AR.toast('No date to add');return;}
  AR.download(name.replace(/[^\w.-]+/g,'-')+'.ics',new Blob([AR.makeICS(ok)],{type:'text/calendar;charset=utf-8'}));
  AR.toast('📅 Calendar file saved. Open it to add the alert (1 day and 1 hour before).');};
/* build events for a target like "sub:ID", "quote:ID", "acct:ID", "q:ITEMID" */
AR.calEvents=key=>{const [k,id]=key.split(':');
  if(k==='sub'){const s=AR.db.subs.find(x=>x.id===id);if(!s)return[];const i=AR.subInfo(s),n=AR.custName(s.custId),ev=[{date:s.end,title:'Renewal: '+n+' · '+s.offer,desc:s.qty+' seats, '+AR.termLabel(s.term)+' term, ends '+AR.fmtDate(s.end)+'.',uid:'sub-'+s.id}];
    if(i.win)ev.push({date:i.win.closes,title:(i.win.kind==='before'?'Cancel deadline: ':'Cancel window closes: ')+n+' · '+s.offer,desc:i.win.label+'. '+i.win.rule,uid:'win-'+s.id});return ev;}
  if(k==='quote'){const q=AR.db.quotes.find(x=>x.id===id);if(!q)return[];return[{date:q.valid&&q.valid>=T()?q.valid:T(),title:'Quote '+q.ref+' follow-up: '+AR.custName(q.custId),desc:'Status: '+q.status+'. Valid until '+AR.fmtDate(q.valid)+'.',uid:'q-'+q.id}];}
  if(k==='acct'){const a=AR.acct(id);if(!a)return[];if(AR.isLead(id))return[{date:a.nextTouch&&a.nextTouch>=T()?a.nextTouch:T(),title:'Follow up lead: '+a.name,desc:(a.stage||'')+' lead. '+(a.notes||''),uid:'lead-'+id}];
    const nx=AR.subs(id).filter(s=>s.end>=T()).sort((a,b)=>a.end<b.end?-1:1)[0];return[{date:nx?nx.end:AR.addDays(T(),7),title:(nx?'Next renewal: ':'Follow up: ')+a.name+(nx?' · '+nx.offer:''),desc:'Account follow-up.',uid:'acct-'+id}];}
  if(k==='q'){const it=AR.queueAll().find(x=>x.id===id);if(!it)return[];return[{date:it.date&&it.date>=T()?it.date:T(),title:it.cal||it.title,desc:it.why,uid:'qq-'+id.replace(/\|/g,'-')}];}
  return[];};
AR.queueAll=()=>{const keep=AR.db.queueDone;AR.db.queueDone={};const q=AR.queue();AR.db.queueDone=keep;return q;};
ACT.cal=t=>{const key=t.dataset.key;AR.saveICS('account-radar-'+key.replace(':','-'),AR.calEvents(key));};
const calBtn=(key,label,sm)=>'<button class="btn '+(sm===false?'':'sm ')+'cal" data-act="cal" data-key="'+E(key)+'" title="Add to calendar (.ics) with reminders 1 day and 1 hour before">📅 '+(label||'Calendar')+'</button>';
AR.calBtn=calBtn;

/* ---------------- browser notifications ---------------- */
AR.notifSupported=()=>'Notification' in window;
AR.notifState=()=>!AR.notifSupported()?'unsupported':Notification.permission;
AR.notify=(title,body)=>{try{if(AR.notifState()!=='granted')return false;const n=new Notification(title,{body,icon:'assets/icon-192.png',tag:'account-radar'});n.onclick=()=>{window.focus();n.close();};return true;}catch(e){return false;}};
ACT.notifon=async()=>{if(!AR.notifSupported()){AR.toast('This browser does not support notifications. Use Calendar alerts instead.');return;}
  let p=Notification.permission;if(p==='default'){try{p=await Notification.requestPermission();}catch(e){}}
  AR.db.settings.notif=p==='granted';AR.save();
  AR.toast(p==='granted'?'🔔 Reminders on':p==='denied'?'Notifications are blocked for this site in your browser settings. Calendar alerts still work.':'Reminders not enabled');
  if(p==='granted')AR.dailyNotify(true);AR.render();};
ACT.notifoff=()=>{AR.db.settings.notif=false;AR.save();AR.toast('Reminders off');AR.render();};
ACT.notiftest=()=>{if(AR.notifState()!=='granted'){AR.toast('Turn reminders on first');return;}AR.toast(AR.notify('Account Radar test alert','Reminders are working. You will get one morning summary of urgent items.')?'Test alert sent':'Could not show the alert');};
ACT.notifhide=()=>{AR.db.settings.notifHide=true;AR.save();AR.render();};
AR.dailyNotify=force=>{const S=AR.db.settings;if(!S.notif||AR.notifState()!=='granted')return;if(!force&&S.notifLast===T())return;S.notifLast=T();AR.save();
  const q=AR.queue();if(!q.length)return;AR.notify('Account Radar: '+q.length+' urgent item'+(q.length>1?'s':'')+' today',q.slice(0,3).map(x=>x.title.replace(' (sample)','')+': '+x.why).join('\n'));};

/* ---------------- celebration ---------------- */
AR.celebrate=msg=>{AR.toast(msg);const t=$('#toast');t.classList.add('cele');clearTimeout(AR._ct);AR._ct=setTimeout(()=>t.classList.remove('cele'),1800);};

/* ---------------- Morning Command Centre + Blind spots (Home) ---------------- */
const h0=V.home;
V.home=function(){
  let h=h0.apply(this,arguments);
  const q=AR.queue(),S=AR.db.settings,t=T();
  const cleared=(AR.db.actions||[]).filter(a=>a.done&&a.doneOn===t).length+Object.values(AR.db.queueDone||{}).filter(d=>d===t).length;
  const urgent=q.filter(x=>x.tone==='u1').length;
  /* hero strip */
  h=h.replace('<div class="page-h">','<div class="page-h hero">');
  const pill='<div class="momentum" title="Items you ticked off today, and urgent items still open"><span class="mp">🔥 <b>'+cleared+'</b> cleared today</span><span class="mp '+(urgent?'warn':'good')+'">'+(urgent?'⚡ <b>'+urgent+'</b> urgent left':'✅ Nothing urgent left')+'</span></div>';
  h=h.replace(/(<div class="page-h hero">[\s\S]*?<\/p><\/div>)/,'$1'+pill);
  /* buttons: Boss Brief */
  h=h.replace('<a class="btn pri" href="#/quotes">','<button class="btn boss" data-act="boss">📋 Boss Brief</button><a class="btn pri" href="#/quotes">');
  const lim=AR.ui.qAll?q.length:6;
  let cc='<section class="card cc mt" id="cc"><div class="row cch"><h2>⚡ Urgent &amp; pending today '+AR.why('One prioritised list: open cancel windows, urgent renewals, overdue or due tasks, quotes sent over 5 days ago with no reply, quotes stuck in Licensing review over 3 days, and hot leads not touched for over 3 days. Sorted by value at stake. Done hides an item until tomorrow (tasks are marked done).')+'</h2><span class="chip '+(q.length?'u2':'ok')+'">'+q.length+' open</span><span class="sp"></span>'+(q.length>6?'<button class="btn sm ghost" data-act="qall">'+(AR.ui.qAll?'Show top 6':'Show all '+q.length)+'</button>':'')+'</div>';
  if(AR.notifSupported()&&!S.notif&&!S.notifHide&&AR.notifState()!=='denied')cc+='<div class="nbanner"><span>🔔 Get a morning reminder of urgent items, even in another tab.</span><button class="btn sm" data-act="notifon">Turn on reminders</button><button class="btn sm ghost" data-act="notifhide" aria-label="Dismiss">✕</button></div>';
  cc+=q.length?'<div class="qlist">'+q.slice(0,lim).map((x,ix)=>'<div class="qrow'+(x.pulse?' pulse':'')+'" data-qid="'+E(x.id)+'"><span class="qrank">'+(ix+1)+'</span><span class="qic">'+x.icon+'</span><div class="sp qmain"><div class="row" style="gap:6px"><b>'+E(x.title)+'</b><span class="chip '+x.tone+'">'+({window:'Cancel window',renewal:'Renewal',action:'Task',quote:'Quote',lead:'Lead'}[x.type])+'</span></div><div class="small">'+E(x.why)+'</div>'+(x.value?'<div class="small muted">'+M(x.value)+(x.type==='lead'?' estimated':' a year')+' at stake</div>':'')+'</div><div class="qacts"><button class="btn sm" data-act="precall" data-id="'+(x.leadId||x.custId||'')+'"'+((x.leadId||x.custId)?'':' disabled')+'>🎯 Pre-Call</button>'+(x.leadId||x.custId?calBtn('q:'+x.id):'')+'<button class="btn sm ok" data-act="qdone" data-id="'+E(x.id)+'">Done ✓</button>'+(x.leadId?'':x.quoteId?'<button class="btn sm ghost" data-act="qopenfrom" data-id="'+x.quoteId+'">Open</button>':x.custId?'<a class="btn sm ghost" href="#/customer/'+x.custId+'">Open</a>':'')+'</div></div>').join('')+'</div>':'<p class="muted mt2">🎉 All clear. Nothing urgent or pending today.</p>';
  cc+='</section>';
  /* blind spots */
  const bs=AR.blindSpots();
  let bd='<details class="card blind mt" id="blind"'+(AR.ui.blindOpen?' open':'')+'><summary><span>🕵️ <b>Blind-spot detector</b></span><span class="chip '+(bs.length?'u3':'ok')+'">'+bs.length+' flag'+(bs.length===1?'':'s')+'</span><span class="small muted hide-sm">Things reps usually miss</span><span class="sp"></span><span class="chev">▾</span></summary><div class="blist mt2">'+(bs.length?bs.map(b=>'<div class="brow"><span class="qic">'+b.icon+'</span><div class="sp"><b>'+E(b.title)+'</b><div class="small muted">'+E(b.detail)+'</div></div><div class="qacts">'+(b.custId?'<button class="btn sm" data-act="precall" data-id="'+b.custId+'">🎯 Pre-Call</button>'+(b.act==='quote'?'<button class="btn sm ghost" data-act="qopenfrom" data-id="'+b.ref+'">Open quote</button>':'<a class="btn sm ghost" href="#/customer/'+b.custId+'">Open</a>'):b.link?'<a class="btn sm ghost" href="'+b.link+'">Open pipeline</a>':'')+'<button class="btn sm ghost" data-act="bdismiss" data-id="'+E(b.id)+'" title="Hide this flag">✕</button></div></div>').join(''):'<p class="muted">No blind spots found. Nice work.</p>')+'</div></details>';
  /* place: after the hero header (before KPIs) */
  const he=h.indexOf('<div class="page-h hero">');let k=-1;
  if(he>=0){/* end of hero header: first '</div></div>' after the buttons row */}
  const anchor=h.search(/<a class="card hov" href="#\/import"|<div class="grid g6">|📞 Who to call today/);
  k=anchor;
  if(k>=0)h=h.slice(0,k)+cc+bd+h.slice(k);else h=h+cc+bd;
  return h;};
ACT.qall=()=>{AR.ui.qAll=!AR.ui.qAll;AR.render();};
ACT.qdone=t=>{const id=t.dataset.id;const row=t.closest('.qrow');
  if(id.startsWith('act|')){const a=AR.db.actions.find(x=>x.id===id.slice(4));if(a){a.done=true;a.doneOn=T();}}
  else AR.db.queueDone[id]=T();
  AR.save();
  const fin=()=>{AR.render();AR.celebrate('✓ Done. Nice work!');};
  if(row&&!RM()){row.classList.add('qgone');setTimeout(fin,260);}else fin();};
ACT.bdismiss=t=>{AR.db.blindDone[t.dataset.id]=T();AR.ui.blindOpen=true;AR.save();AR.render();AR.toast('Flag hidden');};
document.addEventListener('toggle',e=>{if(e.target&&e.target.id==='blind')AR.ui.blindOpen=e.target.open;},true);

/* ---------------- Boss Brief ---------------- */
AR.bossBrief=()=>{
  const t=T(),S=AR.db.settings,nm=S.userName||'Mel';
  const subs=AR.subs().map(s=>({s,i:AR.subInfo(s)}));
  const wonR=subs.filter(x=>x.s.term!=='P1M'&&x.i.days<0&&x.i.days>=-30);
  const wonOpp=AR.db.opps.filter(o=>o.stage==='Won'&&o.close&&AR.diffDays(t,o.close)<=30);
  const next30=subs.filter(x=>x.s.term!=='P1M'&&x.i.days>=0&&x.i.days<=30).sort((a,b)=>a.i.days-b.i.days);
  const pl=AR.pipeline(),open=AR.db.opps.filter(o=>!['Won','Lost'].includes(o.stage));
  const W={Lead:0.1,Qualified:0.3,Quoted:0.6};const weighted=open.reduce((a,o)=>a+(+o.value||0)*(W[o.stage]||0),0);
  const ups=AR.upsells();const top=ups.slice(0,4);
  const q=AR.queueAll(),bs=AR.blindSpots();
  const gq=AR.goneQuiet();
  const L=[];
  L.push('WEEKLY UPDATE: '+nm+' · '+AR.fmtDate(t));
  L.push('');
  L.push('1. RENEWALS');
  L.push('• Renewed or secured in the last 30 days: '+wonR.length+' subscription'+(wonR.length===1?'':'s')+' ('+M(wonR.reduce((a,x)=>a+x.i.annual,0))+' a year)');
  L.push('• Due in the next 30 days: '+next30.length+' ('+M(next30.reduce((a,x)=>a+x.i.annual,0))+' a year)');
  next30.slice(0,5).forEach(x=>L.push('   – '+AR.custName(x.s.custId).replace(' (sample)','')+': '+x.s.offer+', '+AR.fmtDate(x.s.end)+' ('+x.i.days+' days), '+M(x.i.annual)));
  L.push('');
  L.push('2. PIPELINE');
  L.push('• Open opportunities: '+open.length+', '+M(pl.slice(0,3).reduce((a,p)=>a+p.value,0)));
  L.push('• Weighted forecast: '+M(weighted)+' (Lead 10%, Qualified 30%, Quoted 60%)');
  L.push('• Won in the last 30 days: '+wonOpp.length+', '+M(wonOpp.reduce((a,o)=>a+(+o.value||0),0)));
  pl.slice(0,3).forEach(p=>L.push('   – '+p.stage+': '+p.n+' ('+M(p.value)+')'));
  L.push('');
  L.push('3. UPSELL OPPORTUNITIES SPOTTED');
  L.push('• '+ups.length+' ideas worth '+M(ups.reduce((a,u)=>a+u.monthly,0))+' a month in total');
  top.forEach(u=>L.push('   – '+AR.custName(u.custId).replace(' (sample)','')+': '+u.title+' ('+AR.KINDS[u.kind]+'), '+M(u.monthly)+'/mth'));
  if(!top.length)L.push('   – None right now');
  L.push('');
  L.push('4. RISKS AND BLIND SPOTS CAUGHT EARLY');
  const risks=q.filter(x=>['window','quote','lead'].includes(x.type));
  L.push('• Open urgent items: '+q.length+' · gone-quiet accounts and leads: '+gq.length+' · blind spots: '+bs.length);
  risks.slice(0,5).forEach(x=>L.push('   – '+x.title.replace(' (sample)','')+': '+x.why));
  bs.slice(0,4).forEach(b=>L.push('   – '+b.title+': '+b.detail.replace(' (sample)','')));
  if(!risks.length&&!bs.length)L.push('   – Nothing outstanding');
  L.push('');
  L.push('Prepared with Account Radar by Autoprod.');
  return L.join('\n');};
const briefHtml=()=>{const txt=AR.bossBrief();
  const secs=txt.split('\n\n');
  return '<div class="brief" id="brief"><div class="row"><img src="assets/logo-64.png" alt="" width="36" height="36" style="border-radius:9px"><div><h2>📋 Boss Brief</h2><div class="small muted">Weekly update for your manager · '+AR.fmtDate(T())+'</div></div></div>'+
  secs.map((s,ix)=>ix===0?'':'<div class="bsec">'+s.split('\n').map((l,j)=>j===0?'<h3>'+E(l.replace(/^\d\.\s/,''))+'</h3>':'<div class="small'+(l.startsWith('   ')?' ind':'')+'">'+E(l.trim())+'</div>').join('')+'</div>').join('')+
  '<pre id="briefTxt" hidden>'+E(txt)+'</pre></div>'+
  '<div class="row mt briefacts"><button class="btn pri" data-act="briefcopy">📋 Copy for Email / Teams</button><button class="btn" data-act="briefprint">🖨 Print / PDF</button><button class="btn" data-act="briefshare">⤴ Share</button><button class="btn ghost" data-act="close">Close</button></div>';};
ACT.boss=()=>AR.modal(briefHtml(),{wide:1,nofocus:1});
ACT.briefcopy=async()=>{await AR.copy(AR.bossBrief());AR.celebrate('✓ Boss Brief copied. Paste it into Email or Teams.');};
ACT.briefshare=async()=>{const txt=AR.bossBrief();if(navigator.share){try{await navigator.share({title:'Weekly update',text:txt});return;}catch(e){if(e&&e.name==='AbortError')return;}}await AR.copy(txt);AR.celebrate('✓ Sharing not available here, so the brief was copied.');};
ACT.briefprint=()=>{const b=$('#brief');if(!b)return;const pa=$('#printarea');pa.innerHTML='<div class="briefprint">'+b.innerHTML.replace(/<pre[\s\S]*?<\/pre>/,'')+'</div>';document.body.classList.add('pq');
  const done=()=>{document.body.classList.remove('pq');pa.innerHTML='';window.removeEventListener('afterprint',done);};window.addEventListener('afterprint',done);setTimeout(()=>window.print(),50);};
const an0=V.analytics;
V.analytics=function(){let h=an0.apply(this,arguments);return h.replace(/(<div class="page-h"><div><h1>Analytics<\/h1>[\s\S]*?<\/p><\/div>)/,'$1<button class="btn boss" data-act="boss">📋 Boss Brief</button>');};

/* ---------------- Pre-Call Card ---------------- */
ACT.precall=t=>{const id=t.dataset.id;const a=AR.acct(id);if(!a){AR.toast('Account not found');return;}
  AR.closeModal();const lead=AR.isLead(id);const quiet=AR.quietFor(id);
  let h='<div class="precall" id="precall"><div class="row pch"><span class="qic big">🎯</span><div class="sp"><h2 style="margin:0">'+E(a.name)+'</h2><div class="small muted">'+(lead?'Lead · ':'Client · ')+E(a.industry||'')+(a.size?' · '+a.size+' staff':'')+'</div></div>';
  if(lead)h+=AR.stageChip(a.stage);else{const hl=AR.health(id);h+='<span class="chip '+hl.cls+'">'+hl.label+' '+hl.score+'</span><span class="ring sm" style="--p:'+hl.score+';--c:var(--'+(hl.cls==='ok'?'ok':hl.cls)+')"><b>'+hl.score+'</b></span>';}
  h+='</div>';
  const ct=lead?(a.contact?{name:a.contact,role:a.role,email:a.email,phone:a.phone}:null):(a.contacts||[])[0];
  const cell=(l,v)=>'<div class="pcc"><div class="small muted">'+l+'</div><div>'+v+'</div></div>';
  h+='<div class="pcgrid mt2">';
  h+=cell('Key contact',ct?'<b>'+E(ct.name)+'</b>'+(ct.role?'<div class="small muted">'+E(ct.role)+'</div>':'')+(ct.phone?'<div class="small">'+E(ct.phone)+'</div>':''):'<span class="muted">None on file</span>');
  const ds=AR.daysSince(AR.lastContact(a));
  h+=cell('Last contact',ds==null?'never':AR.fmtDate(AR.lastContact(a))+' <span class="muted small">('+ds+'d ago)</span>'+(quiet?' <span class="chip u2">Gone quiet</span>':''));
  if(lead){h+=cell('Estimated value','<b>'+M(a.value)+'</b>');h+=cell('Next touch / target close',(a.nextTouch?AR.fmtDate(a.nextTouch):'—')+' / '+(a.close?AR.fmtDate(a.close):'—'));}
  else{const nx=AR.subs(id).map(s=>({s,i:AR.subInfo(s)})).filter(x=>x.i.days>=-30).sort((x,y)=>x.i.days-y.i.days)[0];
    const win=AR.subs(id).map(s=>AR.subInfo(s)).find(i=>i.win);
    h+=cell('Next renewal',nx?'<b>'+AR.fmtDate(nx.s.end)+'</b> '+AR.chipDays(nx.i)+'<div class="small muted">'+E(nx.s.offer)+' · '+M(nx.i.annual)+'/yr</div>':'<span class="muted">None</span>');
    h+=cell('Cancel window',win?AR.chipWin(win):'<span class="muted">Not open</span>');
    const oq=AR.db.quotes.filter(q=>q.custId===id&&!['Won','Lost'].includes(q.status));
    h+=cell('Open quotes',oq.length?oq.map(q=>'<div><b>'+E(q.ref)+'</b> <span class="chip info">'+E(q.status)+'</span> '+M(AR.quoteTotals(q).sell)+'</div>').join(''):'<span class="muted">None</span>');
    const up=AR.upsells().filter(u=>u.custId===id)[0];
    h+=cell('Best upsell angle',up?'<b>'+E(up.title)+'</b><div class="small muted">'+M(up.monthly)+'/mth · '+up.fit+' fit</div>':'<span class="muted">None spotted</span>');}
  h+='</div>';
  const acts=AR.db.actions.filter(x=>x.custId===id&&!x.done).sort((x,y)=>(x.due||'9')<(y.due||'9')?-1:1);
  const lastNote=AR.db.notes.filter(n=>n.custId===id).sort((x,y)=>x.date<y.date?1:-1)[0];
  h+='<div class="pcsec"><h3>📝 Last meeting promises / open actions</h3>'+(lastNote&&lastNote.summary?'<div class="small muted">'+E(lastNote.summary[0]||'')+' ('+AR.fmtDate(lastNote.date)+')</div>':'')+(acts.length?'<ul class="pcl">'+acts.slice(0,4).map(x=>'<li>'+E(x.text)+(x.due?' <span class="muted small">· due '+AR.fmtDate(x.due)+'</span>':'')+(x.due&&x.due<T()?' <span class="chip u1">overdue</span>':'')+'</li>').join('')+'</ul>':(lead&&a.notes?'<div class="small">'+E(a.notes)+'</div>':'<div class="small muted">No open actions.</div>'))+'</div>';
  const flags=[];
  if(quiet)flags.push(quiet.why);
  if(!lead){const hl=AR.health(id);hl.reasons.filter(r=>r.pts<0).forEach(r=>flags.push(r.text));if((a.contacts||[]).length<=1)flags.push('Single-contact account: build a second contact.');if(a.creditRisk)flags.push('Credit risk: payments have been late.');if(a.tender)flags.push('Tender '+a.tender.ref+' deadline '+AR.fmtDate(a.tender.deadline)+'.');}
  else if(a.notes){}
  AR.blindSpots().filter(b=>b.custId===id).forEach(b=>{if(!flags.includes(b.title))flags.push(b.title);});
  h+='<div class="pcsec"><h3>🚩 Red flags / blind spots</h3>'+(flags.length?'<ul class="pcl">'+flags.slice(0,5).map(f=>'<li>'+E(f)+'</li>').join('')+'</ul>':'<div class="small muted">None. Good shape.</div>')+'</div>';
  h+='<div class="row mt pcacts">'+(lead?'<button class="btn pri" data-act="leadlog" data-id="'+id+'">📝 Log quick note</button>':'<button class="btn pri" data-act="logcall" data-id="'+id+'">📝 Log quick note</button>')+calBtn('acct:'+id,'Set Calendar Alert',false)+(lead?'<button class="btn" data-act="leadedit" data-id="'+id+'">Edit lead</button><button class="btn ok" data-act="leadconvert" data-id="'+id+'">Convert Lead → Client</button>':'<a class="btn" href="#/customer/'+id+'" data-act="close">Open full profile</a>')+'<button class="btn ghost" data-act="close">Close</button></div></div>';
  AR.modal(h,{wide:1,nofocus:1});};
const pcBtn=id=>'<button class="btn sm" data-act="precall" data-id="'+id+'">🎯 Pre-Call</button>';

/* ---------------- Leads + Clients hub (Customers tab) ---------------- */
AR.ui.cust.seg=AR.ui.cust.seg||'all';
V.customers=()=>{
  const seg=AR.ui.cust.seg,q=AR.ui.cust.q.trim().toLowerCase();
  const quiet=AR.goneQuiet();const qIds=new Set(quiet.map(g=>g.kind==='quote'?g.custId:g.id));
  let cl=AR.db.customers.filter(c=>!q||(c.name+' '+c.industry+' '+c.domain).toLowerCase().includes(q)).map(c=>({c,h:AR.health(c.id),m:AR.custMonthly(c.id)}));
  cl.sort((a,b)=>a.h.score-b.h.score);
  let ld=AR.LEADS().filter(l=>!q||(l.name+' '+(l.industry||'')+' '+(l.contact||'')).toLowerCase().includes(q));
  const nQ=[...AR.db.customers,...AR.LEADS()].filter(x=>qIds.has(x.id)).length;
  if(seg==='quiet'){cl=cl.filter(x=>qIds.has(x.c.id));ld=ld.filter(l=>qIds.has(l.id));}
  const showC=seg!=='leads',showL=seg!=='clients';
  const pill=(k,l,n)=>'<button class="tab'+(seg===k?' on':'')+'" data-act="custseg" data-k="'+k+'" role="tab" aria-selected="'+(seg===k)+'">'+l+' <small>'+n+'</small></button>';
  let h='<div class="page-h"><div><h1>Customers</h1><p>'+AR.db.customers.length+' clients and '+AR.LEADS().length+' leads in one hub. Clients sorted with the most at-risk first.</p></div><div class="row"><button class="btn pri" data-act="addlead" >+ Add Lead / Client</button></div></div>'+
   '<div class="filters hubf"><div class="tabs seg" role="tablist" aria-label="Show">'+pill('all','All',AR.db.customers.length+AR.LEADS().length)+pill('clients','Clients',AR.db.customers.length)+pill('leads','Leads',AR.LEADS().length)+pill('quiet','😴 Gone quiet',nQ)+'</div><input type="search" placeholder="Search clients and leads" value="'+E(AR.ui.cust.q)+'" data-on="custq" aria-label="Search customers"></div>';
  if(showL&&ld.length){h+='<h2 class="hubh">🎯 Leads</h2><div class="grid g3">'+ld.map(l=>{const ds=AR.daysSince(l.lastContact),qt=quiet.find(g=>g.kind==='lead'&&g.id===l.id),od=l.nextTouch&&l.nextTouch<T();
    return '<div class="card hov lead" data-lead="'+l.id+'"><div class="row"><b>'+E(l.name)+'</b><span class="sp"></span>'+AR.stageChip(l.stage)+'</div><div class="small muted">'+E(l.industry||'')+(l.contact?' · '+E(l.contact):'')+'</div>'+(qt?'<div class="mt2"><span class="chip u2" title="'+E(qt.why)+'">😴 Gone quiet · '+qt.days+'d</span></div>':'')+
    '<div class="grid g2 mt2" style="gap:6px"><div><div class="small muted">Estimated value</div><b>'+M(l.value)+'</b></div><div><div class="small muted">Next touch</div><b'+(od?' style="color:var(--u1)"':'')+'>'+(l.nextTouch?AR.fmtDate(l.nextTouch):'—')+'</b></div><div><div class="small muted">Last contact</div><b>'+(ds==null?'never':ds+'d ago')+'</b></div><div><div class="small muted">Target close</div><b>'+(l.close?AR.fmtDate(l.close):'—')+'</b></div></div>'+
    '<div class="row mt2 cardacts">'+pcBtn(l.id)+calBtn('acct:'+l.id)+'<button class="btn sm" data-act="leadlog" data-id="'+l.id+'">📝 Log</button><button class="btn sm ghost" data-act="leadedit" data-id="'+l.id+'">Edit</button><button class="btn sm ok" data-act="leadconvert" data-id="'+l.id+'">Convert → Client</button></div></div>';}).join('')+'</div>';}
  if(showL&&!ld.length&&seg==='leads')h+='<div class="card muted">No leads yet. Tap <b>+ Add Lead / Client</b> to add one.</div>';
  if(showC){if(showL&&ld.length)h+='<h2 class="hubh mt">👥 Clients</h2>';
    h+='<div class="grid g3">'+(cl.length?cl.map(x=>{const c=x.c,subs=AR.subs(c.id).map(s=>AR.subInfo(s)).filter(i=>i.bucket!=='ended').sort((a,b)=>a.days-b.days),ds=AR.daysSince(AR.lastContact(c)),u=AR.utilisation(c.id),qt=quiet.find(g=>g.id===c.id&&g.kind==='client'),qq=quiet.find(g=>g.custId===c.id&&g.kind==='quote');
    return '<div class="card hov cli"><div class="row"><a href="#/customer/'+c.id+'"><b>'+E(c.name)+'</b></a><span class="sp"></span><span class="chip '+x.h.cls+'">'+x.h.label+' '+x.h.score+'</span></div><div class="small muted">'+E(c.industry)+(c.size?' · '+c.size+' staff':'')+'</div>'+((qt||qq)?'<div class="row mt2" style="gap:4px">'+(qt?'<span class="chip u2" title="'+E(qt.why)+'">😴 Gone quiet · '+(qt.days==null?'?':qt.days)+'d</span>':'')+(qq?'<span class="chip u3" title="'+E(qq.why)+'">🧾 Quote quiet · '+qq.days+'d</span>':'')+'</div>':'')+
    '<div class="hbar mt2" title="Health '+x.h.score+'/100"><i class="'+x.h.cls+'" style="width:'+x.h.score+'%"></i></div>'+
    '<div class="grid g2 mt2" style="gap:6px"><div><div class="small muted">Monthly spend</div><b>'+M(x.m)+'</b></div><div><div class="small muted">Next renewal</div><b>'+(subs[0]?subs[0].days+' days':'—')+'</b></div><div><div class="small muted">Seat use</div><b>'+(u==null?'—':AR.pct(u))+'</b></div><div><div class="small muted">Last contact</div><b>'+(ds==null?'never':ds+'d ago')+'</b></div></div>'+
    '<div class="row mt2 cardacts">'+pcBtn(c.id)+calBtn('acct:'+c.id)+'<a class="btn sm ghost" href="#/customer/'+c.id+'">Open</a></div></div>';}).join(''):'<div class="card muted">No clients match.</div>')+'</div>';}
  return h;};
ACT.custseg=t=>{AR.ui.cust.seg=t.dataset.k;AR.render();};
ACT.addlead=()=>{AR.modal('<h2>Add a lead or client</h2><p class="muted small">A lead is a prospect you are still working on. A client already buys from you.</p><div class="grid g2 mt"><button class="btn pri" data-act="leadedit" data-id="new">🎯 New lead</button><button class="btn" data-act="custedit" data-id="new">👥 New client</button></div><div class="row mt"><button class="btn ghost" data-act="close">Cancel</button></div>',{nofocus:1});};
const leadForm=l=>{const isNew=!l;l=l||{name:'',industry:'',size:'',stage:'New',value:'',contact:'',role:'',email:'',phone:'',nextTouch:AR.addDays(T(),3),close:'',notes:'',lastContact:''};
  return '<h2>'+(isNew?'Add lead':'Edit lead')+'</h2><form data-submit="leadsave" data-id="'+(isNew?'':l.id)+'" class="grid g2 mt"><label class="f">Company<input name="name" value="'+E(l.name)+'" required></label><label class="f">Industry<input name="industry" value="'+E(l.industry)+'"></label>'+
  '<label class="f">Stage<select name="stage">'+AR.STAGES_LEAD.map(s=>'<option'+(l.stage===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label><label class="f">Estimated value (a year)<input name="value" type="number" min="0" step="1" value="'+E(l.value)+'"></label>'+
  '<label class="f">Contact name<input name="contact" value="'+E(l.contact)+'"></label><label class="f">Role<input name="role" value="'+E(l.role)+'"></label><label class="f">Email<input name="email" type="email" value="'+E(l.email)+'"></label><label class="f">Phone<input name="phone" value="'+E(l.phone)+'"></label>'+
  '<label class="f">Next touch<input name="nextTouch" type="date" value="'+E(l.nextTouch)+'"></label><label class="f">Target close<input name="close" type="date" value="'+E(l.close)+'"></label>'+
  '<label class="f" style="grid-column:1/-1">Notes<textarea name="notes" style="min-height:60px">'+E(l.notes)+'</textarea></label><div class="err" id="leaderr" style="grid-column:1/-1"></div>'+
  '<div class="row" style="grid-column:1/-1"><button class="btn pri" type="submit">Save lead</button><button class="btn ghost" type="button" data-act="close">Cancel</button>'+(isNew?'':'<span class="sp"></span><button class="btn danger" type="button" data-act="leaddel" data-id="'+l.id+'">Delete lead</button>')+'</div></form>';};
ACT.leadedit=t=>{AR.modal(leadForm(t.dataset.id==='new'?null:AR.lead(t.dataset.id)),{wide:1});};
ACT.leadsave=t=>{const f=Object.fromEntries(new FormData(t).entries());if(!f.name.trim()){$('#leaderr').textContent='Company name is required.';return;}
  const d={name:f.name.trim(),industry:f.industry||'Not set',stage:f.stage,value:+f.value||0,contact:f.contact,role:f.role,email:f.email,phone:f.phone,nextTouch:f.nextTouch,close:f.close,notes:f.notes};
  if(t.dataset.id)Object.assign(AR.lead(t.dataset.id),d);else AR.db.leads.push(Object.assign({id:AR.uid('l'),lastContact:'',activity:[]},d));
  AR.save();AR.closeModal();AR.toast('Lead saved');AR.ui.cust.seg=AR.ui.cust.seg==='clients'?'all':AR.ui.cust.seg;if(AR.route().name!=='customers')AR.go('customers');else AR.render();};
ACT.leaddel=t=>{if(!confirm('Delete this lead?'))return;AR.db.leads=AR.LEADS().filter(l=>l.id!==t.dataset.id);AR.save();AR.closeModal();AR.toast('Lead deleted');AR.render();};
ACT.leadlog=t=>{const l=AR.lead(t.dataset.id);AR.modal('<h2>Log activity: '+E(l.name)+'</h2><form data-submit="leadlogsave" data-id="'+l.id+'" class="grid mt"><div class="grid g2"><label class="f">Type<select name="type"><option>call</option><option>meeting</option><option>email</option><option>note</option></select></label><label class="f">Next touch<input type="date" name="nextTouch" value="'+E(l.nextTouch||AR.addDays(T(),3))+'"></label></div><label class="f">Stage<select name="stage">'+AR.STAGES_LEAD.map(s=>'<option'+(l.stage===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label><label class="f">What happened (optional)<textarea name="text" placeholder="Short summary"></textarea></label><div class="row"><button class="btn pri" type="submit">Save</button><button class="btn ghost" type="button" data-act="close">Cancel</button></div><p class="muted small">Sets last contact to today. Nothing is sent to anyone.</p></form>');};
ACT.leadlogsave=t=>{const l=AR.lead(t.dataset.id),f=new FormData(t);l.lastContact=T();l.stage=f.get('stage')||l.stage;if(f.get('nextTouch'))l.nextTouch=f.get('nextTouch');l.activity=l.activity||[];l.activity.unshift({id:AR.uid('a'),date:T(),type:f.get('type'),text:f.get('text')||''});AR.save();AR.closeModal();AR.celebrate('✓ Lead updated');AR.render();};
ACT.leadconvert=t=>{const l=AR.lead(t.dataset.id);if(!l)return;if(!confirm('Convert '+l.name+' into a client?'))return;
  const c={id:AR.uid('c'),name:l.name,industry:l.industry||'Not set',size:+l.size||0,domain:'',tenant:'',tenantId:'',notes:l.notes||'',contacts:l.contact?[{id:AR.uid('p'),name:l.contact,role:l.role||'',email:l.email||'',phone:l.phone||''}]:[],lastContact:l.lastContact||T(),activity:(l.activity||[]).concat([{id:AR.uid('a'),date:T(),type:'note',text:'Converted from lead ('+(l.stage||'')+').'}])};
  if(l.isSample)c.isSample=true;
  AR.db.customers.push(c);AR.db.leads=AR.LEADS().filter(x=>x.id!==l.id);
  if(+l.value>0)AR.db.opps.push({id:AR.uid('o'),custId:c.id,name:'New logo: '+l.name.replace(' (sample)',''),stage:'Won',value:+l.value,close:T(),kind:'new',quoteId:'',notes:'Converted from lead.',isSample:!!l.isSample});
  AR.save();AR.closeModal();AR.celebrate('🎉 '+l.name.replace(' (sample)','')+' is now a client');location.hash='#/customer/'+c.id;AR.render();};

/* ---------------- customer detail: Pre-Call + calendar ---------------- */
const cd0=V.customer;
V.customer=function(id){let h=cd0.apply(this,arguments);if(!AR.cust(id))return h;
  return h.replace('<button class="btn pri" data-act="logcall" data-id="'+id+'">','<button class="btn" data-act="precall" data-id="'+id+'">🎯 Pre-Call</button>'+calBtn('acct:'+id,'Calendar alert',false)+'<button class="btn pri" data-act="logcall" data-id="'+id+'">');};

/* ---------------- after render: calendar buttons, motion ---------------- */
const addAfter=(el,html)=>{if(!el||el.parentElement.querySelector('.cal[data-key]')&&false)return;el.insertAdjacentHTML('afterend',' '+html);};
AR.decorate=()=>{
  const r=AR.route();
  if(r.name==='renewals'){document.querySelectorAll('#view button[data-act=subedit][data-id]').forEach(b=>{const id=b.dataset.id;if(id==='new'||b.parentElement.querySelector('.cal'))return;b.insertAdjacentHTML('afterend',' '+calBtn('sub:'+id,'',true).replace('📅 Calendar','📅')+' '+pcBtn(AR.db.subs.find(s=>s.id===id)?AR.db.subs.find(s=>s.id===id).custId:''));});}
  if(r.name==='quotes'){document.querySelectorAll('#view button[data-act=qopen]').forEach(b=>{if(b.parentElement.querySelector('.cal'))return;b.insertAdjacentHTML('afterend',' '+calBtn('quote:'+b.dataset.id,'',true).replace('📅 Calendar','📅'));});}
  if(r.name==='home'){document.querySelectorAll('#view .prio button[data-act=logcall]').forEach(b=>{if(b.parentElement.querySelector('[data-act=precall]'))return;b.insertAdjacentHTML('beforebegin',pcBtn(b.dataset.id)+' ');});}
};
/* KPI roll-up */
const NUM=/(-?[\d][\d,]*(?:\.\d+)?)/;
AR.rollup=()=>{if(RM())return;document.querySelectorAll('#view .kpi .v').forEach(el=>{
  if(el.dataset.rolled)return;const txt=el.textContent;if(/\d{2}\/\d{2}\/\d{4}/.test(txt)||/never/i.test(txt))return;const m=txt.match(NUM);if(!m)return;
  const target=parseFloat(m[1].replace(/,/g,''));if(!isFinite(target)||target===0)return;const dec=(m[1].split('.')[1]||'').length;const grouped=m[1].includes(',');
  el.dataset.rolled='1';const st=performance.now(),dur=450;
  const fmt=v=>{let s=v.toFixed(dec);if(grouped){const p=s.split('.');p[0]=p[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');s=p.join('.');}return txt.replace(m[1],s);};
  const step=now=>{if(!el.isConnected)return;const p=Math.min(1,(now-st)/dur),e=1-Math.pow(1-p,3);el.textContent=p<1?fmt(target*e):txt;if(p<1)requestAnimationFrame(step);};
  requestAnimationFrame(step);});};
/* staggered entrance + scroll reveal + shimmer: only on route change */
let lastHash=null;
AR.motion=()=>{const changed=lastHash!==location.hash;lastHash=location.hash;const v=$('#view');if(!v)return;
  if(!changed||RM())return;
  v.classList.remove('enter');void v.offsetWidth;v.classList.add('enter');
  [...v.children].forEach((c,i)=>{c.style.setProperty('--i',Math.min(i,10));});
  const shim=$('#shim');if(shim){shim.classList.remove('on');void shim.offsetWidth;shim.classList.add('on');}
  if('IntersectionObserver' in window){const io=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('seen');io.unobserve(e.target);}});},{rootMargin:'0px 0px -6% 0px'});
    [...v.children].slice(3).forEach(c=>{c.classList.add('reveal');io.observe(c);});
    setTimeout(()=>v.querySelectorAll('.reveal:not(.seen)').forEach(c=>{const r=c.getBoundingClientRect();if(r.top<innerHeight)c.classList.add('seen');}),900);
    setTimeout(()=>v.querySelectorAll('.reveal').forEach(c=>c.classList.add('seen')),2500);}
};
/* scroll progress + sticky glass header */
const prog=document.createElement('div');prog.id='sprog';document.body.appendChild(prog);
const shim=document.createElement('div');shim.id='shim';document.body.appendChild(shim);
let ticking=false;
const onScroll=()=>{if(ticking)return;ticking=true;requestAnimationFrame(()=>{ticking=false;const d=document.documentElement,max=d.scrollHeight-innerHeight;prog.style.transform='scaleX('+(max>0?Math.min(1,scrollY/max):0)+')';document.body.classList.toggle('scrolled',scrollY>8);});};
window.addEventListener('scroll',onScroll,{passive:true});
const r1=AR.render;
AR.render=function(){r1.apply(this,arguments);try{AR.decorate();AR.motion();AR.rollup();onScroll();}catch(e){console.error(e);}};

/* ---------------- Settings: reminders ---------------- */
const st0=V.settings;
V.settings=function(){let h=st0.apply(this,arguments);const S=AR.db.settings,st=AR.notifState();
  const stateTxt={unsupported:'Not supported in this browser. Use Calendar alerts (.ics) instead.',denied:'Blocked for this site in your browser settings.',granted:S.notif?'On':'Allowed, but switched off',default:'Off'}[st];
  const card='<div class="card mt" id="notifcard"><h2>🔔 Notification reminders</h2><p class="small muted">Optional. Shows one browser alert a day with your urgent items while the app is open or in a background tab. Calendar alerts (.ics) work even when the browser is closed.</p><div class="row mt2"><span class="chip '+(st==='granted'&&S.notif?'ok':'end')+'">'+E(stateTxt)+'</span>'+(st==='unsupported'||st==='denied'?'':S.notif?'<button class="btn sm" data-act="notifoff">Turn off</button>':'<button class="btn sm pri" data-act="notifon">Turn on reminders</button>')+(st==='granted'&&S.notif?'<button class="btn sm" data-act="notiftest">Send test alert</button>':'')+'</div></div>';
  return h+card;};

/* ---------------- guide ---------------- */
AR.GUIDE+="\n\n## New in v1.0.3\n- **Urgent & pending today** (top of Home): one list of cancel windows, urgent renewals, overdue tasks, quiet quotes and quiet hot leads, biggest value first. Tap **Done ✓** to tick one off.\n- **Boss Brief**: tap it on Home or Analytics for a weekly update for your manager. **Copy for Email / Teams** puts it on your clipboard.\n- **Leads and clients together**: on Customers, switch between **All**, **Clients**, **Leads** and **Gone quiet**. **+ Add Lead / Client** adds either. When a lead says yes, tap **Convert → Client**.\n- **Pre-Call**: one screen before a call with the contact, next renewal, open quotes, best upsell, open promises and red flags.\n- **Calendar alerts**: tap 📅 to save a calendar file with reminders 1 day and 1 hour before. Optional browser reminders are in Settings.\n- **Blind-spot detector**: a strip on Home that flags quotes stuck in Licensing review, renewals with no recent call, single-contact accounts and vendor quarter-end.\n";

setTimeout(()=>{try{AR.dailyNotify();}catch(e){}},1500);
})();
