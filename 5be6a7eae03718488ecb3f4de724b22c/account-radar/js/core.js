/*! Account Radar by Autoprod v1.0.0. © 2026 Autoprod. All rights reserved. Not for resale or redistribution. */
(function(){
'use strict';
const AR=window.AR={VERSION:'1.0.4',BUILD:'25/12/2026'};
const tzf=()=>(AR.db&&AR.db.settings&&AR.db.settings.tz)||'Asia/Manila';
const pad=n=>String(n).padStart(2,'0');
AR.esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
AR.uid=p=>p+Math.random().toString(36).slice(2,9);
AR.sydneyNow=()=>{const o={};new Intl.DateTimeFormat('en-CA',{timeZone:tzf(),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date()).forEach(x=>o[x.type]=x.value);return{date:o.year+'-'+o.month+'-'+o.day,h:(+o.hour)%24,m:+o.minute};};
AR.today=()=>AR.sydneyNow().date;
const utc=s=>{const a=s.split('-').map(Number);return Date.UTC(a[0],a[1]-1,a[2]);};
AR.diffDays=(a,b)=>Math.round((utc(a)-utc(b))/864e5);
AR.addDays=(s,n)=>new Date(utc(s)+n*864e5).toISOString().slice(0,10);
AR.addMonths=(s,n)=>{const a=s.split('-').map(Number);const t=new Date(Date.UTC(a[0],a[1]-1+n,1));const last=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate();t.setUTCDate(Math.min(a[2],last));return t.toISOString().slice(0,10);};
AR.maxDate=(a,b)=>a>b?a:b;
AR.fmtDate=s=>s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):'—';
AR.fmtStamp=ts=>ts?new Date(ts).toLocaleString('en-AU',{timeZone:tzf(),day:'2-digit',month:'2-digit',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true})+' '+AR.tzLabel():'never';
AR.monthLabel=k=>['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+k.slice(5,7)-1]+' '+k.slice(2,4);
AR.money=(n,dp=0)=>{const cur=(AR.db&&AR.db.settings&&AR.db.settings.currency)||'PHP';return new Intl.NumberFormat(cur==='PHP'?'en-PH':'en-AU',{style:'currency',currency:cur,minimumFractionDigits:dp,maximumFractionDigits:dp}).format(n||0);};
AR.tzLabel=()=>tzf()==='Australia/Sydney'?'Sydney time':tzf()==='Asia/Manila'?'Manila time':tzf();
AR.zonedMs=(d,h)=>{const a=d.split('-').map(Number),base=Date.UTC(a[0],a[1]-1,a[2],h||0);const o={};new Intl.DateTimeFormat('en-US',{timeZone:tzf(),hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'}).formatToParts(new Date(base)).forEach(x=>o[x.type]=x.value);return base-(Date.UTC(+o.year,+o.month-1,+o.day,+o.hour,+o.minute,+o.second)-base);};
AR.pct=(n,dp=0)=>(n*100).toFixed(dp)+'%';
AR.round2=n=>Math.round((n+Number.EPSILON)*100)/100;
AR.termMonths=t=>({P1M:1,P1Y:12,P3Y:36})[t]||12;
AR.termLabel=t=>({P1M:'Monthly',P1Y:'Annual',P3Y:'3-year'})[t]||t;
AR.BILLING=['Monthly','Annual','Triennial','OneTime'];

/* ---------- defaults ---------- */
AR.defaults=()=>({
  thresholds:[30,60,90],defaultMargin:15,minMargin:8,staleDays:30,gst:12,taxLabel:'VAT',currency:'PHP',tz:'Asia/Manila',userName:'Mel',
  weights:{cancel:30,renewal:25,upsell:15,overdue:10,stale:10,review:10},upsellCapMonthly:120000,targets:{monthly:2000000,quarterly:6000000,newLogos:3},copilot:{promoEnd:'2026-12-31',promoNote:'Copilot promo pricing (check the current offer in Partner Center)'},creditMonthlyMin:0,priceChanges:[{sku:'M365-BB',pct:16,from:'2026-07-01',note:'July 2026 Microsoft 365 price update'},{sku:'M365-BS',pct:12,from:'2026-07-01',note:'July 2026 Microsoft 365 price update'},{sku:'M365-E3',pct:8,from:'2026-07-01',note:'July 2026 Microsoft 365 price update'},{sku:'M365-E5',pct:5,from:'2026-07-01',note:'July 2026 Microsoft 365 price update'}],agreements:AR.AGREEMENTS(),
  upsell:{copilotPct:25,copilotMinSeats:10,unusedMinSeats:3,unusedMinPct:10},
  brand:{name:'First Datacorp',abn:'ABN 00 000 000 000 (sample)',email:'accounts@example.invalid',phone:'1300 000 000',color:'#ff6a1a',logo:'',validDays:30,
    terms:'Prices are shown excluding tax unless stated. Microsoft 365 and Azure subscriptions are New Commerce Experience (NCE) commitments: seat quantities can only be reduced, and subscriptions cancelled, within 7 days (168 hours) of purchase or renewal. After that window the commitment runs to the end of the term. Monthly-term subscriptions renew each month; annual and 3-year terms renew at term end unless auto-renew is turned off before the end date. Prices are subject to change with Microsoft pricing and exchange rates. Payment terms: 14 days from invoice.'},
  widgets:{targets:true,flags:true,c_copilot:true,c_activity:true,prio:true,kpis:true,windows:true,buckets:true,pipe:true,actions:true,c_summary:true,c_contacts:true,c_subs:true,c_upsell:true,c_quotes:true,c_opps:true,c_actions:true,c_timeline:true},
  theme:'auto'
});
AR.PRICES=()=>[
 {sku:'M365-BB',name:'Microsoft 365 Business Basic',vendor:'Microsoft',family:'M365',cost:318,sell:360,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'M365-BS',name:'Microsoft 365 Business Standard',vendor:'Microsoft',family:'M365',cost:690,sell:780,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'M365-BP',name:'Microsoft 365 Business Premium',vendor:'Microsoft',family:'M365',cost:1230,sell:1380,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'M365-E3',name:'Microsoft 365 E3',vendor:'Microsoft',family:'M365',cost:1950,sell:2150,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'M365-E5',name:'Microsoft 365 E5',vendor:'Microsoft',family:'M365',cost:3300,sell:3650,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'M365-CPL',name:'Copilot for Microsoft 365',vendor:'Microsoft',family:'M365',cost:1600,sell:1780,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'MDB',name:'Microsoft Defender for Business',vendor:'Microsoft',family:'M365',cost:195,sell:220,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'EID-P1',name:'Microsoft Entra ID P1',vendor:'Microsoft',family:'M365',cost:370,sell:420,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'EID-P2',name:'Microsoft Entra ID P2',vendor:'Microsoft',family:'M365',cost:550,sell:620,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'INTUNE-P1',name:'Microsoft Intune Plan 1',vendor:'Microsoft',family:'M365',cost:450,sell:510,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'PURVIEW',name:'Microsoft Purview (E5 Compliance add-on)',vendor:'Microsoft',family:'M365',cost:710,sell:800,per:'user/mth',rec:true,agr:'csp_nce'},
 {sku:'AZ-PAYG',name:'Azure plan - monthly consumption (1-peso units)',vendor:'Microsoft',family:'Azure',cost:0.93,sell:1,per:'peso of usage',rec:true,agr:'azure_payg'},
 {sku:'AZ-RI-1Y',name:'Azure Reservation D4s v5 VM - 1 year',vendor:'Microsoft',family:'Azure',cost:5550,sell:5900,per:'instance/mth',rec:true,agr:'azure_ri'},
 {sku:'AZ-RI-3Y',name:'Azure Reservation D4s v5 VM - 3 years',vendor:'Microsoft',family:'Azure',cost:3700,sell:3900,per:'instance/mth',rec:true,agr:'azure_ri'},
 {sku:'ADOBE-CC',name:'Adobe Creative Cloud All Apps (VIP)',vendor:'Adobe',family:'Other',cost:2950,sell:3300,per:'user/mth',rec:true,agr:'adobe_vip'},
 {sku:'ADOBE-ACR',name:'Adobe Acrobat Pro (VIP)',vendor:'Adobe',family:'Other',cost:840,sell:950,per:'user/mth',rec:true,agr:'adobe_vip'},
 {sku:'ACAD',name:'Autodesk AutoCAD (annual subscription)',vendor:'Autodesk',family:'Other',cost:8700,sell:9600,per:'user/mth',rec:true,agr:'autodesk'},
 {sku:'CP-HARM',name:'Check Point Harmony Endpoint',vendor:'Check Point',family:'Other',cost:310,sell:380,per:'endpoint/mth',rec:true,agr:'security'},
 {sku:'ZS-ZIA',name:'Zscaler Internet Access',vendor:'Zscaler',family:'Other',cost:470,sell:560,per:'user/mth',rec:true,agr:'security'},
 {sku:'SVC-MS',name:'Managed services (per user)',vendor:'FDC Services',family:'Service',cost:600,sell:950,per:'user/mth',rec:true,agr:'managed'},
 {sku:'SVC-SOC',name:'Managed SOC (per endpoint)',vendor:'FDC Services',family:'Service',cost:850,sell:1350,per:'endpoint/mth',rec:true,agr:'managed'},
 {sku:'SVC-DR',name:'Disaster Recovery as a Service (per server)',vendor:'FDC Services',family:'Service',cost:5600,sell:8500,per:'server/mth',rec:true,agr:'managed'},
 {sku:'SVC-ONB',name:'Onboarding and migration (hourly)',vendor:'FDC Services',family:'Service',cost:2000,sell:3200,per:'hour',rec:false,agr:'managed'},
 {sku:'HW-LAT',name:'Dell Latitude business laptop (one-off)',vendor:'Dell',family:'Hardware',cost:52500,sell:58000,per:'unit',rec:false,agr:'warranty'},
 {sku:'HW-WARR',name:'3-year onsite warranty, Dell or HP (one-off)',vendor:'Dell',family:'Hardware',cost:5400,sell:6500,per:'unit',rec:false,agr:'warranty'}
];
/* ---------- store ---------- */
AR.KEY='accountRadar.v1';
let mem=null;
AR.load=()=>{try{const s=JSON.parse(localStorage.getItem(AR.KEY));if(s&&s.v===1)return s;}catch(e){}return mem;};
AR.save=()=>{AR.snapshot();AR.db.updated=Date.now();try{localStorage.setItem(AR.KEY,JSON.stringify(AR.db));}catch(e){mem=AR.db;AR.toast&&AR.toast('Browser storage is full or blocked: changes are kept for this session only.');}};
AR.init=()=>{AR.db=AR.load();if(!AR.db){AR.db=AR.seed();AR.save();}
  const d=AR.defaults();AR.db.settings=Object.assign(d,AR.db.settings);['brand','weights','widgets','upsell','targets','copilot'].forEach(k=>AR.db.settings[k]=Object.assign(d[k],AR.db.settings[k]||{}));if(AR.db.settings.brand.terms)AR.db.settings.brand.terms=String(AR.db.settings.brand.terms).replace(/\s*\(VAT\/GST\)/g,'');};
AR.reset=()=>{AR.db=AR.seed();AR.save();};
AR.snapshot=()=>{const k=AR.today().slice(0,7);const s=AR.db.snap=AR.db.snap||{};s[k]={};AR.db.customers.forEach(c=>s[k][c.id]=AR.round2(AR.custMonthly(c.id)));};

/* ---------- lookups ---------- */
AR.cust=id=>AR.db.customers.find(c=>c.id===id);
AR.custName=id=>{const c=AR.cust(id);return c?c.name:'(unknown)';};
AR.sku=k=>AR.db.prices.find(p=>p.sku===k);
AR.unit=s=>s.unit!=null&&s.unit!==''?+s.unit:(AR.sku(s.sku)?AR.sku(s.sku).sell:0);
AR.isActive=s=>s.status==='Active'||s.status==='Suspended';
AR.subs=cid=>AR.db.subs.filter(s=>(!cid||s.custId===cid)&&AR.isActive(s));
AR.custMonthly=cid=>AR.subs(cid).reduce((a,s)=>a+AR.unit(s)*s.qty,0);
AR.isLicence=s=>{const k=AR.sku(s.sku);return !k||k.family==='M365';};
AR.utilisation=cid=>{let q=0,a=0;AR.subs(cid).forEach(s=>{if(s.assigned!=null&&AR.isLicence(s)){q+=s.qty;a+=Math.min(s.assigned,s.qty);}});return q?a/q:null;};
AR.subInfo=s=>{
  const today=AR.today(),t=AR.db.settings.thresholds,A=AR.agr(s);
  const days=AR.diffDays(s.end,today);
  let bucket='later';if(days<0)bucket='ended';else if(days<=t[0])bucket='b1';else if(days<=t[1])bucket='b2';else if(days<=t[2])bucket='b3';
  const termStart=AR.maxDate(s.start||'0000-00-00',AR.addMonths(s.end,-AR.termMonths(s.term)));
  let win=null;
  if(AR.isActive(s)&&A){const now=Date.now();
    if(A.mode==='after'){const open=AR.zonedMs(termStart,0),close=open+A.hours*36e5;if(now>=open&&now<close)win={kind:'after',endMs:close,hrs:Math.round((close-now)/36e5),termStart,closes:new Date(close).toISOString().slice(0,10),label:A.label,rule:A.rule};}
    else if(A.mode==='before'){const close=AR.zonedMs(AR.addDays(s.end,-A.days),0),msLeft=close-now;if(msLeft>0&&msLeft<=14*864e5)win={kind:'before',endMs:close,hrs:Math.round(msLeft/36e5),termStart,closes:AR.addDays(s.end,-A.days),label:A.label,rule:A.rule};}}
  const unit=AR.unit(s),up=AR.priceUplift(s,days);
  return{days,bucket,win,termStart,unit,monthly:unit*s.qty,annual:unit*s.qty*12,uplift:up,agr:A};
};
AR.BUCKET={b1:{cls:'u1'},b2:{cls:'u2'},b3:{cls:'u3'},later:{cls:'ok'},ended:{cls:'end'}};
AR.bucketName=b=>{const t=AR.db.settings.thresholds;return{b1:'0–'+t[0]+' days',b2:(t[0]+1)+'–'+t[1]+' days',b3:(t[1]+1)+'–'+t[2]+' days',later:'Over '+t[2]+' days',ended:'Past end date'}[b];};
AR.daysSince=s=>s?AR.diffDays(AR.today(),s):null;
AR.openActions=cid=>AR.db.actions.filter(a=>!a.done&&(!cid||a.custId===cid));
AR.overdueActions=cid=>AR.openActions(cid).filter(a=>a.due&&a.due<AR.today());
AR.logContact=(cid,type,text)=>{const c=AR.cust(cid);if(!c)return;c.lastContact=AR.today();c.activity=c.activity||[];c.activity.unshift({id:AR.uid('a'),date:AR.today(),type,text:text||''});AR.save();};

/* ---------- SKU matching (imports) ---------- */
AR.matchSku=(offer,term)=>{const o=(offer||'').toLowerCase();
  const rules=[[/copilot/,'M365-CPL'],[/defender.*business/,'MDB'],[/entra.*p2|azure ad.*p2/,'EID-P2'],[/entra.*p1|azure ad.*p1/,'EID-P1'],[/intune/,'INTUNE-P1'],[/purview/,'PURVIEW'],
   [/business\s*premium/,'M365-BP'],[/business\s*standard/,'M365-BS'],[/business\s*basic/,'M365-BB'],[/\be5\b/,'M365-E5'],[/\be3\b/,'M365-E3']];
  for(const r of rules)if(r[0].test(o))return r[1];
  if(/azure/.test(o)){if(/reserv/.test(o))return term==='P3Y'?'AZ-RI-3Y':'AZ-RI-1Y';return 'AZ-PAYG';}
  const norm=x=>x.toLowerCase().replace(/[^a-z0-9]/g,'');const n=norm(offer||'');
  const hit=AR.db.prices.find(p=>n&&(norm(p.name)===n||norm(p.sku)===n));return hit?hit.sku:'';
};
AR.familyOf=(sku,offer)=>{const k=AR.sku(sku);if(k)return k.family;return /azure/i.test(offer||'')?'Azure':'M365';};

/* ---------- upsell engine ---------- */
const REG=/health|dental|legal|financ|account|bank|insur|government|education/i;
AR.upsells=(includeDismissed)=>{
  const out=[],S=AR.db.settings,U=S.upsell,P=k=>AR.sku(k);
  const dis=new Set(AR.db.dismissed||[]);
  const add=o=>{o.id=o.custId+'|'+o.kind+'|'+(o.sku||'')+'|'+(o.from||'');o.yearly=o.monthly*12;o.dismissed=dis.has(o.id);if(includeDismissed||!o.dismissed)out.push(o);};
  AR.db.customers.forEach(c=>{
    const subs=AR.subs(c.id).filter(s=>AR.isLicence(s));
    const has=k=>subs.some(s=>s.sku===k||(AR.BUNDLE[s.sku]||[]).includes(k));
    const seats=ks=>subs.filter(s=>ks.includes(s.sku)).reduce((a,s)=>a+s.qty,0);
    subs.forEach(s=>{
      if(s.assigned!=null){const un=s.qty-s.assigned;
        if(un>=U.unusedMinSeats&&un/s.qty>=U.unusedMinPct/100){const u=AR.unit(s);
          add({custId:c.id,kind:'unused',sku:s.sku,from:s.id,qty:un,monthly:un*u,fit:un/s.qty>=0.25?'High':'Medium',
            title:un+' unused '+(P(s.sku)?P(s.sku).name:s.offer)+' seats',
            why:'Purchased '+s.qty+', assigned '+s.assigned+' ('+AR.pct(s.assigned/s.qty)+' used). Value = '+un+' unused seats × '+AR.money(u,2)+' per month = '+AR.money(un*u,2)+' a month of spend not being used. Reassign them to staff or plan to reduce at renewal (NCE: seats can only be reduced within 7 days of purchase/renewal, so decide before '+AR.fmtDate(s.end)+'). Reducing lowers your revenue, so treat this as an adoption or right-sizing conversation.'});}}
    });
    const up=(from,to,label)=>{subs.filter(s=>s.sku===from).forEach(s=>{const t=P(to),u=AR.unit(s);if(!t)return;const d=t.sell-u;if(d<=0)return;
      add({custId:c.id,kind:'upgrade',sku:to,from:s.id,qty:s.qty,monthly:d*s.qty,fit:label.fit,title:label.title+' ('+s.qty+' seats)',
        why:label.why+' Value = '+s.qty+' seats × ('+AR.money(t.sell,2)+' new − '+AR.money(u,2)+' current) = '+AR.money(d*s.qty,2)+' extra a month.'});});};
    up('M365-BB','M365-BS',{fit:'High',title:'Business Basic → Standard',why:'Business Basic has web and mobile apps only. Standard adds the desktop Office apps, Bookings and webinars, which staff usually ask for.'});
    up('M365-BS','M365-BP',{fit:/legal|health|dental|financ|account/i.test(c.industry)?'High':'Medium',title:'Business Standard → Premium',why:'Business Premium adds Defender for Business, Intune and Entra ID P1 (device management, conditional access, threat protection). Strong fit for '+c.industry.toLowerCase()+' customers holding client data.'});
    up('M365-E3','M365-E5',{fit:seats(['M365-E3'])>=100?'Medium':'Low',title:'E3 → E5',why:'E5 adds Defender XDR, Entra ID P2, Purview compliance and Power BI Pro. Best where the customer needs advanced security or compliance.'});
    const base=seats(['M365-BS','M365-BP','M365-E3','M365-E5']);
    if(!has('M365-CPL')&&base>=U.copilotMinSeats&&P('M365-CPL')){const q=Math.min(base,Math.max(5,Math.ceil(base*U.copilotPct/100)));
      add({custId:c.id,kind:'copilot',sku:'M365-CPL',qty:q,monthly:q*P('M365-CPL').sell,fit:base>=100?'High':'Medium',title:'Copilot pilot for '+q+' users',
        why:'Customer has '+base+' Standard/Premium/E3/E5 seats (Copilot needs an eligible base licence) and no Copilot. Pilot size = '+U.copilotPct+'% of base seats, minimum 5 = '+q+'. Value = '+q+' × '+AR.money(P('M365-CPL').sell,2)+' = '+AR.money(q*P('M365-CPL').sell,2)+' a month.'});}
    const sb=seats(['M365-BB','M365-BS']);
    const sec=(k,why,qty)=>{if(P(k)&&qty>0)add({custId:c.id,kind:'security',sku:k,qty,monthly:qty*P(k).sell,fit:REG.test(c.industry)?'High':'Medium',title:P(k).name+' for '+qty+' users',why:why+' Value = '+qty+' × '+AR.money(P(k).sell,2)+' = '+AR.money(qty*P(k).sell,2)+' a month.'});};
    if(sb>0&&!has('MDB'))sec('MDB','Business Basic/Standard has no endpoint protection. Defender for Business adds next-generation antivirus and endpoint detection. (Already included in Business Premium.)',sb);
    if(sb>0&&!has('EID-P1'))sec('EID-P1','Adds conditional access and self-service password reset to Basic/Standard. (Included in Business Premium and E3.)',sb);
    if(sb>0&&!has('INTUNE-P1'))sec('INTUNE-P1','Adds device and app management so lost laptops and phones can be wiped. (Included in Business Premium and E3.)',sb);
    const e3=seats(['M365-E3']);
    if(e3>0&&!has('EID-P2'))sec('EID-P2','E3 includes Entra ID P1 only. P2 adds risk-based conditional access and Privileged Identity Management. (Included in E5.)',e3);
    if(e3>0&&!has('PURVIEW')&&REG.test(c.industry))sec('PURVIEW','Regulated industry on E3: Purview adds advanced data loss prevention, eDiscovery and sensitivity labels. (Included in E5.)',e3);
  });
  return out.sort((a,b)=>b.monthly-a.monthly);
};
AR.upsellMonthly=cid=>AR.upsells().filter(u=>u.custId===cid).reduce((a,u)=>a+u.monthly,0);
AR.KINDS={unused:'Unused seats',upgrade:'Plan upgrade',copilot:'Copilot',security:'Security add-on',hardware:'Device refresh',migration:'EA to CSP'};

/* ---------- priority + health ---------- */
AR.priority=()=>{
  const S=AR.db.settings,W=S.weights,t=S.thresholds,tot=Object.values(W).reduce((a,b)=>a+b,0)||1;const ups=AR.upsells();
  return AR.db.customers.map(c=>{
    const parts=[],subs=AR.subs(c.id).map(s=>({s,i:AR.subInfo(s)}));
    const w=subs.filter(x=>x.i.win).sort((a,b)=>a.i.win.hrs-b.i.win.hrs)[0];
    parts.push({key:'cancel',label:'NCE cancel window',max:W.cancel,pts:w?W.cancel*(w.i.win.hrs<=48?1:w.i.win.hrs<=96?0.8:0.6):0,
      detail:w?w.s.offer+': window closes in about '+w.i.win.hrs+' hours ('+(w.i.win.hrs<=48?'100%':w.i.win.hrs<=96?'80%':'60%')+' of the weight)':'No window open',call:w&&('The 7-day NCE cancel/reduce window on '+w.s.offer+' closes in about '+w.i.win.hrs+' hours: confirm the seat count is right.')});
    let best=null,bf=0;subs.forEach(x=>{if(x.i.bucket==='later')return;let f=x.i.bucket==='ended'?1:Math.max(0.1,1-x.i.days/t[2]);if(x.s.term==='P1M')f*=0.3;if(f>bf){bf=f;best=x;}});
    parts.push({key:'renewal',label:'Renewal proximity',max:W.renewal,pts:W.renewal*bf,detail:best?best.s.offer+' '+(best.i.days<0?'ended '+(-best.i.days)+' days ago':'ends in '+best.i.days+' days')+' (factor '+bf.toFixed(2)+(best.s.term==='P1M'?', monthly terms count 30%':'')+')':'Nothing renewing within '+t[2]+' days',
      call:best&&(best.s.offer+(best.i.days<0?' has passed its end date: confirm it renewed.':' renews in '+best.i.days+' days: confirm intent, then quote.'))});
    const um=ups.filter(u=>u.custId===c.id).reduce((a,u)=>a+u.monthly,0);
    parts.push({key:'upsell',label:'Upsell value',max:W.upsell,pts:W.upsell*Math.min(1,um/S.upsellCapMonthly),detail:AR.money(um)+' a month of opportunities ('+AR.money(S.upsellCapMonthly)+' a month earns full points)',call:um>0&&('There is about '+AR.money(um)+' a month of upsell on the table.')});
    const od=AR.overdueActions(c.id);
    parts.push({key:'overdue',label:'Overdue actions',max:W.overdue,pts:W.overdue*Math.min(1,od.length/2),detail:od.length?od.length+' overdue: '+od.map(a=>a.text).slice(0,2).join('; '):'None overdue',call:od.length&&('Overdue: '+od[0].text)});
    const ds=AR.daysSince(AR.lastContact(c));
    const sf=ds!=null&&ds>=S.staleDays?Math.min(1,0.5+0.5*(ds-S.staleDays)/S.staleDays):0;
    parts.push({key:'stale',label:'Stale contact',max:W.stale,pts:W.stale*sf,detail:ds==null?'Never contacted':'Last contact '+ds+' days ago (flag after '+S.staleDays+')',call:sf>0&&('Last spoke '+ds+' days ago: check in.')});
    const rv=AR.reviewDue(c);parts.push({key:'review',label:'Customer review due',max:W.review||0,pts:(W.review||0)*(rv==null?0:rv<=0?1:rv<=7?0.7:rv<=14?0.4:0),detail:rv==null?'No review date set':rv<0?'Review overdue by '+(-rv)+' days':'Next review in '+rv+' days',call:rv!=null&&rv<=14&&(rv<0?'Customer review is '+(-rv)+' days overdue: book it.':'Customer review is due in '+rv+' days: prepare the agenda.')});
    parts.forEach(p=>p.pts=Math.round(p.pts*10)/10);
    const score=Math.round(parts.reduce((a,p)=>a+p.pts,0)/tot*100);
    const top=parts.filter(p=>p.pts>0).sort((a,b)=>b.pts-a.pts);
    return{cust:c,score,parts,top,line:top.length?top[0].call:'Routine check-in'};
  }).sort((a,b)=>b.score-a.score);
};
AR.health=cid=>{
  const S=AR.db.settings,r=[];let s=100;const add=(p,t)=>{s+=p;r.push({pts:p,text:t});};
  const u=AR.utilisation(cid);
  if(u!=null){if(u<0.8){const p=-Math.min(25,Math.round((0.8-u)*100));add(p,'Seat utilisation '+AR.pct(u)+' is under 80%');}else r.push({pts:0,text:'Seat utilisation '+AR.pct(u)+' is healthy'});}
  const c=AR.cust(cid),ds=AR.daysSince(AR.lastContact(c));
  if(ds==null||ds>S.staleDays)add(-Math.min(25,10+Math.floor(((ds||90)-S.staleDays)/3)),ds==null?'No recorded contact':'Last contact '+ds+' days ago (over '+S.staleDays+')');else r.push({pts:0,text:'Contacted '+ds+' days ago'});
  const od=AR.overdueActions(cid).length;if(od)add(-Math.min(20,od*10),od+' overdue action'+(od>1?'s':''));
  const near=AR.subs(cid).map(x=>({x,i:AR.subInfo(x)})).filter(y=>y.x.term!=='P1M'&&y.i.days>=0&&y.i.days<=S.thresholds[0]);
  const engaged=AR.db.quotes.some(q=>q.custId===cid&&AR.diffDays(AR.today(),q.date)<=60)||AR.db.opps.some(o=>o.custId===cid&&!['Won','Lost'].includes(o.stage));
  if(near.length&&!engaged)add(-15,'Renews in '+near[0].i.days+' days with no recent quote or open opportunity');
  if(AR.db.opps.some(o=>o.custId===cid&&o.stage==='Lost'&&AR.diffDays(AR.today(),o.close)<=90))add(-5,'Lost an opportunity in the last 90 days');
  s=Math.max(0,Math.min(100,s));
  return{score:s,label:s>=75?'Healthy':s>=50?'Watch':'At risk',cls:s>=75?'ok':s>=50?'u3':'u1',reasons:r};
};
AR.pipeline=()=>{const st=['Lead','Qualified','Quoted','Won','Lost'];return st.map(s=>{const l=AR.db.opps.filter(o=>o.stage===s);return{stage:s,n:l.length,value:l.reduce((a,o)=>a+(+o.value||0),0)};});};
AR.quoteTotals=q=>{let cost=0,sell=0;(q.lines||[]).forEach(l=>{const m=l.months==null?q.months:l.months;cost+=l.qty*l.cost*m;sell+=l.qty*l.sell*m;});
  cost=AR.round2(cost);sell=AR.round2(sell);const gst=AR.round2(sell*AR.db.settings.gst/100);return{cost,sell,gst,inc:AR.round2(sell+gst),margin:AR.round2(sell-cost),mpct:sell?(sell-cost)/sell:0};};
})();
