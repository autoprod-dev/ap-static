/* Account Radar by Autoprod v1.0.0 - offline cache */
const V='account-radar-v1.0.1';
const FILES=['./','index.html','css/app.css','js/core.js','js/seed.js','js/csv.js','js/charts.js','js/pdf.js','js/ui.js','js/views1.js','js/views2.js','js/views3.js','js/features.js','js/smartimport.js','js/tools.js','js/sample.js','js/boot.js','manifest.webmanifest','sample-files/index.json','assets/logo.png','assets/favicon.png','assets/apple-touch-icon.png','assets/icon-192.png','assets/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(FILES.map(f=>c.add(f).catch(()=>{})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k.startsWith('account-radar')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(r=>{if(r.ok&&new URL(e.request.url).origin===location.origin){const cp=r.clone();caches.open(V).then(c=>c.put(e.request,cp));}return r;}).catch(()=>caches.match(e.request).then(m=>m||caches.match('index.html'))));});
