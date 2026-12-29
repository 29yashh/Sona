import {lookup} from './genre.js';
import {verified} from './genre-verified.js';
const day=86400000;
const norm=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const title=x=>norm(String(x||'').replace(/\s*\((?:feat\.?|ft\.?|featuring)\s+[^)]*\)\s*$/i,''));
const album=x=>norm(String(x||'').replace(/\s*[-–]\s*(?:single|ep)\s*$/i,'').replace(/\s*\(Apple Music Edition\)\s*$/i,''));
const credit=x=>String(x||'').split(/\s*(?:[,;/&]|\b(?:feat|ft|featuring)\.?\s+)\s*/i).map(norm).filter(Boolean);
const safe=t=>[t.name,t.primaryArtist||t.artist].every(s=>typeof s==='string'&&s.trim()&&s.length<=180&&!/@|https?:|[\\]|\/storage\//i.test(s)&&!/^(unknown( artist| title)?|untitled|track \d+)$/i.test(norm(s)));
const map={
 'hip hop rap':'Hip-Hop','hip hop':'Hip-Hop','rap':'Hip-Hop','desi hip hop':'Hip-Hop','punjabi hip hop':'Hip-Hop','punjabi rap':'Hip-Hop','indian hip hop':'Hip-Hop','trap':'Hip-Hop','drill':'Hip-Hop',
 '13':'Pop','15':'Hip-Hop','17':'Rock','3':'Dance','8':'Jazz','32':'Classical','24':'Soundtrack','0':'Blues','2':'Country','pop':'Pop','indian pop':'Pop','punjabi pop':'Pop','indipop':'Pop','hindi pop':'Pop','dance pop':'Pop','k pop':'Pop','bhangra':'Bhangra','modern bhangra':'Bhangra','folk':'Folk','punjabi folk':'Folk','indian folk':'Folk','folk music':'Folk','indian folk music':'Folk',
 'r b soul':'R&B','r b':'R&B','rnb':'R&B','rhythm and blues':'R&B','contemporary r b':'R&B','rock':'Rock','alternative rock':'Rock','indie rock':'Rock','electronic':'Electronic','edm':'Electronic','house':'Electronic','techno':'Electronic','trance':'Electronic','electronica':'Electronic','dance':'Dance',
 'jazz':'Jazz','classical':'Classical','indian classical':'Indian classical','hindustani classical':'Indian classical','carnatic':'Indian classical','soundtrack':'Soundtrack','film soundtrack':'Soundtrack','film score':'Soundtrack','bollywood soundtrack':'Soundtrack','bollywood':'Bollywood','ghazal':'Ghazal','ghazals':'Ghazal','qawwali':'Qawwali','devotional':'Devotional','devotional spiritual':'Devotional','bhajan':'Devotional','kirtan':'Devotional','reggae':'Reggae','metal':'Metal','heavy metal':'Metal','blues':'Blues','country':'Country','soul':'Soul','indie pop':'Indie pop','alternative':'Alternative','alternative music':'Alternative','independent':'','world':'','regional indian':''
};
export function labels(raw){
 const result=new Set();
 for(const value of Array.isArray(raw)?raw:[raw]){
  const exact=map[norm(value)];if(exact){result.add(exact);continue}
  for(const piece of String(value||'').split(/[;,|/]/)){const label=map[norm(piece)];if(label)result.add(label)}
 }
 return [...result]
}
export const fingerprint=t=>JSON.stringify([t.name,t.artist,t.primaryArtist,t.album,t.duration,t.genre,t.albumDate||t.released||'']);
export function appleMatch(t,rows){
 const primary=norm(t.primaryArtist||credit(t.artist)[0]),wanted=credit(t.artist),a=album(t.album),known=a&&!['singles','single','unknown album'].includes(a),version=/\b(live|mix|remix|cover|edit|acoustic|instrumental|karaoke|demo|version|remaster\w*|radio|unplugged|sped|slowed)\b/i;
 const matches=[];
 for(const r of rows){
  if(title(r.title)!==title(t.name)||!r.duration||!t.duration)continue;
  const names=credit(r.artist),sameAlbum=known&&a===album(r.album),exact=names.length===wanted.length&&names.every(n=>wanted.includes(n)),delta=Math.abs(r.duration/1000-t.duration);
  if(!names.includes(primary)||delta>4||names.some(n=>!wanted.includes(n)))continue;
  if(!exact&&!sameAlbum)continue;
  if(known&&!sameAlbum)continue;
  if(version.test(r.title)!==version.test(t.name))continue;
  matches.push({r,delta,sameAlbum,exact})
 }
 if(!matches.length)return {status:'no match'};
 const genres=[...new Set(matches.flatMap(x=>labels(x.r.genre)))];
 // Every plausible match must support the same genre. Generic or contradictory tags do not count.
 if(genres.length!==1||matches.some(x=>!labels(x.r.genre).includes(genres[0])))return {status:genres.length>1?'conflict':'insufficient',evidence:matches.slice(0,4).map(x=>({id:x.r.id,genre:x.r.genre}))};
 matches.sort((a,b)=>a.delta-b.delta);
 const {r,delta,sameAlbum,exact}=matches[0];
 return {status:'matched',labels:genres,source:'iTunes Search metadata',evidence:{trackId:r.id,rawGenre:r.genre,artist:r.artist,album:r.album,delta,exactCredits:exact,sameAlbum},confidence:exact?'recording match':'release and primary credit match'}
}
function query(db){return (sql,...args)=>db.prepare(sql).bind(...args)}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function providerError(status,wait=60000,provider){return Object.assign(Error('Provider unavailable'),{status,wait,provider})}
async function appleSearch(t,db,hash,term){
 const params=new URLSearchParams({term,entity:'song',country:'in',limit:'60'});
 const key='apple:'+await hash(new TextEncoder().encode(params.toString())),q=query(db),now=Date.now();
 const hit=await q('SELECT body FROM genre_cache WHERE key=? AND expires>?',key,now).first();
 if(hit)return JSON.parse(hit.body);
 const gate=await q("INSERT INTO genre_cache VALUES('apple-gate','',?) ON CONFLICT(key) DO UPDATE SET expires=excluded.expires WHERE genre_cache.expires<=?",now+3300,now).run();
 if(!gate.meta.changes){const g=await q("SELECT expires FROM genre_cache WHERE key='apple-gate'").first();throw providerError(429,Math.max(1000,g.expires-now),'iTunes')}
 let res;
 try{res=await fetch('https://itunes.apple.com/search?'+params,{signal:AbortSignal.timeout(10000),headers:{Accept:'application/json'},redirect:'error'})}catch{throw providerError(503,60000,'iTunes')}
 if(!res.ok){const retry=Math.max(60000,Number(res.headers.get('Retry-After'))*1000||Date.parse(res.headers.get('Retry-After'))-Date.now()||0);await q("UPDATE genre_cache SET expires=max(expires,?) WHERE key='apple-gate'",Date.now()+retry).run();throw providerError(res.status,retry,'iTunes')}
 const data=await res.json(),rows=(data.results||[]).filter(x=>x.kind==='song').map(x=>({id:x.trackId,title:x.trackName,album:x.collectionName,artist:x.artistName,duration:x.trackTimeMillis,genre:x.primaryGenreName}));
 await q('INSERT OR REPLACE INTO genre_cache VALUES(?,?,?)',key,JSON.stringify(rows),now+7*day).run();
 return rows
}
async function apple(t,db,hash){
 const artist=t.primaryArtist||credit(t.artist)[0];
 if(t.albumQuery){
  const rows=await appleSearch(t,db,hash,artist+' '+t.album),r=appleMatch(t,rows);
  if(r.labels?.length)return r;
  await delay(3400)
 }
 return appleMatch(t,await appleSearch(t,db,hash,t.name+' '+artist))
}
async function mb(t,db,hash){
 const ask=async body=>{
  const request=()=>new Request('https://sona.invalid/api/genre',{method:'POST',body:JSON.stringify(body)}),json=(v,status=200)=>({v,status});
  let out=await lookup(request(),db,hash,json);
  if(out.status===429&&out.v.wait<=2000){await delay(out.v.wait+100);out=await lookup(request(),db,hash,json)}
  if(out.status!==200)throw providerError(out.status,out.v.wait,'MusicBrainz');
  return out.v
 };
 const artist=t.primaryArtist||credit(t.artist)[0],result=await ask({kind:'search',title:t.name,artist});
 if(result.count>result.rows.length)return {status:'ambiguous'};
 const wanted=credit(t.artist),a=album(t.album),known=a&&!['singles','single','unknown album'].includes(a);
 const candidates=result.rows.filter(r=>{
  const names=r.artists.map(c=>norm(c.name)),sameAlbum=r.albums.some(x=>album(x.name)===a);
  return title(r.title)===title(t.name)&&names.includes(norm(artist))&&names.every(n=>wanted.includes(n))&&(names.length===wanted.length||known&&sameAlbum)&&(!known||sameAlbum)&&r.length&&t.duration&&Math.abs(r.length/1000-t.duration)<=4&&!/\b(live|remix|cover|edit|acoustic|instrumental|karaoke|demo|remaster|unplugged|sped|slowed)\b/i.test(r.note||'')
 });
 if(candidates.length!==1)return {status:candidates.length?'ambiguous':'no match'};
 const r=candidates[0],rec=await ask({kind:'recording',id:r.id}),genres=labels(rec.genres);
 if(genres.length)return {status:'matched',labels:genres,source:'MusicBrainz',confidence:'recording match',evidence:{recording:r.id,rawGenre:rec.genres,delta:Math.abs(r.length/1000-t.duration)}};
 const groups=[...new Set(r.albums.filter(x=>known&&album(x.name)===a).map(x=>x.group).filter(Boolean))];
 if(groups.length===1&&r.artists.length===1){const release=await ask({kind:'release-group',id:groups[0]}),g=labels(release.genres);
  if(g.length){const ar=await ask({kind:'artist',id:r.artists[0].id}),common=g.filter(x=>labels(ar.genres).includes(x));
   if(common.length)return {status:'matched',labels:common,source:'MusicBrainz',confidence:'lower: album and artist agree',evidence:{recording:r.id,releaseGroup:groups[0],rawGenre:release.genres,artistGenre:ar.genres}}
  }
 }
 return {status:'insufficient',evidence:{recording:r.id,rawGenre:rec.genres}}
}
export async function classify(t,db,hash,providers={apple,mb}){
 if(!safe(t)||!t.duration)return {status:'incomplete',source:'catalogue'};
 const outcomes={};let wait=0;
 for(const [name,provider] of Object.entries(providers)){
  try{const result=await provider(t,db,hash);outcomes[name]=result;if(result.labels?.length)return {...result,providers:outcomes}}
  catch(e){outcomes[name]={status:'provider error',http:e.status||0};wait=Math.max(wait,e.wait||60000)}
 }
 return {status:wait?'retry':Object.values(outcomes).some(x=>x.status==='conflict'||x.status==='ambiguous')?'ambiguous':'unresolved',providers:outcomes,wait}
}
export async function results(db,tracks){
 const rows=await query(db)('SELECT song,fingerprint,body,attempted,retry FROM genre_results').all(),byId=new Map(rows.results.map(r=>[r.song,r]));
 return new Map(tracks.map(t=>{
  const row=byId.get(t.id);
  return [t.id,row?.fingerprint===fingerprint(t)?{...JSON.parse(row.body),attempted:row.attempted,retry:row.retry}:null]
 }))
}
export async function progress(db,tracks){
 const states=await results(db,tracks),counts={total:tracks.length,tagged:0,matched:0,pending:0,retry:0,unresolved:0},genres={},recent=[];
 for(const t of tracks){
  const direct=labels(t.genre),r=states.get(t.id),g=direct.length?direct:r?.labels||[];
  if(direct.length)counts.tagged++;else if(g.length)counts.matched++;else if(!r)counts.pending++;else if(r.status==='retry')counts.retry++;else counts.unresolved++;
  for(const x of g)genres[x]=(genres[x]||0)+1;
  if(r)recent.push({name:t.name,artist:t.artist,...r})
 }
 const state=await query(db)('SELECT paused,until_ms,lease FROM genre_job WHERE id=1').first();
 return {...counts,genres,paused:!!state?.paused,working:!!state?.lease&&state?.until_ms>Date.now(),recent:recent.sort((a,b)=>b.attempted-a.attempted).slice(0,12)}
}
export async function step(db,tracks,hash,run=classify){
 const q=query(db),now=Date.now(),lease=crypto.randomUUID();
 const gate=await q('UPDATE genre_job SET lease=?,until_ms=? WHERE id=1 AND paused=0 AND until_ms<=?',lease,now+90000,now).run();
 if(!gate.meta.changes)return {status:'busy or paused',wait:5000};
 let cooldown=3500;
 try{
  const states=await results(db,tracks);
  let seeded=0;
  const byId=new Map(tracks.map(t=>[t.id,t]));
  for(const entry of verified){
   const t=byId.get(entry.id),current=states.get(entry.id),at=entry.result.attempted;
   if(!t||labels(t.genre).length||current?.labels?.length||entry.fingerprint!==fingerprint(t)||now-at>60*day)continue;
   const result={...entry.result,attempts:1,verifiedBatch:true};
   await q('INSERT INTO genre_results VALUES(?,?,?,?,?) ON CONFLICT(song) DO UPDATE SET fingerprint=excluded.fingerprint,body=excluded.body,attempted=excluded.attempted,retry=excluded.retry',t.id,entry.fingerprint,JSON.stringify(result),at,at+60*day).run();
   states.set(t.id,{...result,retry:at+60*day});seeded++
  }
  if(seeded)return {status:'verified batch',seeded,changed:true,wait:3500};
  const eligible=tracks.filter(t=>!labels(t.genre).length&&(!states.get(t.id)||states.get(t.id).retry<=now));
  // Stable, mixed order so one artist's missing tags cannot starve the rest of the catalogue.
  eligible.sort((a,b)=>Number(!!states.get(a.id))-Number(!!states.get(b.id))||a.id.localeCompare(b.id));
  const t=eligible[0];if(!t)return {status:'idle',wait:60000};
  const prev=states.get(t.id),albumQuery=!!t.album&&!['single','singles','unknown album'].includes(album(t.album))&&tracks.filter(x=>x.album===t.album&&x.primaryArtist===t.primaryArtist).length>1,fresh=await run({...t,albumQuery},db,hash),attempts=(prev?.attempts||0)+1;
  const out=prev?.labels?.length&&fresh.status==='retry'?{...prev,refreshStatus:'retry',providers:fresh.providers,wait:fresh.wait}:fresh;
  const elapsed=Date.now(),retry=elapsed+(out.refreshStatus==='retry'?Math.max(out.wait||0,60000):out.labels?.length?60*day:out.status==='retry'?Math.max(out.wait||0,Math.min(day,60000*2**Math.min(attempts,10))):14*day);
  await q('INSERT INTO genre_results VALUES(?,?,?,?,?) ON CONFLICT(song) DO UPDATE SET fingerprint=excluded.fingerprint,body=excluded.body,attempted=excluded.attempted,retry=excluded.retry WHERE genre_results.attempted<=excluded.attempted',t.id,fingerprint(t),JSON.stringify({...out,attempts}),elapsed,retry).run();
  cooldown=out.status==='retry'&&Object.values(out.providers||{}).every(x=>x.status==='provider error')?Math.min(120000,Math.max(3500,out.wait||0)):3500;
  return {status:out.status,song:t.id,fingerprint:fingerprint(t),result:{...out,attempts,attempted:elapsed,retry},changed:!!out.labels?.length,wait:cooldown}
 }finally{await q("UPDATE genre_job SET lease='',until_ms=? WHERE id=1 AND lease=?",Date.now()+cooldown,lease).run()}
}
export async function control(db,action){
 const q=query(db);
 if(action==='pause'||action==='resume')await q('UPDATE genre_job SET paused=? WHERE id=1',Number(action==='pause')).run();
 if(action==='retry')await q("UPDATE genre_results SET retry=0 WHERE json_extract(body,'$.status')!='matched'").run();
}
