'use strict';
const cacheName='sona-shell-38';
const shell=['device.js?v=36','plus.js?v=38','requests.js?v=33','insets.js?v=37','insets.css?v=37','./','index.html','manifest.webmanifest','style.css?v=38','tones.js','tones.css','credits.js?v=34','app.js?v=38','shared-lyrics.css?v=10','shared-lyrics.js?v=21','videos.css?v=9','spotify.js?v=33','spotify.css?v=5','appearance.css?v=17','appearance.js?v=36','font/manrope-400.woff','font/manrope-700.woff','font/lora-400.woff','font/lora-700.woff','files.js?v=34','lyrics.js?v=38','icons.js?v=38','cards.js?v=24','cards.css?v=17','player.js?v=35','font/400.woff','font/700.woff','art/icon-192.png','art/icon-512.png',...['night','dawn','deep','night-sm','dawn-sm','deep-sm'].map(k=>'art/'+k+'.webp')];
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
