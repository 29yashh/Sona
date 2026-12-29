'use strict';
// Lyrics and offline copies belong to this browser. No audio is sent to LRCLIB.
window.sonaLyrics=(()=>{
 let database;
 const memory=new Map(),pending=new Map(),downloads=new Map(),misses=new Map();
 let nextRequest=0,queue=Promise.resolve();
 function request(url){
  const run=queue.then(async()=>{
   const wait=nextRequest-Date.now();if(wait>0)await new Promise(r=>setTimeout(r,wait));
   const response=await fetch(url,{signal:AbortSignal.timeout(12000)});
   const retry=Number(response.headers.get('Retry-After'));
   nextRequest=Date.now()+((response.status===429||response.status===503)&&retry>0?retry*1000:500);
   return response
  });
  queue=run.catch(()=>{});return run
 }
 const open=()=>database||(database=new Promise((resolve,reject)=>{
  const r=indexedDB.open('sona-extras',1);
  r.onupgradeneeded=()=>{for(const n of ['lyrics','offline'])r.result.createObjectStore(n)};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Storage blocked'))
 }));
 async function store(name,action,key,value){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(name,action==='get'||action==='getAll'?'readonly':'readwrite');
   const s=tx.objectStore(name),r=action==='put'?s.put(value,key):action==='getAll'?s.getAll():s[action](key);
   tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(tx.error)
  })
 }
 const key=s=>JSON.stringify([s.id,s.name,s.artist,s.album,Math.round(s.duration||0)]);
 async function cached(s){
  const k=key(s);if(memory.has(k))return memory.get(k);
  try{const v=await store('lyrics','get',k);if(v){memory.set(k,v);return v}}catch{}
  return ''
 }
 const errors=new Map();
 function title(s){
  let name=s.name.replace(/\.(mp3|m4a|wav|flac)$/i,'').replace(/_/g,' ').trim()
   .replace(/^(?:track\s*)?\d{1,3}(?:[.)]\s+|\s*[-–—]\s+)(?=\S)/i,'')
   .replace(/\s*\[[\w -]{11}\]\s*$/,'')
   .replace(/\s*(?:[(\[]\s*(?:(?:official|music|full)\s+)*(?:audio|video|visuali[sz]er|lyrics?|lyric video)\b|latest punjabi songs\b).*$/i,'')
   .replace(/\s+[-–—|]\s*$/,'').trim();
  const parts=name.split(/\s+[-–—|]\s+/);
  const artist=s.artist.split(/\/|,|;| & | feat\. | x /i)[0].trim().toLowerCase();
  const credit=parts.findIndex(v=>artist&&v.toLowerCase().includes(artist));
  if(parts.length>1&&credit===0)name=parts.at(-1);
  else if(credit>0)name=parts.slice(0,credit).join(' - ');
  return name.trim()||s.name;
 }
 const norm=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
 const names=x=>String(x||'').split(/\/|,|;| & | feat\.? | ft\.? | x /i).map(norm).filter(Boolean);
 const artistMatch=(candidate,artist)=>norm(candidate)===norm(artist)||names(candidate).some(x=>names(artist).includes(x));
 const lyrics=x=>[x?.syncedLyrics,x?.plainLyrics].find(v=>typeof v==='string'&&v.trim())?.slice(0,100000)||'';
 async function lookup(s){
  const name=title(s);
  const query=new URLSearchParams({track_name:name,artist_name:s.artist});
  const exact=new URLSearchParams(query);
  if(s.album&&!['Singles','Unknown album'].includes(s.album))exact.set('album_name',s.album);
  if(s.duration>0)exact.set('duration',String(Math.round(s.duration)));
  const routes=['get?'+exact,'search?'+query,'search?'+new URLSearchParams({q:name+' '+s.artist.split(/\/|,|;| & | feat\. | x /i)[0]})];
  if(s.artist.includes('/')){
   const parts=s.artist.split('/').map(v=>v.trim()).filter(Boolean).slice(0,4)
   routes.splice(1,1,...parts.map(artist_name=>'search?'+new URLSearchParams({track_name:name,artist_name})))
  }
  let plain='';
  for(const route of routes){
   let r;
   try{r=await request('https://lrclib.net/api/'+route)}catch(e){if(plain)return plain;throw e}
   if(r.status===404||r.status===400||r.status===422)continue;
   if(!r.ok&&plain)return plain;
   if(!r.ok)throw Object.assign(Error(),{status:r.status});
   const data=await r.json();
   if(!Array.isArray(data)){
    if(lyrics(data)&&!data.trackName&&!data.artistName)return lyrics(data);
    if(lyrics(data)&&norm(data.trackName)===norm(name)&&artistMatch(data.artistName,s.artist)){
     if(data.syncedLyrics?.trim())return lyrics(data);
     plain=lyrics(data)
    }
    continue;
   }
   const diff=x=>s.duration&&x.duration?Math.abs(s.duration-x.duration):0;
   const matches=data.filter(x=>norm(x.trackName)===norm(name)&&
    artistMatch(x.artistName,s.artist)&&diff(x)<=20&&lyrics(x));
   matches.sort((a,b)=>Number(!!b.syncedLyrics)-Number(!!a.syncedLyrics)||diff(a)-diff(b));
   if(matches.length){
    if(matches[0].syncedLyrics?.trim())return lyrics(matches[0]);
    plain=plain||lyrics(matches[0])
   }
   if(plain)return plain;
  }
  return plain;
 }
 async function prepare(s,force=false){
  if(!s)return '';
  const k=key(s);
  if(!s.name||!s.artist||s.artist==='Unknown artist'){errors.set(k,'Add a song title and artist first.');return ''}
  const prior=await cached(s);if(prior&&!force)return prior;
  if(!navigator.onLine){errors.set(k,'Offline. Only saved lyrics are available.');return ''}
  if(!force&&Date.now()<(misses.get(k)||0))return '';
  if(pending.has(k))return pending.get(k);
  errors.delete(k);
  const task=(async()=>{
   try{
    const value=await lookup(s);
    if(!value){misses.set(k,Date.now()+300000);errors.set(k,'No lyrics found for “'+title(s)+'” by '+s.artist+'.');return ''}
    memory.set(k,value);misses.delete(k);
    try{await store('lyrics','put',k,value)}catch{}
    return value
   }catch(e){
    errors.set(k,e.status===429?'Too many requests. Try again later.':e.name==='TimeoutError'?'Lyrics request timed out. Retry.':'Could not reach the lyrics service. Try again later.');
    return ''
   }
  })();
  pending.set(k,task);try{return await task}finally{pending.delete(k)}
 }
 async function offlineList(){try{return await store('offline','getAll')}catch{return []}}
 async function download(s){
  if(!s.shared)throw Error('Only shared tracks need an offline copy.');
  if(downloads.has(s.id))return downloads.get(s.id);
  const task=(async()=>{
   const cache=await caches.open('sona-media-v1');
   const r=await fetch(s.source);if(r.status!==200||r.redirected)throw Error('Could not download audio.');
   await cache.put(s.source,r);
   if(s.art)try{const art=await fetch(s.art);if(art.ok&&!art.redirected)await cache.put(s.art,art)}catch{}
   await prepare(s);
   const {lyrics,file,...metadata}=s;
   await store('offline','put',s.id,metadata)
  })();
  downloads.set(s.id,task);try{return await task}finally{downloads.delete(s.id)}
 }
 async function remove(s){
  const cache=await caches.open('sona-media-v1');
  const others=(await offlineList()).filter(t=>t.id!==s.id);
  if(!others.some(t=>t.source===s.source))await cache.delete(s.source);
  if(s.art&&!others.some(t=>t.art===s.art))await cache.delete(s.art);
  await store('offline','delete',s.id)
 }
 return {title,error:s=>errors.get(key(s)),cached,prepare,offlineList,download,remove}
})();
