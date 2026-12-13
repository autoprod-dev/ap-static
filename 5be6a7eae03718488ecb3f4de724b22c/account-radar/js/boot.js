/*! Account Radar by Autoprod v1.0.0 - start up */
(function(){
'use strict';
const AR=window.AR;
AR.init();AR.applyTheme();
matchMedia('(prefers-color-scheme: light)').addEventListener('change',AR.applyTheme);
AR.render();setTimeout(()=>AR.welcome&&AR.welcome(),400);
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Offline cache not available',e));}
})();
