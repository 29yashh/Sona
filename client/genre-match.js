globalThis.genreMatch=(()=>{
 const norm=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
 const credits=x=>x.split(/\s*(?:[,;/&]|\b(?:feat|ft|featuring)\.?\s+)\s*/i).map(norm).filter(Boolean).sort().join('|');
 const key=t=>JSON.stringify([t.name,t.artist,t.album,t.duration,t.isrc,t.released,t.genre]);
 const day=86400000;
 async function ask(params){
  const res=await fetch('/api/genre',{method:'POST',headers:{'Content-Type':'application/json','x-sona-edit':'1'},body:JSON.stringify(params),signal:AbortSignal.timeout(16000)});
  const data=await res.json();
  if(!res.ok)throw Object.assign(Error('provider'),{wait:data.wait,status:res.status});
  return data
 }
 async function match(t,request=ask){
  const title=t.name,artist=t.artist,album=norm(t.album);
  if([title,artist].some(x=>!norm(x)||x.length>180||/^(unknown( artist| title)?|untitled|track \d+)$/i.test(norm(x))||/@|https?:|[\\]|\/storage\//i.test(x)))return {status:'incomplete'};
  const result=await request({kind:'search',title,artist});
  if(result.count>result.rows.length)return {status:'ambiguous'};
  const candidates=[];
  for(const r of result.rows){
   if(norm(r.title)!==norm(title)||credits(r.artists.map(a=>a.name).join(';'))!==credits(artist))continue;
   if(/\b(live|mix|remix|cover|edit|acoustic|instrumental|karaoke|demo|version|remaster\w*|radio|unplugged|sped|slowed)\b/i.test(r.note||''))continue;
   const delta=t.duration>0&&r.length>0?Math.abs(t.duration-r.length/1000):null;
   if(delta!==null&&delta>3)continue;
   const known=album&&!['unknown album','singles','single'].includes(album);
   const albums=known?r.albums.filter(a=>norm(a.name)===album):[];
   if(known&&!albums.length)continue;
   const year=/^\d{4}/.exec(t.released||'')?.[0];
   if(year&&albums.length&&albums.every(a=>a.date&&!a.date.startsWith(year)))continue;
   const isrc=String(t.isrc||'').toUpperCase().replace(/-/g,'');
   if(delta===null&&!isrc)continue;
   candidates.push({r,delta,albums,isrc})
  }
  if(candidates.length!==1)return {status:candidates.length?'ambiguous':'no match'};
  const {r,delta,albums,isrc}=candidates[0],evidence={recording:r.id,delta,album:!!albums.length};
  const rec=await request({kind:'recording',id:r.id});
  if(isrc&&!rec.isrcs.includes(isrc))return {...evidence,status:'unverified identifier'};
  const labels=raw=>sonaGenres.classify(raw.join(';'));
  if(rec.genres.length)return {...evidence,raw:rec.genres,labels:labels(rec.genres),status:labels(rec.genres).length?'recording':'unsupported'};
  const groups=[...new Set(albums.map(a=>a.group).filter(Boolean))];
  if(groups.length===1&&r.artists.length===1&&r.artists[0].id){
   const release=await request({kind:'release-group',id:groups[0]});
   const supported=labels(release.genres);
   if(supported.length){
    const artistId=r.artists[0].id;
    const artistData=await request({kind:'artist',id:artistId});
    const common=labels(artistData.genres).filter(x=>supported.includes(x));
    if(common.length)return {...evidence,artistId,group:groups[0],labels:common,status:'lower confidence'}
   }
  }
  return {...evidence,status:'insufficient'}
 }
 const entries=new Map(),prefix='sona.mb.1.';
 function get(t){
  let v=entries.get(t.id);
  if(!v)try{v=JSON.parse(localStorage.getItem(prefix+t.id))}catch{}
  if(v?.key===key(t)){entries.set(t.id,v);return v}
 }
 let tracks=[],timer,running=false,hold=0;
 function wake(ms){clearTimeout(timer);timer=setTimeout(next,ms)}
 async function next(){
  if(running)return;
  if(document.hidden||!navigator.onLine||hold>Date.now())return wake(5000);
  const t=tracks.find(x=>!sonaGenres.classify(x.genre).length&&!(get(x)?.retry>Date.now()));
  if(!t)return wake(60000);
  running=true;
  const k=key(t),prior=get(t);
  try{
   let v;
   try{
    v=await match(t,async params=>{
     const data=await ask(params);
     await new Promise(resolve=>setTimeout(resolve,1650));
     return data
    });
    v.retry=Date.now()+day*(v.labels?.length?60:14)
   }catch(e){
    const attempts=(prior?.attempts||0)+1;
    const wait=Math.max(Number(e.wait)||0,e.status===429?2000:Math.min(day,60000*2**Math.min(attempts,10)));
    hold=Date.now()+Math.max(2000,Number(e.wait)||30000)+Math.random()*1500;
    v={...prior,status:'retry',attempts,retry:Date.now()+wait}
   }
   if(key(t)!==k)return;
   Object.assign(v,{key:k,source:'MusicBrainz',attempted:Date.now()});
   entries.set(t.id,v);
   try{localStorage.setItem(prefix+t.id,JSON.stringify(v))}catch{}
   if(JSON.stringify(prior?.labels)!==JSON.stringify(v.labels))globalThis.genreUpdated?.()
  }finally{running=false;wake(1700)}
 }
 function scan(list){tracks=list.filter(t=>!t.shared);if(!running)wake(1000)}
 return {scan,get,match}
})();
