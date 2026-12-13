/*! Account Radar by Autoprod v1.0.0 - views: Home, Renewals, Upsell */
(function(){
'use strict';
const AR=window.AR,E=AR.esc,$=AR.$,M=AR.money,V=AR.VIEWS,ACT=AR.ACT,ON=AR.ON;
const NCE_NOTE='NCE rule: seats can only be cancelled or reduced within 7 days (168 hours) of purchase or renewal. After that the commitment runs to the end of the term (monthly, annual or 3-year). Azure pay-as-you-go consumption has no seat commitment; Azure reservations follow their own rules, so check Partner Center.';
AR.NCE_NOTE=NCE_NOTE;
const all=()=>AR.subs().map(s=>({s,i:AR.subInfo(s)}));
const kpi=(l,v,s,tip)=>'<div class="card kpi"><div class="l">'+l+(tip?' '+AR.why(tip):'')+'</div><div class="v">'+v+'</div><div class="s">'+(s||'')+'</div></div>';
const sectionH=(t,extra)=>'<div class="row" style="margin-bottom:10px"><h2>'+t+'</h2><span class="sp"></span>'+(extra||'')+'</div>';
AR.titleFor=n=>({home:'',renewals:'Renewals · ',upsell:'Upsell · ',quotes:'Quotes · ',customers:'Customers · ',customer:'Customer · ',notes:'Notes · ',pipeline:'Pipeline · ',analytics:'Analytics · ',import:'Import · ',settings:'Settings · '})[n]||'';
ACT.toggleaction=t=>{const a=AR.db.actions.find(x=>x.id===t.dataset.id);if(a){a.done=!a.done;a.doneOn=a.done?AR.today():null;AR.save();AR.render();}};
AR.actionRow=(a,showCust)=>{const od=!a.done&&a.due&&a.due<AR.today();return '<div class="check'+(a.done?' done':'')+'"><input type="checkbox" data-act="toggleaction" data-id="'+a.id+'" '+(a.done?'checked':'')+' aria-label="Done"><div class="sp"><div class="tx">'+E(a.text)+'</div><div class="small muted">'+(showCust?'<a href="#/customer/'+a.custId+'">'+E(AR.custName(a.custId))+'</a> · ':'')+E(a.owner||'')+(a.due?' · due '+AR.fmtDate(a.due):'')+' '+(od?'<span class="chip u1">overdue '+AR.diffDays(AR.today(),a.due)+'d</span>':'')+'</div></div></div>';};

/* ---------------- HOME ---------------- */
V.home=()=>{
  const S=AR.db.settings,w=S.widgets,t=S.thresholds,rows=all(),n=AR.sydneyNow();
  const mrr=rows.reduce((a,r)=>a+r.i.monthly,0),b1=rows.filter(r=>r.i.bucket==='b1'),wins=rows.filter(r=>r.i.win).sort((a,b)=>a.i.win.hrs-b.i.win.hrs);
  const ups=AR.upsells(),upM=ups.reduce((a,u)=>a+u.monthly,0),pipe=AR.pipeline(),open=pipe.slice(0,3).reduce((a,p)=>a+p.value,0);
  const greet=n.h<12?'Morning':n.h<17?'Afternoon':'Evening';
  let h='<div class="page-h"><div><h1>G\'day '+E(S.userName)+'</h1><p>Good '+greet.toLowerCase()+'. Here is your radar for '+AR.fmtDate(n.date)+'.</p></div><div class="row"><a class="btn" href="#/import">⬆️ Import CSV</a><a class="btn pri" href="#/quotes">🧾 New quote</a></div></div>';
  if(w.kpis)h+='<div class="grid g6">'+kpi('Monthly spend',M(mrr),'ex GST, active subs','Sum of quantity × unit price for every active subscription. Unit price comes from the subscription or the price list (Settings).')+kpi('Annual run-rate',M(mrr*12),'monthly × 12')+kpi('Renewing ≤ '+t[0]+'d',b1.length,M(b1.reduce((a,r)=>a+r.i.annual,0))+' a year','Subscriptions whose end date is within '+t[0]+' days (alert threshold set in Settings).')+kpi('Cancel windows',wins.length,'open right now','NCE seats can only be cancelled/reduced within 7 days (168 hours) of purchase or renewal.')+kpi('Upsell potential',M(upM),'a month · '+ups.length+' ideas','Sum of the estimated monthly value of every upsell idea on the Upsell page.')+kpi('Open pipeline',M(open),pipe.slice(0,3).reduce((a,p)=>a+p.n,0)+' opportunities','Annual value of opportunities in Lead, Qualified or Quoted.')+'</div>';
  if(w.prio){const pr=AR.priority().filter(p=>p.score>0),lim=AR.ui.showAllPrio?pr.length:5;
    h+='<div class="mt">'+sectionH('📞 Who to call today '+AR.why('Score out of 100 = weighted points: cancel window ('+S.weights.cancel+'), renewal proximity ('+S.weights.renewal+'), upsell value ('+S.weights.upsell+'), overdue actions ('+S.weights.overdue+'), stale contact ('+S.weights.stale+'). Weights are editable in Settings. Tap the i next to a score for the breakdown.'),pr.length>5?'<button class="btn sm ghost" data-act="prioall">'+(AR.ui.showAllPrio?'Show top 5':'Show all '+pr.length)+'</button>':'')+'<div class="list">'+
    pr.slice(0,lim).map((p,ix)=>{const c=p.cust,hl=AR.health(c.id),ds=AR.daysSince(AR.lastContact(c));
      return '<div class="card hov prio"><div class="rank">'+(ix+1)+'</div><div class="sp"><div class="row"><a href="#/customer/'+c.id+'"><b>'+E(c.name)+'</b></a><span class="chip '+hl.cls+'">'+hl.label+'</span><span class="muted small">last contact '+(ds==null?'never':ds+' days ago')+'</span></div><div style="margin:4px 0">'+E(p.line)+'</div><div class="row">'+p.top.slice(0,4).map(x=>'<span class="chip info">'+E(x.label)+' +'+x.pts+'</span>').join('')+'</div><div class="row mt2"><button class="btn sm pri" data-act="logcall" data-id="'+c.id+'">📞 Log call</button><a class="btn sm" href="#/customer/'+c.id+'">Open</a><button class="btn sm" data-act="startquote" data-id="'+c.id+'">Quote</button></div></div><div style="text-align:center"><div class="ring" style="--p:'+p.score+'"><b>'+p.score+'</b></div><div class="small muted">score '+AR.why(p.parts.map(x=>x.label+': '+x.pts+' / '+x.max+' — '+x.detail).join('\n')+'\nTotal '+p.score+' / 100')+'</div></div></div>';}).join('')+'</div></div>';}
  if(w.windows){h+='<div class="mt card">'+sectionH('⏱ NCE cancel-window alerts '+AR.why(NCE_NOTE))+(wins.length?'<div class="list">'+wins.map(r=>'<div class="item"><div class="sp"><a href="#/customer/'+r.s.custId+'"><b>'+E(AR.custName(r.s.custId))+'</b></a><div class="small muted">'+E(r.s.offer)+' · '+r.s.qty+' seats · '+AR.termLabel(r.s.term)+' term started '+AR.fmtDate(r.i.win.termStart)+'</div></div>'+AR.chipWin(r.i)+'<span class="muted small">closes ~'+AR.fmtDate(r.i.win.closes)+'</span></div>').join('')+'</div>':'<p class="muted">No subscriptions are inside their 7-day window right now.</p>')+'<p class="note-box mt2">'+E(NCE_NOTE)+'</p></div>';}
  h+='<div class="grid g2 mt">';
  if(w.buckets){const bs=['b1','b2','b3'].map(b=>({b,l:rows.filter(r=>r.i.bucket===b)}));
    h+='<div class="card">'+sectionH('Renewal radar')+'<div class="grid" style="grid-template-columns:repeat(3,1fr);gap:8px">'+bs.map(x=>'<button class="card hov" style="text-align:left;cursor:pointer;color:inherit;padding:12px" data-act="gobucket" data-b="'+x.b+'"><span class="chip '+AR.BUCKET[x.b].cls+'">'+AR.bucketName(x.b)+'</span><div class="kpi"><div class="v" style="padding-top:6px">'+x.l.length+'</div></div><div class="small muted">'+M(x.l.reduce((a,r)=>a+r.i.annual,0))+'/yr</div></button>').join('')+'</div><p class="small muted mt2">Thresholds ('+t.join('/')+' days) are editable in Settings. Monthly-term subscriptions renew every month, so they are weighted lightly in the call list.</p></div>';}
  if(w.pipe){const mx=Math.max(...pipe.map(p=>p.value),1);h+='<div class="card">'+sectionH('Pipeline','<a class="btn sm ghost" href="#/pipeline">Open board</a>')+pipe.map(p=>'<div style="margin:8px 0"><div class="row small"><b>'+p.stage+'</b><span class="muted">'+p.n+'</span><span class="sp"></span>'+M(p.value)+'</div><div class="bar'+(p.stage==='Lost'?' low':'')+'"><i style="width:'+(p.value/mx*100)+'%"></i></div></div>').join('')+'</div>';}
  h+='</div>';
  if(w.actions){const oa=AR.openActions().sort((a,b)=>(a.due||'9')<(b.due||'9')?-1:1).slice(0,6);h+='<div class="card mt">'+sectionH('✅ Actions due','<a class="btn sm ghost" href="#/notes">All actions</a>')+(oa.length?oa.map(a=>AR.actionRow(a,true)).join(''):'<p class="muted">Nothing outstanding.</p>')+'</div>';}
  return h;
};
ACT.prioall=()=>{AR.ui.showAllPrio=!AR.ui.showAllPrio;AR.render();};
ACT.gobucket=t=>{AR.ui.ren.bucket=t.dataset.b;AR.go('renewals');};
ACT.startquote=t=>{AR.startQuote(t.dataset.id,[]);};

/* ---------------- RENEWALS ---------------- */
V.renewals=()=>{
  const f=AR.ui.ren,S=AR.db.settings;let rows=all();
  const q=f.q.trim().toLowerCase();
  rows=rows.filter(r=>(f.bucket==='all'||(f.bucket==='win'?!!r.i.win:r.i.bucket===f.bucket))&&(f.family==='all'||r.s.family===f.family)&&(f.term==='all'||r.s.term===f.term)&&(f.cust==='all'||r.s.custId===f.cust)&&(!q||(AR.custName(r.s.custId)+' '+r.s.offer).toLowerCase().includes(q)));
  const key={end:r=>r.i.days,value:r=>r.i.annual,customer:r=>AR.custName(r.s.custId).toLowerCase(),offer:r=>r.s.offer.toLowerCase(),qty:r=>r.s.qty}[f.sort]||(r=>r.i.days);
  rows.sort((a,b)=>{const x=key(a),y=key(b);return(x<y?-1:x>y?1:0)*f.dir;});
  const th=(k,l)=>'<th class="sort" data-act="sortren" data-k="'+k+'">'+l+(f.sort===k?(f.dir>0?' ▲':' ▼'):'')+'</th>';
  const counts={};all().forEach(r=>{counts[r.i.bucket]=(counts[r.i.bucket]||0)+1;if(r.i.win)counts.win=(counts.win||0)+1;});
  const tab=(k,l)=>'<button class="tab'+(f.bucket===k?' on':'')+'" data-act="renbucket" data-b="'+k+'">'+l+(k!=='all'?' <small>'+(counts[k]||0)+'</small>':'')+'</button>';
  return '<div class="page-h"><div><h1>Renewal radar</h1><p>Microsoft 365 and Azure subscriptions by end date. Colours follow your '+S.thresholds.join('/')+' day thresholds.</p></div><button class="btn pri" data-act="subedit" data-id="new">+ Add subscription</button></div>'+
  '<div class="note-box" style="margin-bottom:12px"><b>⏱ NCE cancel window.</b> '+E(NCE_NOTE)+' <span class="muted">Hours left are counted from 12:00 am Sydney time on the day the current term started; the exact time is in Partner Center.</span></div>'+
  '<div class="filters"><div class="tabs">'+tab('all','All')+tab('win','⏱ Window open')+tab('b1','≤ '+S.thresholds[0]+'d')+tab('b2',(S.thresholds[0]+1)+'–'+S.thresholds[1]+'d')+tab('b3',(S.thresholds[1]+1)+'–'+S.thresholds[2]+'d')+tab('later','Later')+tab('ended','Ended')+'</div>'+
  '<input type="search" placeholder="Search customer or offer" value="'+E(f.q)+'" data-on="renf" data-k="q" aria-label="Search">'+
  '<select data-on="renf" data-ev="change" data-k="cust" aria-label="Customer">'+AR.custOptions(f.cust,'All customers')+'</select>'+
  '<select data-on="renf" data-ev="change" data-k="family" aria-label="Product family"><option value="all">M365 + Azure</option><option value="M365"'+(f.family==='M365'?' selected':'')+'>Microsoft 365</option><option value="Azure"'+(f.family==='Azure'?' selected':'')+'>Azure</option></select>'+
  '<select data-on="renf" data-ev="change" data-k="term" aria-label="Term"><option value="all">All terms</option><option value="P1M"'+(f.term==='P1M'?' selected':'')+'>Monthly</option><option value="P1Y"'+(f.term==='P1Y'?' selected':'')+'>Annual</option><option value="P3Y"'+(f.term==='P3Y'?' selected':'')+'>3-year</option></select></div>'+
  '<div class="card" style="padding:6px 10px"><div class="scroll"><table class="stack"><thead><tr>'+th('customer','Customer')+th('offer','Offer')+th('qty','Seats')+'<th>Term</th>'+th('end','Ends')+'<th>Window</th>'+th('value','Value / yr')+'<th></th></tr></thead><tbody>'+
  (rows.length?rows.map(r=>{const s=r.s,i=r.i;return '<tr><td data-l="Customer" class="wide"><a href="#/customer/'+s.custId+'"><b>'+E(AR.custName(s.custId))+'</b></a></td><td data-l="Offer">'+E(s.offer)+(s.nce===false?' <span class="chip end" data-tip="No NCE 7-day seat window on this item (Azure consumption or reservation). Check Partner Center for its cancellation rules.">no NCE window</span>':'')+'</td><td data-l="Seats">'+s.qty+(s.assigned!=null?' <span class="muted small">('+s.assigned+' used)</span>':'')+'</td><td data-l="Term">'+AR.termLabel(s.term)+' <span class="muted small">'+E(s.billing||'')+'</span></td><td data-l="Ends" class="nowrap">'+AR.fmtDate(s.end)+' '+AR.chipDays(i)+'</td><td data-l="Window">'+(AR.chipWin(i)||'<span class="muted small">—</span>')+'</td><td data-l="Value / yr">'+M(i.annual)+'</td><td data-l="" class="right nowrap"><button class="btn sm" data-act="subedit" data-id="'+s.id+'">Edit</button> <button class="btn sm" data-act="startquote" data-id="'+s.custId+'">Quote</button></td></tr>';}).join(''):'<tr><td colspan="8" class="muted wide">No subscriptions match. Clear the filters or import a CSV.</td></tr>')+'</tbody></table></div></div><p class="small muted mt2">'+rows.length+' of '+AR.subs().length+' active subscriptions. Value / yr = seats × unit price × 12 (ex GST). Sort by clicking a heading.</p>';
};
ON.renf=t=>{AR.ui.ren[t.dataset.k]=t.value;const p=t.selectionStart;AR.render();if(t.dataset.k==='q'){const n=$('input[data-k=q]');n.focus();n.setSelectionRange(p,p);}};
ACT.renbucket=t=>{AR.ui.ren.bucket=t.dataset.b;AR.render();};
ACT.sortren=t=>{const f=AR.ui.ren;if(f.sort===t.dataset.k)f.dir*=-1;else{f.sort=t.dataset.k;f.dir=1;}AR.render();};
ACT.subedit=t=>{
  const isNew=t.dataset.id==='new',s=isNew?{custId:AR.ui.ren.cust!=='all'?AR.ui.ren.cust:AR.db.customers[0].id,offer:'',qty:1,assigned:null,term:'P1Y',billing:'Monthly',start:AR.today(),end:AR.addMonths(AR.today(),12),status:'Active',unit:null,nce:true}:AR.db.subs.find(x=>x.id===t.dataset.id);
  AR.modal('<h2>'+(isNew?'Add subscription':'Edit subscription')+'</h2><form data-submit="subsave" data-id="'+(isNew?'':s.id)+'" class="grid g2 mt"><label class="f">Customer<select name="custId">'+AR.custOptions(s.custId)+'</select></label><label class="f">Offer / product<input name="offer" list="offers" value="'+E(s.offer)+'" required><datalist id="offers">'+AR.db.prices.map(p=>'<option value="'+E(p.name)+'">').join('')+'</datalist></label>'+
  '<label class="f">Seats purchased<input name="qty" type="number" min="1" step="1" value="'+s.qty+'" required></label><label class="f">Seats assigned (optional)<input name="assigned" type="number" min="0" step="1" value="'+(s.assigned==null?'':s.assigned)+'"></label>'+
  '<label class="f">Term<select name="term"><option value="P1M"'+(s.term==='P1M'?' selected':'')+'>Monthly (P1M)</option><option value="P1Y"'+(s.term==='P1Y'?' selected':'')+'>Annual (P1Y)</option><option value="P3Y"'+(s.term==='P3Y'?' selected':'')+'>3-year (P3Y)</option></select></label><label class="f">Billing<select name="billing">'+AR.BILLING.map(b=>'<option'+(s.billing===b?' selected':'')+'>'+b+'</option>').join('')+'</select></label>'+
  '<label class="f">Start date<input name="start" type="date" value="'+s.start+'" required></label><label class="f">End / renewal date<input name="end" type="date" value="'+s.end+'" required></label>'+
  '<label class="f">Status<select name="status">'+['Active','Suspended','Cancelled','Expired'].map(b=>'<option'+(s.status===b?' selected':'')+'>'+b+'</option>').join('')+'</select></label><label class="f">Unit price A$/mth ex GST (blank = price list)<input name="unit" type="number" min="0" step="0.01" value="'+(s.unit==null?'':s.unit)+'"></label>'+
  '<label class="f inline" style="grid-column:1/-1"><input type="checkbox" name="nce" '+(s.nce!==false?'checked':'')+'> NCE licence-based (has the 7-day cancel/reduce window)</label><div class="err" id="suberr" style="grid-column:1/-1"></div>'+
  '<div class="row" style="grid-column:1/-1"><button class="btn pri" type="submit">Save</button><button class="btn ghost" type="button" data-act="close">Cancel</button>'+(isNew?'':'<span class="sp"></span><button class="btn danger" type="button" data-act="subdel" data-id="'+s.id+'">Delete</button>')+'</div></form>');};
ACT.subsave=t=>{
  const f=new FormData(t),err=[],d=Object.fromEntries(f.entries());const qty=+d.qty,asg=d.assigned===''?null:+d.assigned;
  if(!d.offer.trim())err.push('Offer name is required.');if(!(qty>0)||Math.round(qty)!==qty)err.push('Seats must be a whole number above 0.');
  if(asg!=null&&(!(asg>=0)||Math.round(asg)!==asg))err.push('Assigned must be a whole number, 0 or more.');else if(asg!=null&&asg>qty)err.push('Assigned seats cannot exceed purchased seats.');
  if(!d.start||!d.end)err.push('Start and end dates are required.');else if(d.end<=d.start)err.push('End date must be after the start date.');
  if(d.unit!==''&&!(+d.unit>=0))err.push('Unit price must be 0 or more.');
  if(err.length){$('#suberr').innerHTML=err.map(E).join('<br>');return;}
  const sku=AR.matchSku(d.offer,d.term),fam=AR.familyOf(sku,d.offer),rec={custId:d.custId,offer:d.offer.trim(),sku,family:fam,qty,assigned:asg,term:d.term,billing:d.billing,start:d.start,end:d.end,status:d.status,unit:d.unit===''?null:+d.unit,nce:!!d.nce};
  if(t.dataset.id)Object.assign(AR.db.subs.find(x=>x.id===t.dataset.id),rec);else AR.db.subs.push(Object.assign({id:AR.uid('s'),autoRenew:true},rec));
  AR.save();AR.closeModal();AR.toast('Subscription saved');AR.render();};
ACT.subdel=t=>{if(!confirm('Delete this subscription?'))return;AR.db.subs=AR.db.subs.filter(x=>x.id!==t.dataset.id);AR.save();AR.closeModal();AR.render();};

/* ---------------- UPSELL ---------------- */
V.upsell=()=>{
  const f=AR.ui.up;let list=AR.upsells(f.showDis);const allList=AR.upsells();
  const by=k=>allList.filter(u=>u.kind===k);
  list=list.filter(u=>(f.kind==='all'||u.kind===f.kind)&&(f.cust==='all'||u.custId===f.cust));
  const tab=(k,l)=>'<button class="tab'+(f.kind===k?' on':'')+'" data-act="upkind" data-k="'+k+'">'+l+' <small>'+(k==='all'?allList.length:by(k).length)+'</small></button>';
  const dis=(AR.db.dismissed||[]).length;
  return '<div class="page-h"><div><h1>Upsell finder</h1><p>Ideas worked out from each customer\'s subscriptions. Every value shows its working (tap the i).</p></div></div>'+
  '<div class="grid g4">'+Object.keys(AR.KINDS).map(k=>kpi(AR.KINDS[k],M(by(k).reduce((a,u)=>a+u.monthly,0)),'a month · '+by(k).length+' ideas')).join('')+'</div>'+
  '<div class="filters mt"><div class="tabs">'+tab('all','All')+Object.keys(AR.KINDS).map(k=>tab(k,AR.KINDS[k])).join('')+'</div><select data-on="upf" data-ev="change" data-k="cust" aria-label="Customer">'+AR.custOptions(f.cust,'All customers')+'</select>'+(dis?'<label class="f inline"><input type="checkbox" data-on="upf" data-ev="change" data-k="showDis" '+(f.showDis?'checked':'')+'> Show '+dis+' dismissed</label>':'')+'</div>'+
  '<p class="note-box" style="margin-bottom:12px">Unused seats are shown at the value of the spend that is not being used: it is an adoption or right-sizing conversation, not extra revenue. Other categories show the extra monthly revenue if the customer says yes. Prices come from your price list (Settings), which holds illustrative sample prices.</p>'+
  '<div class="grid g2">'+(list.length?list.map(u=>'<div class="card hov"'+(u.dismissed?' style="opacity:.55"':'')+'><div class="row"><span class="chip info">'+AR.KINDS[u.kind]+'</span>'+AR.fitChip(u.fit)+'<span class="sp"></span><b style="font-size:1.1rem">'+M(u.monthly)+'</b><span class="muted small">/mth</span>'+AR.why(u.why)+'</div><h3 style="margin:8px 0 2px">'+E(u.title)+'</h3><div class="small"><a href="#/customer/'+u.custId+'">'+E(AR.custName(u.custId))+'</a> · '+M(u.yearly)+' a year</div><div class="row mt2">'+(u.dismissed?'<button class="btn sm" data-act="updismiss" data-id="'+E(u.id)+'">Restore</button>':'<button class="btn sm pri" data-act="upquote" data-id="'+E(u.id)+'">Add to quote</button><button class="btn sm" data-act="upopp" data-id="'+E(u.id)+'">Add to pipeline</button><button class="btn sm ghost" data-act="updismiss" data-id="'+E(u.id)+'">Dismiss</button>')+'</div></div>').join(''):'<div class="card muted">No upsell ideas match. Import more subscriptions or loosen the thresholds in Settings.</div>')+'</div>';
};
ON.upf=t=>{AR.ui.up[t.dataset.k]=t.type==='checkbox'?t.checked:t.value;AR.render();};
ACT.upkind=t=>{AR.ui.up.kind=t.dataset.k;AR.render();};
const findUp=id=>AR.upsells(true).find(u=>u.id===id);
ACT.updismiss=t=>{const d=AR.db.dismissed=AR.db.dismissed||[];const i=d.indexOf(t.dataset.id);if(i>=0)d.splice(i,1);else d.push(t.dataset.id);AR.save();AR.render();};
ACT.upquote=t=>{const u=findUp(t.dataset.id);if(!u)return;AR.startQuote(u.custId,[{sku:u.sku,qty:u.qty}]);};
ACT.upopp=t=>{const u=findUp(t.dataset.id);if(!u)return;AR.db.opps.push({id:AR.uid('o'),custId:u.custId,name:u.title,stage:'Lead',value:AR.round2(u.yearly),close:AR.addDays(AR.today(),30),quoteId:'',notes:'From the Upsell finder ('+AR.KINDS[u.kind]+').'});AR.save();AR.toast('Added to pipeline as a Lead');};
})();
