export const releaseTypes=['unknown','album','single','ep','soundtrack','compilation','live','deluxe','remaster'];
export function releaseType(name='',type='unknown'){
 if(type!=='unknown'&&releaseTypes.includes(type))return type;
 if(/(?:^|\s[-–—]\s)single$/i.test(name))return 'single';
 if(/(?:^|\s[-–—]\s)ep$/i.test(name))return 'ep';
 return 'unknown';
}
export function recordingCredits(value=''){
 const [main,...featured]=String(value).split(/\s+(?:feat(?:uring)?\.?|ft\.?)\s+|\s*\((?:feat(?:uring)?\.?|ft\.?)\s+/i);
 const split=s=>s.replace(/\)\s*$/,'').split(/\s*[;,]\s*|\s+\/\s+|\s+(?:&|x|with)\s+/i).map(x=>x.trim()).filter(Boolean);
 // Slash-delimited legacy credits, except known slash-containing group names.
 const names=/^AC\/DC$/i.test(main.trim())?[main.trim()]:split(main.replace(/\//g,' / '));
 const secondary=[...names.slice(1).map(name=>({name,role:'collaborator'})),...featured.flatMap(split).map(name=>({name,role:'featured'}))];
 return {primary:names[0]||'',credits:secondary,review:secondary.length>0};
}
export function recommend(tracks,events=[],preferences={},seed=''){
 const by=new Map(tracks.map(t=>[t.id,t])),artists=new Map(),genres=new Map(),stats=new Map(events.map(e=>[e.song,e]));
 for(const e of events){const t=by.get(e.song);if(!t)continue;const w=Math.min(10,e.plays*1.5+Math.min(4,e.seconds/Math.max(t.duration||180,1))-e.skips*2);artists.set(t.artist,(artists.get(t.artist)||0)+w);if(t.genre)genres.set(t.genre,(genres.get(t.genre)||0)+w*.5)}
 const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296};
 const liked=new Set(preferences.fav||[]),hidden=new Set(preferences.hidden||[]),followed=new Set(preferences.followed||[]);
 const ranked=tracks.filter(t=>!hidden.has(t.id)&&(stats.get(t.id)?.skips||0)<5).map(t=>{
 const e=stats.get(t.id),affinity=(artists.get(t.artist)||0)+(genres.get(t.genre)||0),follow=followed.has(t.artistId),match=(preferences.genres||[]).some(g=>g.toLowerCase()===t.genre?.toLowerCase());
 const score=affinity+(liked.has(t.id)?4:0)+(follow?5:0)+(match?4:0)+(!e?2:0)+hash(seed+t.id)*2-Math.min(5,(e?.plays||0)*.1);
 return {id:t.id,artist:t.artist,score:Math.round(score*100)/100,reason:follow?'From an artist you follow':liked.has(t.id)?'One of your favourites':affinity>0?'Similar to your listening':match?'Matches your genre preference':'Discover your catalogue'}
 }).sort((a,b)=>b.score-a.score);
 const result=[],counts=new Map();
 for(const cap of [2,4,Infinity])for(const x of ranked){if(result.some(r=>r.id===x.id)||(counts.get(x.artist)||0)>=cap)continue;result.push(x);counts.set(x.artist,(counts.get(x.artist)||0)+1);if(result.length===40)return result}
 return result;
}
export async function discovery({req,env,user,hash,fail,json,sameOrigin,librarySQL,liveSQL}){
 if(!user.mine)fail('Sign in for account recommendations.',401);
 const uid=await hash(new TextEncoder().encode(user.mine)),q=(sql,...p)=>env.DB.prepare(sql).bind(...p),rows=async(...p)=>(await q(...p).all()).results;
 const cfg=await q('SELECT body FROM studio_settings WHERE id=1').first();
 if(!user.admin&&((await q('SELECT blocked FROM studio_members WHERE id=?',uid).first())?.blocked||JSON.parse(cfg?.body||'{}').maintenance))fail('Library unavailable.',403);
 const pref=await q('SELECT body FROM discovery_preferences WHERE uid=?',uid).first();
 if(req.method==='POST'){
 if(!sameOrigin(req))fail('Invalid origin.',403);
 const raw=await req.text();if(raw.length>80000)fail('Request too large.',413);const b=JSON.parse(raw);
 if(b.action==='preferences'){
 const arr=(v,max)=>Array.isArray(v)?[...new Set(v.filter(x=>typeof x==='string'&&x.length<=200))].slice(0,max):[];
 const data={enabled:b.enabled!==false,genres:arr(b.genres,15),fav:arr(b.fav,300),hidden:arr(b.hidden,300),followed:arr(b.followed,300)};
 await q('INSERT INTO discovery_preferences VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET body=excluded.body',uid,JSON.stringify(data)).run();
 if(!data.enabled)await q('DELETE FROM discovery_events WHERE uid=?',uid).run();
 await q('DELETE FROM discovery_cache WHERE uid=?',uid).run();return json({ok:true,preferences:data})
 }
 if(b.action==='refresh'){await q('DELETE FROM discovery_cache WHERE uid=?',uid).run();return json({ok:true})}
 if(JSON.parse(pref?.body||'{}').enabled!==true)return json({ok:true});
 if(!['play','skip','tick','impression'].includes(b.event)||typeof b.id!=='string'||!await q(librarySQL+' AND '+liveSQL+' AND t.id=?',b.id).first())fail('Invalid event.');
 const seconds=b.event==='tick'&&Number.isInteger(b.seconds)&&b.seconds>=1&&b.seconds<=30?b.seconds:0;
 const prior=await q('SELECT lastSeen,lastEvent,plays FROM discovery_events WHERE uid=? AND song=?',uid,b.id).first();
 if(prior&&prior.lastEvent===b.event&&Date.now()/1000-prior.lastSeen<(b.event==='tick'?10:2))return json({ok:true});
 await q('INSERT INTO discovery_events(uid,song,plays,seconds,skips,impressions,lastSeen,lastEvent) VALUES(?,?,?,?,?,?,unixepoch(),?) ON CONFLICT(uid,song) DO UPDATE SET plays=plays+excluded.plays,seconds=seconds+excluded.seconds,skips=skips+excluded.skips,impressions=impressions+excluded.impressions,lastSeen=excluded.lastSeen,lastEvent=excluded.lastEvent',uid,b.id,Number(b.event==='play'),seconds,Number(b.event==='skip'),Number(b.event==='impression'),b.event).run();if(b.event==='skip'||b.event==='play'&&(prior?.plays||0)%5===0)await q('DELETE FROM discovery_cache WHERE uid=?',uid).run();
 return json({ok:true})
 }
 if(req.method!=='GET')fail('Invalid method.',405);
 const tracks=await rows(librarySQL+' AND '+liveSQL+' ORDER BY t.rowid DESC');
 const edits=new Map((await rows('SELECT song,body FROM credit_reviews c WHERE version=(SELECT max(version) FROM credit_reviews WHERE song=c.song)')).map(x=>[x.song,JSON.parse(x.body)]));
 for(const t of tracks)t.artist=recordingCredits(edits.get(t.id)?.artist||t.artist).primary;
 const preferences=JSON.parse(pref?.body||'{}');
 if(preferences.enabled!==true)return json({items:[],preferences,generated:null});
 const cloud=await q('SELECT body FROM sona_cloud WHERE uid=?',uid).first(),saved=JSON.parse(cloud?.body||'{}'),merged={...saved,...preferences};
 const day=new Date().toISOString().slice(0,10),fingerprint=await hash(new TextEncoder().encode(JSON.stringify([tracks.map(t=>[t.id,t.revision,t.artist]),merged])));
 const cache=await q('SELECT * FROM discovery_cache WHERE uid=?',uid).first();
 if(cache?.day===day&&cache.fingerprint===fingerprint)return json({...JSON.parse(cache.body),preferences});
 const events=await rows('SELECT * FROM discovery_events WHERE uid=? ORDER BY lastSeen DESC LIMIT 2000',uid);
 const body={items:recommend(tracks,events,merged,uid+day),generated:new Date().toISOString(),source:'Daily catalogue recommendations'};
 await q('INSERT INTO discovery_cache VALUES(?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET day=excluded.day,fingerprint=excluded.fingerprint,body=excluded.body,created=excluded.created',uid,day,fingerprint,JSON.stringify(body),Math.floor(Date.now()/1000)).run();return json({...body,preferences})
}
