/*! Account Radar by Autoprod v1.0.0 - CSV import (Partner Center style exports) */
(function(){
'use strict';
const AR=window.AR;
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
AR.FIELDS=[
 {k:'customer',label:'Customer name',req:true,syn:['customername','customer','companyname','company','accountname','account','organisation','organization','customercompanyname','tenantname','customerdisplayname']},
 {k:'offer',label:'Offer / product name',req:true,syn:['offername','offer','productname','product','subscriptionname','skuname','offerdisplayname','friendlyname','description','sku']},
 {k:'qty',label:'Quantity',req:true,syn:['quantity','qty','seats','licences','licenses','seatcount','licensequantity','licencequantity','units']},
 {k:'end',label:'End / renewal date',req:true,syn:['enddate','effectiveenddate','commitmentenddate','subscriptionenddate','renewaldate','expirydate','expirationdate','renewalenddate','end','nextrenewaldate','termenddate']},
 {k:'start',label:'Start date',syn:['startdate','effectivestartdate','subscriptionstartdate','commitmentstartdate','purchasedate','start','creationdate','termstartdate']},
 {k:'term',label:'Term',syn:['term','termduration','commitmentterm','termlength','termmonths','subscriptionterm']},
 {k:'billing',label:'Billing frequency',syn:['billingfrequency','billingcycle','billingperiod','billingtype','billing']},
 {k:'status',label:'Status',syn:['status','subscriptionstatus','state']},
 {k:'assigned',label:'Assigned licences (optional)',syn:['assignedlicenses','assignedlicences','assigned','assignedseats','usedlicenses','usedlicences','activeusers','used']},
 {k:'unit',label:'Unit price AUD (optional)',syn:['unitprice','effectiveunitprice','priceperseat','price','listprice','sellprice','unitsell','priceperunit']},
 {k:'domain',label:'Domain (optional)',syn:['domain','domainname','customerdomainname','primarydomain','tenantdomain']},
 {k:'tenantId',label:'Tenant ID (optional)',syn:['tenantid','customertenantid','microsofttenantid','customerid']},
 {k:'subId',label:'Subscription ID (optional)',syn:['subscriptionid','id','orderid']}
];
AR.csvParse=text=>{
  text=String(text||'').replace(/^\uFEFF/,'');
  const first=text.split(/\r?\n/)[0]||'';const cnt=c=>(first.match(new RegExp(c==='\t'?'\t':'\\'+c,'g'))||[]).length;
  const delim=[',',';','\t'].sort((a,b)=>cnt(b)-cnt(a))[0];
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){f+='"';i++;}else q=false;}else f+=ch;}
    else if(ch==='"')q=true;
    else if(ch===delim){row.push(f);f='';}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(f);f='';if(row.some(x=>x.trim()!==''))rows.push(row);row=[];}
    else f+=ch;}
  row.push(f);if(row.some(x=>x.trim()!==''))rows.push(row);
  return{headers:(rows.shift()||[]).map(h=>h.trim()),rows:rows.map(r=>r.map(x=>x.trim())),delim};
};
AR.autoMap=headers=>{const map={};const used=new Set();const H=headers.map(norm);
  AR.FIELDS.forEach(F=>{let i=H.findIndex((h,ix)=>!used.has(ix)&&F.syn.includes(h));map[F.k]=i;if(i>=0)used.add(i);});
  AR.FIELDS.forEach(F=>{if(map[F.k]>=0)return;const hints={end:/renew|expir|end/,start:/start|purchase/,qty:/quant|qty|seat|licen[cs]e/,offer:/offer|product|sku/,customer:/customer|company|account/,status:/status/};
    if(hints[F.k]){const i=H.findIndex((h,ix)=>!used.has(ix)&&hints[F.k].test(h));if(i>=0){map[F.k]=i;used.add(i);}}});
  return map;};
const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
AR.parseDate=s=>{s=String(s||'').trim();if(!s)return'';let m,y,mo,d;
  if(m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)){y=+m[1];mo=+m[2];d=+m[3];}
  else if(m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/)){d=+m[1];mo=+m[2];y=+m[3];if(y<100)y+=2000;}
  else if(m=s.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/)){d=+m[1];mo=MON[m[2].toLowerCase()];y=+m[3];}
  else if(m=s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/)){mo=MON[m[1].toLowerCase()];d=+m[2];y=+m[3];}
  else return'';
  if(!mo||mo<1||mo>12||d<1||d>31||y<2000||y>2100)return'';
  const dt=new Date(Date.UTC(y,mo-1,d));if(dt.getUTCMonth()!==mo-1)return'';return dt.toISOString().slice(0,10);};
AR.parseTerm=s=>{const t=String(s||'').toLowerCase();if(!t.trim())return'';
  if(/p3y|3\s*-?\s*y|36|three|triennial/.test(t))return'P3Y';if(/p1y|1\s*-?\s*y|12|annual|yearly|one year|year/.test(t))return'P1Y';if(/p1m|1\s*-?\s*m|monthly|month/.test(t))return'P1M';return'';};
AR.parseStatus=s=>{const t=String(s||'').toLowerCase();if(!t)return'Active';if(/suspend/.test(t))return'Suspended';if(/cancel|delet|disab|expire|inactive/.test(t))return'Cancelled';if(/pending/.test(t))return'Pending';return'Active';};
const num=s=>{const t=String(s==null?'':s).replace(/[^0-9.\-]/g,'');return t===''?NaN:Number(t);};
AR.csvRecords=(parsed,map)=>{
  const out=[];
  parsed.rows.forEach((r,ix)=>{
    const g=k=>map[k]>=0?(r[map[k]]||''):'';const err=[],warn=[];
    const rec={line:ix+2,customer:g('customer'),offer:g('offer'),qty:num(g('qty')),end:AR.parseDate(g('end')),start:AR.parseDate(g('start')),term:AR.parseTerm(g('term')),billing:g('billing'),status:AR.parseStatus(g('status')),
      assigned:g('assigned')===''?null:num(g('assigned')),unit:g('unit')===''?null:num(g('unit')),domain:g('domain'),tenantId:g('tenantId'),subId:g('subId')};
    if(!rec.customer)err.push('Customer name is missing');if(!rec.offer)err.push('Offer name is missing');
    if(!Number.isFinite(rec.qty)||rec.qty<=0||Math.round(rec.qty)!==rec.qty)err.push('Quantity "'+g('qty')+'" is not a whole number above 0');
    if(!rec.end)err.push(g('end')?'End date "'+g('end')+'" is not a date I can read (use DD/MM/YYYY or YYYY-MM-DD)':'End/renewal date is missing');
    if(!rec.term){rec.term=/month/i.test(rec.billing)&&!rec.start?'P1M':'P1Y';warn.push('Term not recognised, assumed '+AR.termLabel(rec.term));}
    if(rec.start&&rec.end&&rec.start>=rec.end)err.push('Start date is on or after the end date');
    if(!rec.start&&rec.end)rec.start=AR.addMonths(rec.end,-AR.termMonths(rec.term));
    if(rec.assigned!=null&&(!Number.isFinite(rec.assigned)||rec.assigned<0)){warn.push('Assigned licences ignored');rec.assigned=null;}
    if(rec.assigned!=null&&rec.assigned>rec.qty){warn.push('Assigned is more than purchased, capped');rec.assigned=rec.qty;}
    if(rec.unit!=null&&(!Number.isFinite(rec.unit)||rec.unit<0)){warn.push('Unit price ignored');rec.unit=null;}
    rec.sku=AR.matchSku(rec.offer,rec.term);if(!rec.sku&&rec.offer)warn.push('Offer not in the price list: priced at A$0 until you set a unit price');
    rec.errors=err;rec.warnings=warn;out.push(rec);});
  return out;};
AR.importRecords=(recs,mode,fileName)=>{
  const db=AR.db,ok=recs.filter(r=>!r.errors.length);let added=0,updated=0,newCust=0;
  const n=s=>norm(String(s).replace(/\(sample\)/i,''));
  if(mode==='replace')db.subs=[];
  ok.forEach(r=>{
    let c=db.customers.find(x=>n(x.name)===n(r.customer));
    if(!c){c={id:AR.uid('c'),name:r.customer,industry:'Not set',size:0,domain:r.domain||'',tenant:'',tenantId:r.tenantId||'',contacts:[],lastContact:'',notes:'Created from CSV import.',activity:[]};db.customers.push(c);newCust++;}
    else{if(r.domain&&!c.domain)c.domain=r.domain;if(r.tenantId&&!c.tenantId)c.tenantId=r.tenantId;}
    const fam=AR.familyOf(r.sku,r.offer);
    let s=db.subs.find(x=>x.custId===c.id&&((r.subId&&x.subId===r.subId)||(!r.subId&&n(x.offer)===n(r.offer)&&x.term===r.term)));
    const data={offer:r.offer,sku:r.sku,family:fam,qty:r.qty,assigned:r.assigned!=null?r.assigned:(s?s.assigned:null),term:r.term,billing:r.billing||'Monthly',start:r.start,end:r.end,status:r.status,unit:r.unit,nce:fam==='Azure'&&r.sku==='AZ-PAYG'?false:r.sku?(r.sku.startsWith('AZ-RI')?false:true):true,subId:r.subId||undefined};
    if(s){Object.assign(s,data);updated++;}else{db.subs.push(Object.assign({id:AR.uid('s'),custId:c.id,autoRenew:true},data));added++;}
  });
  db.lastImport=Date.now();db.sample=db.sample&&mode!=='replace'?db.sample:false;db.importLog=db.importLog||[];
  db.importLog.unshift({at:db.lastImport,file:fileName||'pasted CSV',added,updated,newCust,skipped:recs.length-ok.length});db.importLog=db.importLog.slice(0,10);
  AR.save();return{added,updated,newCust,skipped:recs.length-ok.length};
};
})();
