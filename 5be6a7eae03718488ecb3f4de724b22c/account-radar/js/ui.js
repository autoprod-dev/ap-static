/*! Account Radar by Autoprod v1.0.0 - UI shell: router, modal, tooltips, theme */
(function(){
'use strict';
const AR=window.AR,E=AR.esc;
const $=(s,r)=>(r||document).querySelector(s),$$=(s,r)=>Array.from((r||document).querySelectorAll(s));
AR.$=$;AR.$$=$$;
AR.ui={ren:{q:'',bucket:'all',family:'all',term:'all',cust:'all',sort:'end',dir:1},up:{kind:'all',cust:'all',showDis:false},cust:{q:''},act:{f:'open'},imp:{},quote:null,notes:null,tab:'all'};
AR.ACT={};AR.ON={};AR.VIEWS={};
const NAV=[['home','Home','🏠',1],['start','Start here','👋'],['renewals','Renewals','⏰',1],['upsell','Upsell','📈',1],['quotes','Quotes','🧾',1],['customers','Customers','👥',1],['notes','Notes','📝'],['pipeline','Pipeline','🧭'],['analytics','Analytics','📊'],['import','Smart Import','⬆️'],['settings','Settings','⚙️']];
AR.go=p=>{if(location.hash==='#/'+p)AR.render();else location.hash='#/'+p;};
AR.route=()=>{const h=(location.hash||'#/home').replace(/^#\/?/,'').split('/');return{name:h[0]||'home',arg:h.slice(1).join('/')};};
AR.render=()=>{
  const r=AR.route();const v=AR.VIEWS[r.name]||AR.VIEWS.home;let name=AR.VIEWS[r.name]?r.name:'home';
  const view=$('#view');const sy=window.scrollY;
  try{view.innerHTML=v(r.arg);}catch(e){console.error(e);view.innerHTML='<div class="card"><h2>Something went wrong</h2><p class="muted">'+E(e.message)+'</p></div>';}
  const af=AR.VIEWS[name+'_after'];if(af)try{af(r.arg);}catch(e){console.error(e);}
  AR.chrome(name==='customer'?'customers':name);document.title=(AR.titleFor?AR.titleFor(name):'')+'Account Radar by Autoprod';
  if(AR._lastRoute!==location.hash){window.scrollTo(0,0);AR._lastRoute=location.hash;}else window.scrollTo(0,sy);
};
AR.chrome=cur=>{
  const alerts=AR.db.subs.filter(s=>AR.isActive(s)).map(AR.subInfo).filter(i=>i.win||i.bucket==='b1').length;
  const item=(n,cls)=>'<a class="nl'+(cur===n[0]?' on':'')+'" href="#/'+n[0]+'" '+(cur===n[0]?'aria-current="page"':'')+'><span class="ic">'+n[2]+(n[0]==='renewals'&&alerts?'<span class="bd" aria-label="'+alerts+' alerts" title="Cancel windows open or renewals within '+AR.db.settings.thresholds[0]+' days">'+(alerts>99?'99+':alerts)+'</span>':'')+'</span><span>'+n[1]+'</span>'+'</a>';
  $('#nav').innerHTML=NAV.map(item).join('');
  const main=NAV.filter(n=>n[3]);const moreOn=!main.some(n=>n[0]===cur);
  $('#tabbar').innerHTML=main.map(item).join('')+'<button class="nl'+(moreOn?' on':'')+'" data-act="more" aria-label="More sections"><span class="ic">⋯</span><span>More</span></button>';
  $('#ver').textContent='v'+AR.VERSION;
  const db=AR.db;$('#banner').innerHTML='<div class="banner"><b>'+(db.sample?'Sample data only':'Your data')+'</b><span class="muted">'+(db.sample?'Every customer is made up. ':'')+'Data stays in this browser. Last imported: <b>'+E(db.lastImport?AR.fmtStamp(db.lastImport):'never (sample data loaded '+AR.fmtStamp(db.created)+')')+'</b>. Today: '+AR.fmtDate(AR.today())+' (Sydney).</span></div>';
  $('#foot').innerHTML='Account Radar by Autoprod v'+AR.VERSION+' · last saved '+E(AR.fmtStamp(db.updated))+' · works offline · your data stays in this browser; only help reports you choose to send leave it';
};
/* theme */
AR.applyTheme=()=>{const t=AR.db&&AR.db.settings.theme||'auto';const res=t==='auto'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t;document.documentElement.dataset.theme=res;const m=$('meta[name=theme-color]');if(m)m.content=res==='light'?'#f3f6f7':'#071418';};
AR.ACT.theme=()=>{const s=AR.db.settings,cur=document.documentElement.dataset.theme;s.theme=cur==='dark'?'light':'dark';AR.save();AR.applyTheme();AR.toast('Theme: '+s.theme);};
/* modal / toast / tooltip */
AR.modal=(html,o)=>{const m=$('#modal');m.innerHTML='<div class="sheet'+(o&&o.wide?' wide':'')+'" role="dialog" aria-modal="true">'+html+'</div>';m.hidden=false;const f=$('input:not([type=hidden]),select,textarea',m);if(f&&!(o&&o.nofocus)&&matchMedia('(hover:hover)').matches)f.focus();};
AR.closeModal=()=>{const m=$('#modal');m.hidden=true;m.innerHTML='';};
let tt;AR.toast=msg=>{const t=$('#toast');t.textContent=msg;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2600);};
AR.why=txt=>'<span class="why" tabindex="0" role="button" aria-label="How this is calculated" data-tip="'+E(txt)+'">i</span>';
const tip=$('#tip');const showTip=el=>{tip.textContent=el.dataset.tip;tip.hidden=false;const r=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;let x=Math.min(Math.max(8,r.left+r.width/2-w/2),innerWidth-w-8),y=r.bottom+8;if(y+h>innerHeight-8)y=Math.max(8,r.top-h-8);tip.style.left=x+'px';tip.style.top=y+'px';};
document.addEventListener('mouseover',e=>{const w=e.target.closest&&e.target.closest('.why,[data-tip]');if(w)showTip(w);});
document.addEventListener('mouseout',e=>{if(e.target.closest&&e.target.closest('.why,[data-tip]'))tip.hidden=true;});
document.addEventListener('focusin',e=>{const w=e.target.closest&&e.target.closest('.why,[data-tip]');if(w)showTip(w);});
document.addEventListener('focusout',e=>{if(e.target.closest&&e.target.closest('.why,[data-tip]'))tip.hidden=true;});
/* delegation */
document.addEventListener('click',e=>{
  const w=e.target.closest('.why,[data-tip]');if(w){e.preventDefault();showTip(w);return;}tip.hidden=true;
  if(e.target.id==='modal'){AR.closeModal();return;}
  const t=e.target.closest('[data-act]');if(!t)return;const f=AR.ACT[t.dataset.act];if(f){if(t.tagName==='A'&&!t.getAttribute('href'))e.preventDefault();f(t,e);}else console.warn('No action',t.dataset.act);
});
document.addEventListener('input',e=>{const t=e.target.closest('[data-on]');if(t&&AR.ON[t.dataset.on]&&t.dataset.ev!=='change')AR.ON[t.dataset.on](t,e);});
document.addEventListener('change',e=>{const t=e.target.closest('[data-on]');if(t&&AR.ON[t.dataset.on]&&t.dataset.ev==='change')AR.ON[t.dataset.on](t,e);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){AR.closeModal();tip.hidden=true;}});
document.addEventListener('submit',e=>{e.preventDefault();const t=e.target.closest('[data-submit]');if(t&&AR.ACT[t.dataset.submit])AR.ACT[t.dataset.submit](t,e);});
window.addEventListener('hashchange',()=>AR.render());
AR.ACT.more=()=>{AR.modal('<h2>More</h2><div class="list mt">'+NAV.filter(n=>!n[3]).map(n=>'<a class="btn" href="#/'+n[0]+'" data-act="close">'+n[2]+' '+n[1]+'</a>').join('')+'<button class="btn ghost" data-act="theme">◐ Switch light/dark</button></div>',{nofocus:1});};
AR.ACT.close=()=>AR.closeModal();
/* helpers */
AR.copy=async txt=>{try{await navigator.clipboard.writeText(txt);}catch(e){const ta=document.createElement('textarea');ta.value=txt;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');}catch(_){}ta.remove();}AR.toast('Copied to clipboard');};
AR.ACT.copy=t=>{const el=document.querySelector(t.dataset.target);AR.copy(el?(el.value!==undefined&&el.tagName!=='PRE'?el.value:el.textContent):'');};
AR.download=(name,blob)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);};
AR.custOptions=(sel,allLabel)=>(allLabel?'<option value="all"'+(sel==='all'?' selected':'')+'>'+E(allLabel)+'</option>':'')+AR.db.customers.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(c=>'<option value="'+c.id+'"'+(c.id===sel?' selected':'')+'>'+E(c.name)+'</option>').join('');
AR.chipDays=i=>{const b=AR.BUCKET[i.bucket];return '<span class="chip '+b.cls+'" title="'+E(AR.bucketName(i.bucket))+'">'+(i.days<0?(-i.days)+'d ago':i.days===0?'Today':i.days+' days')+'</span>';};
AR.chipWin=i=>i.win?'<span class="chip win" data-tip="NCE cancel/reduce window: seats can only be cancelled or reduced within 7 days (168 hours) of purchase or renewal. This term started '+AR.fmtDate(i.win.termStart)+'; the window closes about '+AR.fmtDate(i.win.closes)+' 12:00 am Sydney time (exact time is in Partner Center)." >⏱ '+i.win.hrs+'h left</span>':'';
AR.fitChip=f=>'<span class="chip '+(f==='High'?'ok':f==='Medium'?'u3':'end')+'">'+f+' fit</span>';
AR.ACT.logcall=t=>{const c=AR.cust(t.dataset.id);AR.modal('<h2>Log contact: '+E(c.name)+'</h2><form data-submit="logsave" data-id="'+c.id+'" class="grid mt"><label class="f">Type<select name="type"><option>call</option><option>email</option><option>meeting</option><option>note</option></select></label><label class="f">What was discussed (optional)<textarea name="text" placeholder="Short summary"></textarea></label><div class="row"><button class="btn pri" type="submit">Save contact</button><button class="btn ghost" type="button" data-act="close">Cancel</button></div><p class="muted small">Sets last contact to today ('+AR.fmtDate(AR.today())+'). Nothing is sent to anyone.</p></form>');};
AR.ACT.logsave=t=>{const f=new FormData(t);AR.logContact(t.dataset.id,f.get('type'),f.get('text'));AR.closeModal();AR.toast('Contact logged');AR.render();};
})();
