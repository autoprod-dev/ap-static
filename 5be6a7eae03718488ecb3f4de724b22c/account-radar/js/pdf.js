/*! Account Radar by Autoprod v1.0.0 - tiny client-side PDF writer for quotes (no libraries, works offline) */
(function(){
'use strict';
const AR=window.AR;
const MAP={'–':0x96,'—':0x97,'‘':0x91,'’':0x92,'“':0x93,'”':0x94,'•':0x95,'…':0x85,'€':0x80};
const enc=s=>{let o='';for(const ch of AR.pdfTx(s==null?'':s)){let c=MAP[ch];if(c==null){const k=ch.charCodeAt(0);c=(k<128||(k>=160&&k<256))?k:(ch==='→'?45:63);}
  if(ch==='→'){o+='->';continue;}o+=(c===40||c===41||c===92)?'\\'+String.fromCharCode(c):String.fromCharCode(c);}return o;};
const cv=document.createElement('canvas').getContext('2d');
const mw=(s,size,bold)=>{cv.font=(bold?'bold ':'')+size+'px Helvetica, Arial, "Liberation Sans", sans-serif';return cv.measureText(AR.pdfTx(s)).width;};
const rgb=h=>{h=(h||'#000000').replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');return[0,2,4].map(i=>(parseInt(h.substr(i,2),16)/255).toFixed(3)).join(' ');};
const wrap=(s,w,size,bold)=>{const out=[];String(s).split(/\n/).forEach(par=>{let line='';par.split(/\s+/).forEach(wd=>{const t=line?line+' '+wd:wd;if(mw(t,size,bold)>w&&line){out.push(line);line=wd;}else line=t;});out.push(line);});return out;};
const loadLogo=url=>new Promise(res=>{if(!url)return res(null);const im=new Image();im.onload=()=>{try{const sc=Math.min(1,500/Math.max(im.width,im.height)),w=Math.max(1,Math.round(im.width*sc)),h=Math.max(1,Math.round(im.height*sc));const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(im,0,0,w,h);
  const b=atob(c.toDataURL('image/jpeg',0.9).split(',')[1]),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);res({w,h,bytes:u});}catch(e){res(null);}};im.onerror=()=>res(null);im.src=url;});
AR.pdfQuote=async q=>{
  const B=AR.db.settings.brand,c=AR.cust(q.custId)||{name:'(no customer)',contacts:[]},T=AR.quoteTotals(q),logo=await loadLogo(B.logo);
  const PW=595,PH=842,M=40,pages=[];let ops,y;
  const col=B.color||'#ff6a1a';
  const txt=(x,yy,s,o)=>{o=o||{};const size=o.size||10;let xx=x;const w=mw(s,size,o.bold);if(o.align==='right')xx=x-w;else if(o.align==='center')xx=x-w/2;
    ops.push('BT /'+(o.bold?'F2':'F1')+' '+size+' Tf '+rgb(o.color||'#1b2a2f')+' rg '+xx.toFixed(2)+' '+(PH-yy).toFixed(2)+' Td ('+enc(s)+') Tj ET');};
  const rect=(x,yy,w,h,color)=>ops.push(rgb(color)+' rg '+x+' '+(PH-yy-h)+' '+w+' '+h+' re f');
  const hline=(yy,color)=>ops.push(rgb(color||'#d9e1e3')+' RG 0.6 w '+M+' '+(PH-yy)+' m '+(PW-M)+' '+(PH-yy)+' l S');
  const newPage=first=>{ops=[];pages.push(ops);rect(0,0,PW,first?96:34,col);
    if(first){if(logo)ops.push('q '+Math.min(130,60*logo.w/logo.h).toFixed(1)+' 0 0 60 '+M+' '+(PH-78)+' cm /Im1 Do Q');
      const lx=logo?M+Math.min(130,60*logo.w/logo.h)+14:M;txt(lx,44,B.name||'Your company',{size:19,bold:true,color:'#ffffff'});txt(lx,62,[B.abn,B.phone,B.email].filter(Boolean).join('  ·  '),{size:8.5,color:'#ffffff'});
      txt(PW-M,46,'QUOTE',{size:26,bold:true,color:'#ffffff',align:'right'});txt(PW-M,64,q.ref||'',{size:10,color:'#ffffff',align:'right'});y=122;}
    else{txt(M,22,(B.name||'')+'  ·  Quote '+(q.ref||''),{size:9.5,bold:true,color:'#ffffff'});y=58;}};
  const tableHead=()=>{rect(M,y-12,PW-2*M,22,'#eef3f4');txt(M+8,y+3,'Item',{size:8.5,bold:true,color:'#4a6168'});txt(360,y+3,'Qty',{size:8.5,bold:true,color:'#4a6168',align:'right'});txt(405,y+3,'Months',{size:8.5,bold:true,color:'#4a6168',align:'right'});txt(480,y+3,'Unit (ex GST)',{size:8.5,bold:true,color:'#4a6168',align:'right'});txt(PW-M-8,y+3,'Total (ex GST)',{size:8.5,bold:true,color:'#4a6168',align:'right'});y+=24;};
  newPage(true);
  txt(M,y,'PREPARED FOR',{size:8,bold:true,color:'#7a8d93'});txt(330,y,'QUOTE DETAILS',{size:8,bold:true,color:'#7a8d93'});y+=16;
  const left=[c.name].concat(c.contacts&&c.contacts[0]?[c.contacts[0].name+(c.contacts[0].role?', '+c.contacts[0].role:''),c.contacts[0].email]:[]).concat(c.domain?[c.domain]:[]);
  txt(M,y,left[0],{size:12.5,bold:true});left.slice(1).forEach((l,i)=>txt(M,y+15+i*13,l,{size:9.5,color:'#4a6168'}));
  [['Reference',q.ref],['Date',AR.fmtDate(q.date)],['Valid until',AR.fmtDate(q.valid)],['Prepared by',AR.db.settings.userName+', '+B.name],['Currency','AUD']].forEach((r,i)=>{txt(330,y+i*14,r[0],{size:9.5,color:'#7a8d93'});txt(PW-M,y+i*14,r[1]||'',{size:9.5,align:'right'});});
  y+=Math.max(left.length*14+8,5*14)+22;
  tableHead();
  (q.lines||[]).forEach(l=>{const m=l.months==null?q.months:l.months,lines=wrap(l.desc||l.sku,PW-M-8-380+170,9.5,false),h=Math.max(1,lines.length)*12.5+10;
    if(y+h>PH-130){newPage(false);tableHead();}
    lines.forEach((t,i)=>txt(M+8,y+i*12.5,t,{size:9.5}));txt(360,y,String(l.qty),{size:9.5,align:'right'});txt(405,y,String(m),{size:9.5,align:'right'});txt(480,y,AR.money(l.sell,2),{size:9.5,align:'right'});txt(PW-M-8,y,AR.money(l.qty*l.sell*m,2),{size:9.5,align:'right',bold:true});
    y+=h-4;hline(y);y+=14;});
  if(y>PH-210){newPage(false);}
  y+=4;const bx=PW-M-230;
  txt(bx,y,'Subtotal (ex GST)',{size:10,color:'#4a6168'});txt(PW-M-8,y,AR.money(T.sell,2),{size:10,align:'right'});y+=17;
  txt(bx,y,'GST ('+AR.db.settings.gst+'%)',{size:10,color:'#4a6168'});txt(PW-M-8,y,AR.money(T.gst,2),{size:10,align:'right'});y+=10;
  rect(bx-8,y,238,28,col);txt(bx,y+18,'Total (incl GST)',{size:11,bold:true,color:'#ffffff'});txt(PW-M-8,y+18,AR.money(T.inc,2),{size:12.5,bold:true,color:'#ffffff',align:'right'});y+=48;
  if(q.notes){txt(M,y,'NOTES',{size:8,bold:true,color:'#7a8d93'});y+=13;wrap(q.notes,PW-2*M,9.5).forEach(t=>{if(y>PH-70){newPage(false);}txt(M,y,t,{size:9.5});y+=12.5;});y+=10;}
  const TERMS=String(B.terms||'').replace(/\s*\(VAT\/GST\)/g,'');if(TERMS){if(y>PH-120)newPage(false);txt(M,y,'TERMS',{size:8,bold:true,color:'#7a8d93'});y+=12;wrap(TERMS,PW-2*M,8).forEach(t=>{if(y>PH-56){newPage(false);}txt(M,y,t,{size:8,color:'#4a6168'});y+=10.5;});}
  pages.forEach((p,i)=>{ops=p;hline(PH-38,'#d9e1e3');txt(M,PH-24,(B.name||'')+' · Quote '+(q.ref||'')+' · prices in AUD',{size:8,color:'#7a8d93'});txt(PW-M,PH-24,'Page '+(i+1)+' of '+pages.length+' · Account Radar v'+AR.VERSION,{size:8,color:'#7a8d93',align:'right'});});
  /* assemble */
  const parts=[];let len=0;const offs=[];
  const push=b=>{if(typeof b==='string'){const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i)&255;b=u;}parts.push(b);len+=b.length;};
  const obj=(n,head,stream)=>{offs[n]=len;push(n+' 0 obj\n'+head+'\n');if(stream){push('stream\n');push(stream);push('\nendstream\n');}push('endobj\n');};
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const base=6,np=pages.length;
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Kids ['+pages.map((_,i)=>(base+2*i)+' 0 R').join(' ')+'] /Count '+np+' >>');
  obj(3,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(4,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  if(logo)obj(5,'<< /Type /XObject /Subtype /Image /Width '+logo.w+' /Height '+logo.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+logo.bytes.length+' >>',logo.bytes);else obj(5,'<< >>');
  pages.forEach((p,i)=>{const s=p.join('\n');obj(base+2*i,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+PW+' '+PH+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>'+(logo?' /XObject << /Im1 5 0 R >>':'')+' >> /Contents '+(base+2*i+1)+' 0 R >>');
    const bytes=new Uint8Array(s.length);for(let k=0;k<s.length;k++)bytes[k]=s.charCodeAt(k)&255;obj(base+2*i+1,'<< /Length '+bytes.length+' >>',bytes);});
  const total=base+2*np,xr=len;let x='xref\n0 '+total+'\n0000000000 65535 f \n';for(let n=1;n<total;n++)x+=String(offs[n]).padStart(10,'0')+' 00000 n \n';
  push(x+'trailer\n<< /Size '+total+' /Root 1 0 R /Info << /Title (Quote '+enc(q.ref)+') /Producer (Account Radar by Autoprod) >> >>\nstartxref\n'+xr+'\n%%EOF');
  return new Blob(parts,{type:'application/pdf'});
};
})();
