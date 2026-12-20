'use strict';
const cacheName='sona-shell-7';
const shell=['./','index.html','manifest.webmanifest','style.css?v=3','app.js?v=7','spotify.js?v=5','spotify.css?v=5','appearance.css?v=4','appearance.js?v=5','font/manrope-400.woff','font/manrope-700.woff','font/lora-400.woff','font/lora-700.woff','files.js','icons.js','player.js?v=5','font/400.woff','font/700.woff','art/icon-192.png','art/icon-512.png',...['night','dawn','deep','night-sm','dawn-sm','deep-sm',1,2,3,4,5,6,7,8,9].map(k=>'art/'+k+'.webp')];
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
 if(!/\/music\/[1-9]\.mp3$/.test(url.pathname))return;
 event.respondWith((async()=>{
 const cache=await caches.open(cacheName);
 let full=await cache.match(req.url);
 if(!full){
 full=await fetch(req.url);
 if(full.status!==200||full.redirected)return full;
 try{await cache.put(req.url,full.clone())}catch{}
 }
 const match=/^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range')||'');
 if(!match)return full;
 const blob=await full.blob(),start=Number(match[1]),end=Math.min(blob.size-1,match[2]?Number(match[2]):blob.size-1);
 if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
 return new Response(blob.slice(start,end+1),{status:206,headers:{'Content-Type':'audio/mpeg','Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+blob.size,'Accept-Ranges':'bytes'}})
 })())
});
