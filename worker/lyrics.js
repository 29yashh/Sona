const clean=x=>String(x||'').normalize('NFKC').replace(/\((?:feat|ft)\.?\s+[^)]+\)/gi,'').replace(/_/g,' ').replace(/\.(mp3|flac|m4a|wav)$/i,'').replace(/\b(?:official\s*(?:music\s*)?(?:video|audio)|latest\s+(?:punjabi|haryanvi|hindi)\s+songs?(?:\s+20\d\d)?|4k|hd)\b/gi,'').replace(/\(\s*\)|\[\s*\]/g,'').trim()
const norm=x=>clean(x).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'')
const credits=x=>String(x||'').split(/[,;/&|]|\s+(?:feat\.?|ft\.?|featuring|x)\s+/i).map(a=>clean(a).replace(/^\(|\)$/g,'')).filter(a=>a&&!/^(?:director|producer|starring|actor|model|label)\b/i.test(a))
export function variants(s){
 const a=credits(s.artist),t=clean(s.name)
 return [...new Set([...a.slice(0,4),a.join(' & ')])].filter(Boolean).map(artist=>({track_name:t,artist_name:artist}))
}
const version=x=>(x.toLowerCase().match(/\b(?:live|slowed|reverb|remix|cover|instrumental|acoustic|karaoke|sped up|lofi)\b/g)||[]).sort().join()
export function rank(s,r){
 if(!r?.trackName||r.instrumental||version(s.name)!==version(r.trackName)||norm(s.name)!==norm(r.trackName))return 0
 const a=credits(s.artist).map(norm),b=credits(r.artistName).map(norm)
 if(!a.some(x=>b.includes(x)))return 0
 const diff=s.duration&&r.duration?Math.abs(+s.duration-r.duration):null
 if(diff!==null&&(!Number.isFinite(diff)||diff>10))return 0
 if(s.isrc&&r.isrc&&s.isrc!==r.isrc)return 0
 return Math.min(diff===null||diff>3||!b.includes(a[0])?89:100,75+(b.includes(a[0])?7:0)+(diff===null?0:diff<=3?13:5)+(s.album&&norm(s.album)===norm(r.albumName)?3:0)+(a.length>1&&a.every(x=>b.includes(x))?2:0))
}
function synced(body,duration){
 const times=Array.from(body.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g),m=>+m[1]*60 + +m[2])
 return times.length>0&&times.every((x,i)=>x>=0&&(!duration||x<=duration+2)&&(!i||x>=times[i-1]))
}
const error=(message,wait=0)=>Object.assign(Error(message),{wait})
export function delay(header,n){
 const raw=Number(header)||Math.ceil((Date.parse(header)-Date.now())/1000)||0
 return Math.max(raw,15*2**n+Math.floor(Math.random()*10))
}
export async function studio({req,env,query:q,admin,owner,fail,json,sameOrigin,record,librarySQL}){
 if(req.method!=='POST'||!sameOrigin(req))fail('Invalid request',403)
 const raw=await req.text()
 if(raw.length>350000)fail('Payload too large',413)
 const b=JSON.parse(raw),{op,id=''}=b
 const rows=async(...args)=>(await q(...args).all()).results
 const song=()=>q(librarySQL+' AND t.id=? AND t.trashed=0 AND p.trashed=0 AND COALESCE(a.trashed,0)=0',id).first()
 if(op==='request'){
  const s=await song()
  if(!s?.published||s.scheduled>Date.now()/1000||s.lyricVersion)fail('Song unavailable or already published',409)
  await q('INSERT OR IGNORE INTO lyric_requests(id) VALUES(?)',id).run()
  return json({ok:true})
 }
 if(!admin)fail('Admin required',403)
 if(['settings','pause','publish','draft','cancel','queue','search','embedded'].includes(op))await q("INSERT INTO lyric_log(id,provider,status) VALUES(?,'admin',?)",String(id).slice(0,80),op).run()
 const cfg=await q('SELECT * FROM lyric_config').first()
 const ai=!!(env.LYRICS_WORKER_URL?.startsWith('https://')&&env.LYRICS_WORKER_TOKEN)
 const partner=env.LYRICS_PROVIDER_URL?.startsWith('https://')&&!!env.LYRICS_PROVIDER_TOKEN
 if(op==='list')return json({cfg,ai,partner:!!partner,owner:!!owner,items:await rows("SELECT s.id,s.name,s.artist,s.album,s.duration,s.lyricVersion,s.image,s.audio,j.state,j.source,j.lang,j.score,j.note,j.attempts,j.updated,j.mode,r.requested,r.resolved,v.verified,instr(v.body,'[')>0 timed FROM ("+librarySQL+" AND t.trashed=0 AND p.trashed=0 AND COALESCE(a.trashed,0)=0) s LEFT JOIN lyric_jobs j ON s.id=j.id LEFT JOIN lyric_requests r ON r.id=s.id LEFT JOIN lyric_versions v ON s.lyricVersion=v.version ORDER BY r.resolved ASC,r.requested DESC,s.name"),log:await rows('SELECT provider,status,count(*) n FROM lyric_log GROUP BY provider,status LIMIT 50')})
 if(op==='settings'){
  if(!owner)fail('Owner only',403)
  if(![b.high,b.medium,b.gap].every(Number.isInteger)||b.high>100||b.high<95||b.high<=b.medium||b.medium<60||b.gap<2||b.gap>120)fail('Check thresholds and interval')
  await q('UPDATE lyric_config SET high=?,medium=?,gap=?,enabled=?,licensed=?',b.high,b.medium,b.gap,+!!b.enabled,+!!b.licensed).run()
 }else if(op==='pause')await q('UPDATE lyric_config SET paused=?',+!!b.pause).run()
 else if(op==='queue'||op==='cancel'){
  if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>1000||b.ids.some(x=>typeof x!=='string'||x.length>80))fail('Select 1–1000 tracks')
  if(op==='cancel')await q("UPDATE lyric_jobs SET state='cancelled',token='' WHERE id IN (SELECT value FROM json_each(?)) AND state IN ('queued','running','retry')",JSON.stringify(b.ids)).run()
  else{
   const mode=b.ai?'ai':'find'
   if(b.ai&&(!ai||!b.authorized))fail('Configure worker and authorize audio first')
   await q("INSERT INTO lyric_jobs(id,mode,lang,updated) SELECT id,?,?,unixepoch() FROM music WHERE kind='song' AND trashed=0 AND id IN (SELECT value FROM json_each(?)) ON CONFLICT(id) DO UPDATE SET state='queued',mode=excluded.mode,lang=coalesce(nullif(excluded.lang,''),lang),due=0,attempts=0,base='',note='',updated=unixepoch() WHERE state NOT IN ('running','draft','review')",mode,String(b.lang||'').slice(0,32),JSON.stringify(b.ids)).run()
  }
 }else if(op==='step'){
  if(cfg.paused||cfg.next>Date.now()/1000)return json({idle:true})
  const token=crypto.randomUUID()
  const job=await q("UPDATE lyric_jobs SET state='running',token=?,updated=unixepoch(),attempts=attempts+1 WHERE id=(SELECT id FROM lyric_jobs WHERE ((state IN ('queued','retry') AND due<=unixepoch()) OR (state='running' AND updated<unixepoch()-100)) AND (mode='ai' OR ?=1) ORDER BY updated LIMIT 1) AND NOT EXISTS(SELECT 1 FROM lyric_jobs WHERE state='running' AND updated>=unixepoch()-100) RETURNING *",token,cfg.enabled).first()
  if(!job)return json({idle:true})
  const s=await q(librarySQL+' AND t.id=? AND t.trashed=0 AND p.trashed=0 AND COALESCE(a.trashed,0)=0',job.id).first()
  let state='missing',source=job.mode==='ai'?'AI Transcribed — Unverified':'LRCLIB',note='',draft='',score=0,wait=0
  const meta=JSON.parse(job.meta)
  try{
   if(!s)throw error('Song unavailable')
   const track={...s,...meta},queries=variants(track)
   if(job.mode==='ai'){
    if(!ai)throw error('Transcription unavailable')
    const audio=await env.BUCKET.get('music/'+s.audio)
    if(!audio)throw error('Audio unavailable')
    const res=await fetch(env.LYRICS_WORKER_URL,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+env.LYRICS_WORKER_TOKEN,'Content-Type':s.mime,'X-Language':encodeURIComponent(job.lang||'auto')},body:audio.body,signal:AbortSignal.timeout(55000)})
    if(!res.ok)throw error('Worker HTTP '+res.status,res.status>=500||res.status===429?delay(res.headers.get('Retry-After'),job.attempts):0)
    draft=(await res.json()).lrc
    if(typeof draft!=='string'||!synced(draft,s.duration))throw error('Invalid worker timestamps')
    state='review'
   }else{
    if(!queries.length||!norm(track.name)||/unknown artist/i.test(track.artist))throw error('Incomplete metadata')
    const index=Number(job.base)||0,params=queries[index]||queries[0]
    note=(index?job.note+' · ':'')+params.track_name+' / '+params.artist_name
    const providers=partner?['Licensed','LRCLIB']:['LRCLIB']
    let errorSeen
    for(const provider of providers){
    try{
    const custom=provider==='Licensed'
    const res=await fetch((custom?env.LYRICS_PROVIDER_URL:'https://lrclib.net/api/search')+'?'+new URLSearchParams(params),{headers:custom?{Authorization:'Bearer '+env.LYRICS_PROVIDER_TOKEN}:{},redirect:'error',signal:AbortSignal.timeout(10000)})
    if(res.status===429||res.status>=500)throw error(res.status===429?'Provider rate limited':'Provider HTTP '+res.status,delay(res.headers.get('Retry-After'),job.attempts))
    if([401,403].includes(res.status))throw error('Provider authentication failed')
    if(!res.ok&&res.status!==404)throw error('Provider HTTP '+res.status)
    const data=res.ok?await res.json():[]
    if(!Array.isArray(data))throw error('Invalid provider response')
    for(const r of data){
     const n=rank(track,r),timed=r.syncedLyrics&&synced(r.syncedLyrics,s.duration),body=timed?r.syncedLyrics:r.plainLyrics
     if(n<cfg.medium||!body?.trim()||body.length>100000)continue
     if(!draft||Number(timed||false)*100+n>Number(synced(draft,s.duration))*100+score){draft=body;score=n;source=provider+' '+String(r.id).slice(0,40)}
    }
    await q('INSERT INTO lyric_log(id,provider,status) VALUES(?,?,?)',job.id,provider,draft?'candidate':'no match').run()
    if(draft&&synced(draft,s.duration))break
    }catch(e){
     await q('INSERT INTO lyric_log(id,provider,status) VALUES(?,?,?)',job.id,provider,e.wait===undefined?'network':e.message).run()
     errorSeen=e
     if(e.wait)wait=Math.max(wait,e.wait)
    }
    }
    if(!draft&&errorSeen)throw errorSeen
    if(!draft&&index+1<queries.length){
     state='queued';job.base=String(index+1)
    }else if(draft)state='review'
    else note+=data.length?' · Low confidence or no usable text':' · No results'
   }
   if(draft.length>100000||draft.includes('\0'))throw error('Invalid lyrics')
  }catch(e){
   draft='';wait=e.wait??delay(null,job.attempts)
   note=(note+' '+(e.wait===undefined?'Network or provider response error':e.message)).trim()
   state=wait&&job.attempts<4?'retry':'failed'
  }
  await q('UPDATE lyric_config SET next=unixepoch()+?',Math.max(cfg.gap,wait)).run()
  const result=await q("UPDATE lyric_jobs SET state=?,draft=?,source=?,score=?,note=?,updated=unixepoch(),due=unixepoch()+?,base=?,attempts=CASE WHEN ?='queued' THEN 0 ELSE attempts END WHERE id=? AND token=?",state,draft,source,score,note.slice(-700),wait,job.base,state,job.id,token).run()
  if(result.meta.changes&&state==='review'&&!s.lyricVersion&&score>=cfg.high&&cfg.licensed&&job.mode==='find'&&score>=95&&!Object.keys(meta).length){
   await q("INSERT OR IGNORE INTO song_lyrics(song_id,body,version) SELECT id,draft,? FROM lyric_jobs WHERE id=? AND token=? AND state='review' AND EXISTS(SELECT 1 FROM music WHERE id=? AND revision=? AND trashed=0) AND EXISTS(SELECT 1 FROM lyric_config WHERE licensed=1 AND paused=0)",token,s.id,token,s.id,s.revision).run()
   await q("UPDATE lyric_versions SET source=?,rights=1,score=? WHERE version=?",source,score,token).run()
   await q("UPDATE lyric_jobs SET state='saved' WHERE token=? AND EXISTS(SELECT 1 FROM lyric_versions WHERE version=?)",token,token).run()
  }
  await q('INSERT INTO lyric_log(id,provider,status) VALUES(?,?,?)',job.id,job.mode,state).run()
  console.log(JSON.stringify({event:'lyrics',id:job.id,mode:job.mode,state}))
  return json({state})
 }else{
  const s=await song()
  if(!s)fail('Song unavailable',404)
  if(op==='read')return json({job:await q('SELECT * FROM lyric_jobs WHERE id=?',id).first(),history:await rows('SELECT version,source,created FROM lyric_versions WHERE id=? ORDER BY rowid DESC',id),body:(await q('SELECT body FROM lyric_versions WHERE id=? AND version=?',id,b.version||s.lyricVersion||'').first())?.body||'',version:s.lyricVersion||''})
  if(!['draft','publish','search','embedded'].includes(op))fail('Unknown action')
  const body=String(b.body||'').trim()
  if(body.length>100000||body.includes('\0'))fail('Invalid text')
  if(op==='publish'){
   if(!body||!b.rights)fail('Review lyrics and confirm publication rights')
   const version=crypto.randomUUID()
   const r=b.version?await q('UPDATE song_lyrics SET body=?,version=? WHERE song_id=? AND version=?',body,version,id,b.version).run():await q('INSERT OR IGNORE INTO song_lyrics VALUES(?,?,?)',id,body,version).run()
   if(!r.meta.changes)fail('Version conflict. Reload before publishing.',409)
   await q('UPDATE lyric_versions SET source=?,lang=?,rights=1,verified=unixepoch(),score=coalesce((SELECT score FROM lyric_jobs WHERE id=?),0) WHERE version=?',String(b.source||'Manual').slice(0,80),String(b.lang||'').slice(0,32),id,version).run()
  }
  const state={draft:'draft',publish:'published',search:'queued',embedded:'review'}[op]
  const meta=JSON.stringify({name:String(b.name||s.name).slice(0,300),artist:String(b.artist||s.artist).slice(0,300)})
  await q("INSERT INTO lyric_jobs(id,state,draft,source,lang,meta,updated) VALUES(?,?,?,?,?,?,unixepoch()) ON CONFLICT(id) DO UPDATE SET state=excluded.state,draft=excluded.draft,source=excluded.source,lang=excluded.lang,meta=excluded.meta,token='',base='',mode='find',attempts=0,due=0,updated=unixepoch() WHERE ?!='embedded' OR (state='queued' AND draft='')",id,state,body,String(b.source||'Manual').slice(0,80),String(b.lang||'').slice(0,32),meta,op).run()
 }
 await record('Lyrics '+op+' '+String(id).slice(0,60)).catch(()=>{});return json({ok:true})
}
