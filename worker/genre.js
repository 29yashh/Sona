const agent='SonaMusic/1.0 (https://sona-room-lllqjjx.violetcoil129.chatgpt.site)';
export async function lookup(req,db,hash,json){
 const {kind,id,title,artist}=await req.json();
 let path;
 if(kind==='search'&&[artist,title].every(x=>typeof x==='string'&&x.trim()&&x.length<=180)){
  const quote=x=>x.replace(/["\\]/g,' ');
  path='recording/?'+new URLSearchParams({query:'recording:"'+quote(title)+'" AND artist:"'+quote(artist)+'"',limit:25,fmt:'json'})
 }else if(['recording','release-group','artist'].includes(kind)&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)){
  path=kind+'/'+id+'?inc=genres'+(kind==='recording'?'+isrcs':'')+'&fmt=json'
 }else return json({},400);
 const key=await hash(new TextEncoder().encode(path)),now=Date.now();
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const hit=await q('SELECT body FROM genre_cache WHERE key=? AND expires>?',key,now).first();
 if(hit)return json(JSON.parse(hit.body));
 const gate=await q("INSERT INTO genre_cache VALUES('gate','',?) ON CONFLICT(key) DO UPDATE SET expires=excluded.expires WHERE genre_cache.expires<=?",now+1500,now).run();
 if(!gate.meta.changes){
  const row=await q('SELECT expires FROM genre_cache WHERE key=?','gate').first();
  return json({wait:Math.max(1600,row.expires-now)},429)
 }
 const res=await fetch('https://musicbrainz.org/ws/2/'+path,{headers:{'User-Agent':agent,Accept:'application/json'},signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!res.ok&&res.status!==404){
  const raw=res.headers.get('Retry-After');
  const wait=Math.max(60000,Number(raw)*1000||Date.parse(raw)-Date.now()||0);
  await q("UPDATE genre_cache SET expires=max(expires,?) WHERE key='gate'",Date.now()+wait).run();
  return json({wait},503)
 }
 const data=res.ok?await res.json():{};
 const body=kind==='search'?{count:data.count,rows:(data.recordings||[]).map(r=>({
  id:r.id,title:r.title,note:r.disambiguation,length:r.length,
  artists:(r['artist-credit']||[]).map(c=>({name:c.name||c.artist?.name,id:c.artist?.id})),
  albums:(r.releases||[]).slice(0,15).map(a=>({name:a.title,group:a['release-group']?.id,date:a.date}))
 }))}:{genres:(data.genres||[]).filter(g=>g.count>0).map(g=>g.name),isrcs:data.isrcs||[]};
 const str=JSON.stringify(body);
 if(str.length<90000)await q('INSERT OR REPLACE INTO genre_cache VALUES(?,?,?)',key,str,now+7*86400000).run();
 if(Math.random()<.02)await q("DELETE FROM genre_cache WHERE key!='gate' AND expires<?",now).run();
 return json(body)
}
