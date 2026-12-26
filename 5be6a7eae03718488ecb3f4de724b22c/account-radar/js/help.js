/*! Account Radar by Autoprod v1.0.2 - AI Help chatbox: instant local answers, and optional issue reports to the Account Radar Bot.
   Privacy: the chat stays in this browser. Only when the user presses "Send to Account Radar Bot to fix" is the typed message sent,
   together with the screen name, app version, screen size, browser name and recent error messages. No customer, quote or account data is read or sent. */
(function(){
'use strict';
const AR=window.AR,E=AR.esc,$=AR.$,$$=AR.$$;
const ENDPOINT='https://account-radar-help-relay.autoprod-help.workers.dev/help';
const KEY='accountRadar.help.v1';
const LOGO='assets/logo-64.png';

/* ---------- recent error buffer (messages only, scrubbed) ---------- */
const errs=[];
const scrub=s=>String(s==null?'':s).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g,'[email]').replace(/\b\d{5,}\b/g,'[number]').replace(/https?:\/\/[^\s)]+/g,u=>u.split('?')[0]).slice(0,240);
function pushErr(kind,msg){errs.push(new Date().toISOString().slice(11,19)+' '+kind+': '+scrub(msg));if(errs.length>10)errs.shift();}
window.addEventListener('error',e=>pushErr('error',(e.message||'script error')+(e.filename?' @ '+String(e.filename).split('/').pop()+':'+e.lineno:'')));
window.addEventListener('unhandledrejection',e=>pushErr('promise',e.reason&&(e.reason.message||e.reason)));
const cErr=console.error;console.error=function(){try{pushErr('console',Array.from(arguments).map(a=>a&&a.message?a.message:typeof a==='object'?JSON.stringify(a):a).join(' '));}catch(_){}return cErr.apply(console,arguments);};
AR.helpErrors=()=>errs.slice();

/* ---------- state ---------- */
let st={msgs:[],mode:'chat'};
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&Array.isArray(s.msgs))st.msgs=s.msgs.slice(-60);}catch(_){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({msgs:st.msgs.slice(-60)}));}catch(_){}};
const uid=()=>Math.random().toString(36).slice(2,9);
function ticket(){const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',b=new Uint8Array(4);crypto.getRandomValues(b);return 'AR-'+Array.from(b,x=>a[x%a.length]).join('');}
const screenName=()=>{const r=AR.route();return r.name+(r.arg?'/'+r.arg.replace(/[^\w-]/g,''):'');};

/* ---------- instant local helper ---------- */
const FAQ=[
 {k:['import','upload','csv','excel','xlsx','partner center','paste','file','smart import'],a:'<b>Importing your data:</b> open <a href="#/import" data-help-nav>Smart Import</a> and drop in one or many files (Excel, CSV from Partner Center, price lists, contacts) or paste from a spreadsheet. It works out what each file is and matches the columns, which you can change before importing. Duplicates are merged, and <b>Undo</b> reverses the last import.'},
 {k:['sample','made up','made-up','clear','demo','example data'],a:'<b>Sample data:</b> the app starts with made-up sample companies. The first time you import, paste or restore your own data, the samples clear themselves. You will see "Sample data removed, your data imported", and <b>Undo</b> brings them back if needed. Your settings are kept.'},
 {k:['cancel window','cancel','cancellation','nce','168','72','marketplace','adobe vip','window'],a:'<b>Cancel windows:</b> on <a href="#/renewals" data-help-nav>Renewals</a>, each subscription shows a live countdown while its cancel/reduce window is open. Microsoft NCE: 7 days (168 hours) from purchase or renewal. Marketplace: 72 hours. Perpetual licences: 30 days. Adobe VIP: up to 3 days before the anniversary. Home lists the ones closing soonest under "Who to call today".'},
 {k:['renewal','renew','expir','end date','price rise','bucket','30/60/90'],a:'<b>Renewals:</b> the <a href="#/renewals" data-help-nav>Renewals</a> page lists subscriptions by end date with 30 / 60 / 90 day colours, the cancel-window countdown and price-rise flags. Use the filters to narrow by customer, vendor or bucket.'},
 {k:['quote','vat','gst','tax','margin','pdf','proposal'],a:'<b>Quotes:</b> in <a href="#/quotes" data-help-nav>Quotes</a>, pick a customer and add lines (or paste from Excel). Margin and tax update straight away. The default is PHP with 12% VAT; you can switch to AUD with 10% GST in <a href="#/settings" data-help-nav>Settings</a>. Then save a branded PDF or copy the ready email. Status goes Draft, Licensing review, Sent, Won or Lost.'},
 {k:['upsell','unused','seat','upgrade','copilot','cross','opportunity idea'],a:'<b>Upsell:</b> the <a href="#/upsell" data-help-nav>Upsell</a> page finds unused seats, plan upgrades, Copilot candidates, security add-ons and Windows 10 devices, with an estimated value. Tap the small <b>i</b> to see how a value was worked out, and use "Add to quote" to turn an idea into a quote.'},
 {k:['note','meeting','minutes','follow-up','follow up','action'],a:'<b>Notes:</b> paste your meeting notes on the <a href="#/notes" data-help-nav>Notes</a> page. It writes a short summary, pulls out the action items and drafts a follow-up email for you to copy. It never sends anything.'},
 {k:['backup','restore','lose','lost data','export data','download backup'],a:'<b>Backup:</b> your data lives only in this browser. Go to <a href="#/settings" data-help-nav>Settings</a> and tap <b>Download backup (JSON)</b> about once a week. To bring it back, use <b>Restore backup</b> on the same page.'},
 {k:['dark','light','theme','mode','colour','color'],a:'<b>Theme:</b> tap <b>◐ Theme</b> at the bottom of the side menu (or in <b>More</b> on a phone) to switch light and dark. In Settings you can also choose "Match device".'},
 {k:['currency','php','aud','peso','dollar'],a:'<b>Currency:</b> the default is PHP (₱) with 12% VAT. Settings has an AUD preset with 10% GST. Presets change the symbol, tax and time zone; they do not convert amounts.'},
 {k:['who to call','home','priority','priorities','score','today'],a:'<b>Who to call today:</b> Home ranks your customers by cancel windows, renewals, upsell value, overdue actions and how long since you last spoke. Tap the small <b>i</b> to see the working, and <b>Log call</b> after you speak to someone.'},
 {k:['customer','profile','health','account page'],a:'<b>Customers:</b> <a href="#/customers" data-help-nav>Customers</a> lists every account with a health score. Open one to see contacts, spend, seat use, renewals, quotes, actions and activity.'},
 {k:['pipeline','forecast','target','deal'],a:'<b>Pipeline:</b> move deals from Lead to Won, and see monthly and quarterly targets, forecast and win rate. <a href="#/analytics" data-help-nav>Analytics</a> has the charts.'},
 {k:['offline','install','home screen','phone app'],a:'<b>Offline and install:</b> the app works offline once loaded. To install it, on a phone tap Share (iPhone) or the menu (Android), then <b>Add to Home Screen</b>. On a laptop, use the install icon in the address bar.'},
 {k:['privacy','private','sent','upload data','secure','where is my data'],a:'<b>Privacy:</b> your customers, quotes and figures stay in this browser and are never uploaded. The only thing that ever leaves is a help report you choose to send from this chat, and it carries just your message plus technical details (screen, version, screen size, browser, recent errors).'},
 {k:['print','share'],a:'<b>Print and Share:</b> most pages have Print (or Save as PDF) and Share buttons at the top right. On a phone, Share opens your usual share menu.'},
 {k:['hello','hi ','hey','help me','what can you'],a:'Hi! I can answer how-to questions about Account Radar, or pass a problem or idea to the Account Radar Bot to fix. Try one of the buttons below, or just type.'}
];
const ISSUE=/\b(broken|bug|crash|crashes|error|errors|overlap|overlapping|not working|doesn'?t work|does not work|won'?t|can'?t|cannot|stuck|freeze|frozen|blank|missing|wrong|glitch|cut off|clipp?ed|layout|misaligned|fail|fails|failed|problem|issue)\b/i;
const FEATURE=/\b(feature|suggest|suggestion|would be (nice|good|great)|please add|can you add|could you add|request|wish|it would help)\b/i;
const LAYOUT=/\b(overlap|overlapping|layout|cut off|clipp?ed|misaligned|off ?screen|too (small|big|wide)|not fitting|doesn'?t fit|does not fit|hidden behind|phone|mobile)\b/i;
function categorise(t){if(FEATURE.test(t)&&!ISSUE.test(t))return 'feature';if(ISSUE.test(t))return LAYOUT.test(t)?'layout':'bug';return 'question';}
function answer(t){const q=' '+t.toLowerCase()+' ';let best=null,bs=0;for(const f of FAQ){let s=0;for(const k of f.k)if(q.includes(k))s+=k.length;if(s>bs){bs=s;best=f;}}return best?best.a:null;}

/* ---------- rendering ---------- */
const STARTERS=[['How do I import my data?','q'],['How do cancel windows work?','q'],['Something looks broken / layout issue','layout'],['Request a fix or feature','feature']];
function root(){let r=$('#helpRoot');if(!r){r=document.createElement('div');r.id='helpRoot';document.body.appendChild(r);}return r;}
function mountLauncher(){
  const r=root();
  if(!$('#helpFab')){const b=document.createElement('button');b.id='helpFab';b.type='button';b.setAttribute('aria-label','Open AI Help');b.setAttribute('aria-haspopup','dialog');b.innerHTML='<img src="'+LOGO+'" alt="" width="26" height="26"><span>AI Help</span>';b.addEventListener('click',()=>open());r.appendChild(b);}
  if(!$('#helpPanel')){const p=document.createElement('section');p.id='helpPanel';p.hidden=true;p.setAttribute('role','dialog');p.setAttribute('aria-modal','false');p.setAttribute('aria-label','AI Help');r.appendChild(p);}
  if(!$('#helpDock')){const d=document.createElement('div');d.id='helpDock';d.className='help-dock';$('#side').insertBefore(d,$('.side-foot'));}
  if(!$('#mbrand')){const m=document.createElement('div');m.id='mbrand';m.className='brand';m.innerHTML='<a class="brand" href="#/home"><img src="assets/logo-128.png" alt="" width="34" height="34"><span>Account Radar<small>by Autoprod</small></span></a><span class="sp"></span><button class="btn ghost sm" data-act="theme" aria-label="Switch theme">◐</button>';const main=$('#main');main.insertBefore(m,main.firstChild);}
}
function msgHtml(m,i){
  if(m.role==='user')return '<div class="hm user"><div class="hb">'+E(m.text)+'</div></div>';
  let h='<div class="hm bot"><img class="hav" src="'+LOGO+'" alt="" width="26" height="26"><div class="hb">'+m.html;
  if(m.offer&&!m.sent)h+='<div class="hrep"><label class="small">Type of report <select data-help-cat="'+i+'"><option value="bug"'+(m.cat==='bug'?' selected':'')+'>Something is broken</option><option value="layout"'+(m.cat==='layout'?' selected':'')+'>Layout / display problem</option><option value="feature"'+(m.cat==='feature'?' selected':'')+'>Fix or feature request</option><option value="question"'+(m.cat==='question'?' selected':'')+'>Question</option></select></label><button class="btn sm pri" data-help-send="'+i+'">Send to Account Radar Bot to fix</button></div>';
  if(m.sent)h+='<div class="small hsent">✓ Sent as ticket #'+E(m.sent)+'</div>';
  h+='</div></div>';return h;
}
function renderPanel(){
  const p=$('#helpPanel');if(!p)return;
  const report=st.mode==='report';
  p.innerHTML='<header class="hh"><img src="'+LOGO+'" alt="" width="34" height="34"><div><b>AI Help</b><small>'+(navigator.onLine?'Instant answers · reports go to the Account Radar Bot':'Offline · answers still work')+'</small></div><span class="sp"></span><button class="btn ghost sm" data-help="clear" title="Clear chat">Clear chat</button><button class="btn ghost sm" data-help="close" aria-label="Close AI Help">✕</button></header>'+
   '<div class="hmodes" role="tablist"><button role="tab" aria-selected="'+(!report)+'" class="hmode'+(!report?' on':'')+'" data-help="mode-chat">Ask a question</button><button role="tab" aria-selected="'+report+'" class="hmode'+(report?' on':'')+'" data-help="mode-report">Report an issue / request a fix</button></div>'+
   '<div class="hlog" id="helpLog" aria-live="polite">'+(st.msgs.length?st.msgs.map(msgHtml).join(''):'<div class="hm bot"><img class="hav" src="'+LOGO+'" alt="" width="26" height="26"><div class="hb">Hi! I\'m the Account Radar helper. Ask me how something works, or tell me about a problem and I\'ll pass it to the Account Radar Bot to fix.<div class="hstart">'+STARTERS.map((s,i)=>'<button class="chipbtn" data-help-start="'+i+'">'+E(s[0])+'</button>').join('')+'</div></div></div>')+'</div>'+
   '<form class="hform" id="helpForm"><label class="sr" for="helpInput">'+(report?'Describe the issue or idea':'Ask a question')+'</label><textarea id="helpInput" rows="2" maxlength="2000" placeholder="'+(report?'Describe what happened, and on which screen…':'Ask about imports, renewals, quotes…')+'"></textarea><button class="btn pri" type="submit">'+(report?'Review report':'Send')+'</button></form>'+
   '<p class="hpriv small">Chat stays on this device. A report is sent only when you tap <b>Send to Account Radar Bot to fix</b>, and it includes your message, the screen name, app version, screen size, browser and recent error messages. Never your customers, quotes or figures.</p>';
  const log=$('#helpLog');if(log)log.scrollTop=log.scrollHeight;
}
function open(mode){mountLauncher();if(mode)st.mode=mode;const p=$('#helpPanel');renderPanel();p.hidden=false;document.body.classList.add('help-open');$('#helpFab').setAttribute('aria-expanded','true');setTimeout(()=>{const i=$('#helpInput');if(i&&matchMedia('(hover:hover)').matches)i.focus();},50);}
function close(){const p=$('#helpPanel');if(p)p.hidden=true;document.body.classList.remove('help-open');const f=$('#helpFab');if(f){f.setAttribute('aria-expanded','false');f.focus({preventScroll:true});}}
AR.help={open,close};

function addUser(text){st.msgs.push({id:uid(),role:'user',text});}
function addBot(html,extra){st.msgs.push(Object.assign({id:uid(),role:'bot',html},extra||{}));}
function handle(text){
  text=text.trim();if(!text)return;addUser(text);
  const cat=categorise(text);
  if(st.mode==='report'){
    addBot('Thanks. Here is what will be sent to the Account Radar Bot:<div class="hquote">'+E(text)+'</div>Screen: <b>'+E(screenName())+'</b> · app v'+E(AR.VERSION)+' · '+innerWidth+'×'+innerHeight+(errs.length?' · '+errs.length+' recent error'+(errs.length>1?'s':''):'')+'. No customer or quote data is included.',{offer:true,cat:cat==='question'?'bug':cat,text});
  }else if(ISSUE.test(text)||FEATURE.test(text)){
    const a=answer(text);
    addBot((a?a+'<br><br>':'')+'If something isn\'t working as it should, or you\'d like a change, I can pass this to the Account Radar Bot. It will investigate, fix it and update Gerard.',{offer:true,cat,text});
  }else{
    const a=answer(text);
    if(a)addBot(a,{offer:true,cat:'question',text,soft:true});
    else addBot('I\'m not sure about that one. I can help with imports, sample data, renewals and cancel windows, quotes and tax, upsell, notes, backups, themes and privacy. If this is a problem or an idea, send it to the Account Radar Bot.',{offer:true,cat:'question',text});
  }
  save();renderPanel();
}

async function sendReport(i){
  const m=st.msgs[i];if(!m||m.sent)return;
  const sel=$('[data-help-cat="'+i+'"]');const cat=sel?sel.value:(m.cat||'question');
  if(!navigator.onLine){addBot('You seem to be offline, so the report wasn\'t sent. Your message is saved here. Try again when you\'re back online.',{offer:false});save();renderPanel();const b=$('[data-help-send="'+i+'"]');return;}
  const btn=$('[data-help-send="'+i+'"]');if(btn){btn.disabled=true;btn.textContent='Sending…';}
  const tid=ticket();
  const payload={ticketId:tid,category:cat,message:String(m.text||'').slice(0,2000),screen:screenName(),appVersion:'v'+AR.VERSION,viewport:innerWidth+'x'+innerHeight,userAgent:navigator.userAgent.slice(0,300),recentErrors:errs.slice(-10),ignore:false};
  try{
    const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),15000);
    const r=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:ctl.signal});
    clearTimeout(to);
    let j={};try{j=await r.json();}catch(_){}
    if(r.ok&&j.ok){const id=j.ticketId||tid;m.sent=id;addBot('<b>Sent to Account Radar Bot — Ticket #'+E(id)+'.</b> It\'s been notified to investigate, fix, and update Gerard.');}
    else if(r.status===429){const mins=Math.ceil((+j.retryAfter||600)/60);addBot('You\'ve sent several reports in a short time, so this one wasn\'t sent. Your message is saved here. Please try again in about '+mins+' minute'+(mins===1?'':'s')+'.');}
    else if(r.status===403){addBot('Sorry, the report couldn\'t be sent from this address. Your message is saved here. Please open Account Radar from its usual link and try again.');}
    else addBot('Sorry, the report couldn\'t be delivered right now'+(j.error?' ('+E(j.error)+')':'')+'. Your message is saved here, so please try again in a little while.',{ });
  }catch(e){addBot(navigator.onLine?'Sorry, the report couldn\'t be delivered right now. Your message is saved here, so please try again in a little while.':'You seem to be offline, so the report wasn\'t sent. Try again when you\'re back online.');}
  // keep the failed report offer available for retry
  save();renderPanel();
}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-help],[data-help-start],[data-help-send],[data-help-open],[data-help-nav]');if(!t)return;
  if(t.hasAttribute('data-help-nav')){close();return;}
  e.preventDefault();
  if(t.hasAttribute('data-help-open')){AR.closeModal&&AR.closeModal();open(t.dataset.helpOpen||undefined);return;}
  if(t.hasAttribute('data-help-start')){const s=STARTERS[+t.dataset.helpStart];if(s[1]==='q'){handle(s[0]);}else{st.mode='report';renderPanel();const inp=$('#helpInput');if(inp){inp.value=s[1]==='layout'?'Something looks broken on the '+screenName()+' screen: ':'I would like to request: ';inp.focus();}st.msgs.length||0;}return;}
  if(t.hasAttribute('data-help-send')){sendReport(+t.dataset.helpSend);return;}
  const a=t.dataset.help;
  if(a==='close')close();
  else if(a==='clear'){st.msgs=[];save();renderPanel();}
  else if(a==='mode-chat'){st.mode='chat';renderPanel();}
  else if(a==='mode-report'){st.mode='report';renderPanel();const inp=$('#helpInput');if(inp)inp.focus();}
});
document.addEventListener('submit',e=>{if(e.target&&e.target.id==='helpForm'){e.preventDefault();const i=$('#helpInput');const v=i.value;i.value='';handle(v);}});
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target&&e.target.id==='helpInput'&&!e.shiftKey){e.preventDefault();const v=e.target.value;e.target.value='';handle(v);}
  if(e.key==='Escape'){const p=$('#helpPanel');if(p&&!p.hidden)close();}
});
window.addEventListener('online',()=>{const p=$('#helpPanel');if(p&&!p.hidden)renderPanel();});
window.addEventListener('offline',()=>{const p=$('#helpPanel');if(p&&!p.hidden)renderPanel();});

/* ---------- entry points in Settings / Start here / More ---------- */
const HELP_CARD='<div class="card mt helpcard" id="helpCard"><div class="row"><img src="'+LOGO+'" alt="" width="40" height="40" style="border-radius:10px"><div><h2>AI Help</h2><p class="small muted" style="margin:2px 0 0">Ask how something works, or report a problem or idea. Reports go to the Account Radar Bot, which fixes issues and updates Gerard.</p></div><span class="sp"></span><button class="btn pri" data-help-open="chat">Open AI Help</button><button class="btn" data-help-open="report">Report an issue</button></div></div>';
if(AR.VIEWS.settings){const s0=AR.VIEWS.settings;AR.VIEWS.settings=function(a){return s0.call(this,a)+HELP_CARD;};}
if(AR.VIEWS.start){const s1=AR.VIEWS.start;AR.VIEWS.start=function(a){return s1.call(this,a)+HELP_CARD;};}
if(AR.ACT.more){const m0=AR.ACT.more;AR.ACT.more=function(){m0.apply(this,arguments);const l=$('#modal .list');if(l&&!$('#modal [data-help-open]')){const b=document.createElement('button');b.className='btn';b.setAttribute('data-help-open','chat');b.innerHTML='<img src="'+LOGO+'" alt="" width="18" height="18" style="border-radius:5px;vertical-align:-4px"> AI Help';l.insertBefore(b,l.firstChild);}};}

mountLauncher();
/* Keep the AI Help button out of the content: phones/tablets -> top brand bar, desktop -> bottom of the side menu */
const mqSmall=matchMedia('(max-width: 820px)');
const placeFab=()=>{const f=$('#helpFab');if(!f)return;const dest=mqSmall.matches?$('#mbrand'):$('#helpDock');if(dest&&f.parentElement!==dest)dest.appendChild(f);};
mqSmall.addEventListener('change',placeFab);placeFab();
/* lift the AI Help button above the Quote builder pinned total on small phones */
const syncStick=()=>{const q=$('#qstick');const on=!!q&&getComputedStyle(q).display!=='none'&&AR.route().name==='quotes'&&innerWidth<=560;document.body.classList.toggle('qstick-on',on);};
new MutationObserver(syncStick).observe($('#view'),{childList:true,subtree:true});
window.addEventListener('hashchange',()=>setTimeout(syncStick,0));window.addEventListener('resize',syncStick);setTimeout(syncStick,0);
})();
