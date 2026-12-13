/*! Account Radar by Autoprod v1.0.0 - hand-rolled SVG charts (no libraries, works offline) */
(function(){
'use strict';
const AR=window.AR,E=AR.esc;
const PAL=['#ff6a1a','#14919b','#38bdf8','#a78bfa','#22c55e','#eab308','#f472b6','#94a3b8'];
const short=n=>Math.abs(n)>=1e6?(n/1e6).toFixed(1)+'M':Math.abs(n)>=1e4?Math.round(n/1e3)+'k':Math.abs(n)>=1e3?(n/1e3).toFixed(1)+'k':String(Math.round(n));
const C=AR.charts={pal:PAL,short};
C.empty=m=>'<p class="muted small">'+E(m||'Nothing to chart yet.')+'</p>';
C.barH=(items,o)=>{o=o||{};if(!items.length)return C.empty();const fmt=o.fmt||(v=>AR.money(v)),W=520,rh=30,lw=150,vw=84,h=items.length*rh+6;
  const max=Math.max(...items.map(i=>i.value),1e-9);
  return '<svg viewBox="0 0 '+W+' '+h+'" role="img" aria-label="'+E(o.label||'Bar chart')+'">'+items.map((it,i)=>{const y=i*rh+4,bw=Math.max(2,(W-lw-vw)*it.value/max),col=it.color||PAL[i%PAL.length];
    const lab=it.label.length>24?it.label.slice(0,23)+'…':it.label;
    return '<g class="bar-r"><title>'+E(it.label+': '+fmt(it.value)+(it.note?' ('+it.note+')':''))+'</title><text x="0" y="'+(y+15)+'">'+E(lab)+'</text><rect x="'+lw+'" y="'+y+'" width="'+bw+'" height="20" rx="6" fill="'+col+'"/><text class="v" x="'+(lw+bw+6)+'" y="'+(y+15)+'">'+E(fmt(it.value))+'</text></g>';}).join('')+'</svg>';};
C.col=(items,o)=>{o=o||{};if(!items.length)return C.empty();const fmt=o.fmt||(v=>'$'+short(v)),W=560,H=220,pt=22,pb=30,n=items.length,bw=(W-10)/n,max=Math.max(...items.map(i=>i.value),1e-9);
  return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+E(o.label||'Column chart')+'">'+items.map((it,i)=>{const bh=(H-pt-pb)*it.value/max,x=5+i*bw+bw*0.15,w=bw*0.7,y=H-pb-bh,col=it.color||PAL[0];
    return '<g class="bar-r"><title>'+E(it.label+': '+(o.fmtFull||AR.money)(it.value)+(it.note?' ('+it.note+')':''))+'</title><rect x="'+x+'" y="'+(it.value?y:H-pb-1)+'" width="'+w+'" height="'+(it.value?bh:1)+'" rx="5" fill="'+col+'"/>'+(it.value?'<text class="v" x="'+(x+w/2)+'" y="'+(y-5)+'" text-anchor="middle">'+E(fmt(it.value))+'</text>':'')+'<text x="'+(x+w/2)+'" y="'+(H-10)+'" text-anchor="middle">'+E(it.label)+'</text></g>';}).join('')+'</svg>';};
C.donut=(items,o)=>{o=o||{};const tot=items.reduce((a,i)=>a+i.value,0);if(!tot)return C.empty();const fmt=o.fmt||(v=>AR.money(v)),R=80,r=50,cx=100,cy=100;let a0=-Math.PI/2;
  const arcs=items.map((it,i)=>{const f=it.value/tot,a1=a0+f*2*Math.PI,col=it.color||PAL[i%PAL.length];let d;
    if(f>0.9999)d='M'+(cx-R)+' '+cy+'a'+R+' '+R+' 0 1 0 '+2*R+' 0a'+R+' '+R+' 0 1 0 '+(-2*R)+' 0Zm'+(R-r)+' 0a'+r+' '+r+' 0 1 1 '+2*r+' 0a'+r+' '+r+' 0 1 1 '+(-2*r)+' 0Z';
    else{const p=(a,rr)=>(cx+rr*Math.cos(a)).toFixed(2)+' '+(cy+rr*Math.sin(a)).toFixed(2),lg=f>0.5?1:0;d='M'+p(a0,R)+'A'+R+' '+R+' 0 '+lg+' 1 '+p(a1,R)+'L'+p(a1,r)+'A'+r+' '+r+' 0 '+lg+' 0 '+p(a0,r)+'Z';}
    a0=a1;return '<path class="bar-r" d="'+d+'" fill="'+col+'" fill-rule="evenodd"><title>'+E(it.label+': '+fmt(it.value)+' ('+AR.pct(f)+')')+'</title></path>';}).join('');
  return '<div class="row" style="align-items:center;gap:16px"><svg viewBox="0 0 200 200" style="width:180px;flex:none" role="img" aria-label="'+E(o.label||'Donut chart')+'">'+arcs+'<text x="100" y="97" text-anchor="middle" class="v" style="font-size:15px">'+E(o.centre||fmt(tot))+'</text><text x="100" y="114" text-anchor="middle">'+E(o.sub||'total')+'</text></svg><div class="legend" style="flex:1;flex-direction:column;gap:4px">'+items.map((it,i)=>'<span><i style="background:'+(it.color||PAL[i%PAL.length])+'"></i>'+E(it.label)+' · '+E(fmt(it.value))+' ('+AR.pct(it.value/tot)+')</span>').join('')+'</div></div>';};
C.line=(vals,labels,o)=>{o=o||{};if(vals.length<2)return C.empty('Not enough history yet.');const W=560,H=170,p=26,max=Math.max(...vals)*1.08,min=Math.min(...vals)*0.9,sx=i=>p+(W-2*p)*i/(vals.length-1),sy=v=>H-26-(H-26-14)*(v-min)/((max-min)||1);
  const pts=vals.map((v,i)=>sx(i)+','+sy(v)).join(' ');
  return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+E(o.label||'Trend')+'"><polygon points="'+sx(0)+','+(H-26)+' '+pts+' '+sx(vals.length-1)+','+(H-26)+'" fill="rgba(255,106,26,.15)"/><polyline points="'+pts+'" fill="none" stroke="#ff6a1a" stroke-width="2.5" stroke-linejoin="round"/>'+vals.map((v,i)=>'<g class="bar-r"><title>'+E(labels[i]+': '+AR.money(v))+'</title><circle cx="'+sx(i)+'" cy="'+sy(v)+'" r="4.5" fill="#ff6a1a"/></g>'+(i%2===0||vals.length<7?'<text x="'+sx(i)+'" y="'+(H-8)+'" text-anchor="middle">'+E(labels[i])+'</text>':'')).join('')+'<text class="v" x="'+sx(vals.length-1)+'" y="'+(sy(vals[vals.length-1])-9)+'" text-anchor="end">'+E(AR.money(vals[vals.length-1]))+'</text></svg>';};
C.ring=(pct,label,col)=>'<div class="row" style="gap:12px"><div class="ring" style="--p:'+Math.round(pct*100)+';--c:'+(col||'var(--orange)')+'"><b>'+Math.round(pct*100)+'%</b></div><div class="small muted">'+E(label||'')+'</div></div>';
})();
