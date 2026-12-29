'use strict';
const cacheName='sona-shell-54';
const shell=['library.css?v=50','library.js?v=50','mobile.js?v=53','mobile.css?v=53','discovery.js?v=53','discovery.css?v=40','device.js?v=52','plus.js?v=51','requests.js?v=33','insets.js?v=51','insets.css?v=51','./','index.html','manifest.webmanifest?v=54','style.css?v=54','tones.js','tones.css','credits.js?v=40','genre-match.js?v=46','genre-jobs.js','genres.js?v=46','genres.css','app.js?v=54','shared-lyrics.css?v=10','shared-lyrics.js?v=21','videos.css?v=9','spotify.js?v=50','spotify.css?v=5','appearance.css?v=53','appearance.js?v=54','font/manrope-400.woff','font/manrope-700.woff','font/lora-400.woff','font/lora-700.woff','files.js?v=39','lyrics.js?v=39','icons.js?v=54','cards.js?v=54','cards.css?v=17','player.js?v=54','font/400.woff','font/700.woff','art/icon-192.png?v=54','art/icon-512.png?v=54','art/icon-maskable-512.png?v=54','art/sona-mark.png?v=54','art/sona-badge.png?v=54','art/sona-favicon.png?v=54',...['night','dawn','deep','night-sm','dawn-sm','deep-sm'].map(k=>'art/'+k+'.webp')];
const urls=new Set(shell.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await Promise.all(shell.map(async path=>{
 const r=await fetch(path,{cache:'reload'});
 if(r.status===200&&!r.redirected)await cache.put(path,r)
 }));
 await self.skipWaiting()
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('sona-shell-')&&k!==cacheName)await caches.delete(k);
 await self.clients.claim()
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);if(req.method!=='GET'||url.origin!==self.location.origin)return;
 if(urls.has(req.url)){
 event.respondWith((async()=>{
 const cached=await caches.match(req);
 if(req.mode==='navigate'){try{return await fetch(req)}catch{if(cached)return cached;return caches.match('./')}}
 return cached||fetch(req)
 })());return;
 }
 if(url.pathname.startsWith('/api/music/audio/')||url.pathname.startsWith('/api/music/cover/')){
 event.respondWith((async()=>{
  const cache=await caches.open('sona-media-v1'),full=await cache.match(req.url);
  if(!full)return fetch(req);
  const match=/^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range')||'');
  if(!match)return full;
  const blob=await full.blob(),start=Number(match[1]),end=Math.min(blob.size-1,match[2]?Number(match[2]):blob.size-1);
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
  return new Response(blob.slice(start,end+1),{status:206,headers:{'Content-Type':full.headers.get('Content-Type')||'audio/mpeg','Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+blob.size,'Accept-Ranges':'bytes'}})
 })());return
 }
});
