import {googleAuth,configured as googleConfigured} from './google-auth.js';
import {lookup} from './genre.js';
import {results as genreResults,progress as genreProgress,step as genreStep,control as genreControl} from './genre-job.js';
import {artworkApi} from './artwork.js';
import {discovery,recordingCredits,releaseType,releaseTypes} from './discovery.js';
import {studio as lyricStudio} from './lyrics.js';
import {session,authApi,sameOrigin,authHeaders} from './admin-auth.js';
// The Sites dispatcher authenticates each visitor. Never accept a user or role from the body.
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(value,status=200)=>Response.json(value,{status,headers});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const choose=(value,allowed)=>allowed.includes(value)?value:fail('Invalid option.');
const number=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max?v:fail('Invalid setting.');
const colors=['bg','surface','fg','button','accent'];
function validate(t){
 if(!t||typeof t!=='object')fail('Missing theme.');
 const palette={};
 for(const mode of ['light','dark']){
  const map={};
  for(const field of colors){
   const value=t.colors?.[mode]?.[field];
   if(value!=null){
    if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))fail('Invalid color.');
    map[field]=value;
   }
  }
  palette[mode]=map;
 }
 if(typeof t.image!=='string'||(!['','night','dawn','deep'].includes(t.image)&&!uuid.test(t.image)))fail('Invalid image.');
 return {
  mode:choose(t.mode,['light','dark','system']),colors:palette,
  light:choose(t.light,['white','cream']),dark:choose(t.dark,['midnight','amoled']),
  font:choose(t.font,['inter','system','manrope','lora','mono']),
  size:number(t.size,14,21),radius:number(t.radius,0,26),spacing:number(t.spacing,75,130),
  sidebar:choose(t.sidebar,['left','compact','right']),cards:choose(t.cards,['grid','small','list']),
  bar:choose(t.bar,['classic','compact','floating']),
  ...(t.mobileBars===undefined?{}:{mobileBars:choose(t.mobileBars,['standard','wide'])}),
  ...(t.mobileNav===undefined?{}:{mobileNav:choose(t.mobileNav,['label','icons'])}),image:t.image,
  opacity:number(t.opacity,0,100),blur:number(t.blur,0,32)
 }
}
function validateRecord(input){
 if(!input||!Array.isArray(input.saved)||input.saved.length>12)fail('Store up to 12 themes.');
 const seen=new Set();
 return {theme:input.theme===null?null:validate(input.theme),saved:input.saved.map(entry=>{
  const name=entry?.name;
  if(typeof name!=='string'||!name.trim()||name.length>44||seen.has(name.trim().toLowerCase()))fail('Choose a distinct name up to 44 characters.');
  seen.add(name.trim().toLowerCase());
  return {name:name.trim(),theme:validate(entry.theme)}
 })}
}
const themeList=record=>[record.theme,...record.saved.map(s=>s.theme)].filter(Boolean);
const images=record=>new Set(themeList(record).map(t=>t.image).filter(id=>uuid.test(id)));
const objectKey=(scope,id)=>'wallpapers/'+encodeURIComponent(scope)+'/'+id+'.jpg';
async function describe(request,env){
 const id=request.headers.get('oai-authenticated-user-id');
 const email=request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
 const platformOwner=!!(id&&email&&env.SONA_ADMIN_EMAIL&&email===env.SONA_ADMIN_EMAIL.trim().toLowerCase());
 const account=await session(request,env);
 if(!id&&!account){
  const token=deviceToken(request);
  if(token){
   const row=await env.DB.prepare('SELECT uid,owner,kind FROM sona_devices WHERE digest=? AND pending=0 AND expires>unixepoch()').bind(await deviceHash(token)).first();
   if(row)return {mine:row.uid,admin:!!row.owner,owner:!!row.owner,platformOwner:false,account:null,linked:row.kind!=='google',google:row.kind==='google'}
  }
 }
 const owner=platformOwner||account?.role==='owner';
 return {mine:id?'user:'+id:account?'admin:'+account.username:null,admin:!!(owner||account),owner:!!owner,platformOwner,platformIdentity:!!id,account}
}
async function read(db,scope){
 const row=scope&&await db.prepare('SELECT revision, value FROM appearance WHERE scope = ?').bind(scope).first();
 return row?{revision:row.revision,...JSON.parse(row.value)}:{revision:0,theme:null,saved:[]}
}
async function save(request,env,scope,site,existing){
 if((request.headers.get('sec-fetch-site')&&!['same-origin','none'].includes(request.headers.get('sec-fetch-site')))||request.headers.get('X-Sona-Edit')!=='1')fail('Use the Sona editor.',403);
 if(Number(request.headers.get('Content-Length'))>15000000)fail('Images are too large. Save fewer images at a time.',413);
 if(!request.headers.get('content-type')?.startsWith('multipart/form-data'))fail('Use the Sona editor.');
 let form,incoming;
 try{
  form=await request.formData();const str=form.get('appearance');
  if(typeof str!=='string'||str.length>36000)fail('Invalid appearance.');
  incoming=JSON.parse(str)
 }catch{fail('Unable to read settings.')}
 const conflict=()=>fail('These settings changed in another window. Reopen the editor and try again.',409);
 if(incoming?.revision!==existing.revision)conflict();
 const record=validateRecord(incoming);
 const old=images(existing),created=[];
 try{
  for(const id of images(record)){
   if(old.has(id))continue;
   let data;
   const upload=form.get('image-'+id);
   if(upload&&typeof upload.arrayBuffer==='function'){
    if(upload.size>1200000||upload.type!=='image/jpeg')fail('Please use a smaller image.');
    data=new Uint8Array(await upload.arrayBuffer());
    if(data.length<10||data[0]!==255||data[1]!==216||data[2]!==255||data.at(-2)!==255||data.at(-1)!==217)fail('Invalid image.');
   }else if(scope!=='site'&&site.theme?.image===id){
    const orig=await env.BUCKET.get(objectKey('site',id));
    if(!orig)fail('Choose a background image again.');
    data=await orig.arrayBuffer()
   }else fail('Unknown background image.');
   const replacement=crypto.randomUUID(),key=objectKey(scope,replacement);
   await env.BUCKET.put(key,data,{httpMetadata:{contentType:'image/jpeg'}});created.push(key);
   for(const t of themeList(record))if(t.image===id)t.image=replacement;
  }
  const value=JSON.stringify(record),revision=existing.revision+1;
  const write=existing.revision===0?
   env.DB.prepare('INSERT OR IGNORE INTO appearance(scope,revision,value) VALUES(?,?,?)').bind(scope,revision,value):
   env.DB.prepare('UPDATE appearance SET revision=?,value=? WHERE scope=? AND revision=?').bind(revision,value,scope,existing.revision);
  const result=await write.run();
  if(result.meta.changes!==1)conflict();
  const keep=images(record);
  for(const id of old)if(!keep.has(id))await env.BUCKET.delete(objectKey(scope,id)).catch(()=>{});
  return json({...record,revision})
 }catch(err){
  if(created.length&&err.status)await Promise.allSettled(created.map(key=>env.BUCKET.delete(key)));
  throw err
 }
}
async function api(request,env,path){
 const {mine,admin,owner,account,linked,google}=await describe(request,env);
 if(path==='/api/appearance'&&request.method==='GET'){
  const [site,personal]=await Promise.all([read(env.DB,'site'),read(env.DB,admin?mine:null)]);
  return json({signedIn:!!mine,linked:!!linked,google:!!google,googleAvailable:googleConfigured(env),admin,personal,site:admin?site:{...site,saved:[]}})
 }
 const image=/^\/api\/appearance\/(personal|site)\/([a-f0-9-]+)$/.exec(path);
 if(image&&request.method==='GET'&&uuid.test(image[2])){
  const scope=image[1]==='site'?'site':mine;
  if(image[1]==='personal'&&mine&&!admin)fail('Image unavailable.',404);
  if(!scope)fail('Sign in first.',401);
  const record=await read(env.DB,scope);
  if(scope==='site'&&!admin)record.saved=[];
  if(!images(record).has(image[2]))fail('Image unavailable.',404);
  const file=await env.BUCKET.get(objectKey(scope,image[2]));
  if(!file)fail('Image unavailable.',404);
  return new Response(file.body,{headers:{...headers,'Content-Type':'image/jpeg','Cross-Origin-Resource-Policy':'same-origin'}})
 }
 if(request.method==='PUT'&&['/api/appearance/personal','/api/appearance/site'].includes(path)){
  if(!mine)fail('Sign in to save your appearance.',401);
  const defaults=path.endsWith('/site');
  if(!admin||!owner&&account?.role==='analyst')fail('Only admins can change appearance.',403);
  if(defaults&&!owner)fail('Only the site owner can change defaults.',403);
  const site=await read(env.DB,'site');
  return save(request,env,defaults?'site':mine,site,defaults?site:await read(env.DB,mine))
 }
 return json({error:'Unknown action.'},404)
}
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/auth/google'||path.startsWith('/auth/google/')){try{return await googleAuth(request,env,path,await describe(request,env))}catch{return new Response('Sign-in unavailable. Return to Sona and try again.',{status:503,headers:{...headers,'Referrer-Policy':'no-referrer'}})}}
  if(path==='/api/genre/job'){
   try{
    const user=await describe(request,env),admin=user.admin&&user.account?.role!=='analyst';
    if(request.method==='GET'){if(!admin)return json({},403);return json(await genreProgress(env.DB,await genreCatalogue(env)))}
    if(request.method!=='POST'||!sameOrigin(request)||Number(request.headers.get('content-length'))>1000)return json({},403);
    const {action}=await request.json();
    if(action==='step'){
     const lock=await env.DB.prepare('SELECT paused,until_ms FROM genre_job WHERE id=1').bind().first();
     if(lock?.paused||lock?.until_ms>Date.now())return json({status:'busy or paused',wait:lock?.paused?60000:Math.min(60000,Math.max(3500,lock.until_ms-Date.now()))});
     return json(await genreStep(env.DB,await genreCatalogue(env),audioDigest))
    }
    if(!admin||!['pause','resume','retry'].includes(action))return json({},403);
    await genreControl(env.DB,action);return json(await genreProgress(env.DB,await genreCatalogue(env)))
   }catch(e){return json({error:'Genre job unavailable',wait:60000},503)}
  }
  if(path==='/api/genre'){
   if(request.method!=='POST'||!sameOrigin(request)||Number(request.headers.get('content-length'))>3000)return json({},403);
   try{return await lookup(request,env.DB,audioDigest,json)}catch{return json({wait:60000},503)}
  }
  if(path==='/api/discovery'){try{return await discovery({req:request,env,user:await describe(request,env),hash:audioDigest,fail,json,sameOrigin,librarySQL,liveSQL})}catch(e){return json({error:e.status?e.message:'Recommendations unavailable.'},e.status||500)}}
  if(path==='/link-app'&&request.method==='GET'){
   try{return linkPage(await describe(request,env),new URL(request.url).searchParams.has('returned'))}
   catch{return new Response('Sona could not check your account. Please reload this page.',{status:503,headers:authHeaders})}
  }
  if(path==='/api/device'){try{return await device(request,env)}catch(e){return json({error:e.status?e.message:'Device link unavailable.'},e.status||400)}}
  if(path==='/api/plus'){try{return await plus(request,env)}catch(e){return json({error:e.status?e.message:'Unable to complete action.'},e.status||400)}}
  if(path==='/api/requests'){try{return await requestDesk(request,env)}catch(e){return json({error:e.status?e.message:'Request failed.'},e.status||400)}}
  if(path.startsWith('/api/studio')){
   try{return await studio(request,env,path)}catch(e){return json({error:e.status?e.message:'Studio unavailable.'},e.status||500)}
  }
  if(path==='/api/spotify/callback' && request.method==='GET'){
   const query=new URL(request.url).searchParams;
   const out=new URLSearchParams();
   for(const key of ['state','code','error'])if(query.has(key))out.set(key,query.get(key));
   return new Response(null,{status:303,headers:{...headers,'Referrer-Policy':'no-referrer',Location:'/#spotify?'+out}});
  }
  if(path==='/admin/login'&&request.method==='GET')return new Response(LOGIN,{headers:{...authHeaders,'Content-Type':'text/html; charset=utf-8'}});
  if(path.startsWith('/api/admin/')){
   try{const user=await describe(request,env);const res=await authApi(request,env,path,user.owner);
    if(user.owner&&res.ok&&request.method==='POST'&&path.includes('accounts'))await audit(env,user,path);
    return res}
   catch{return json({error:'Admin service unavailable. Please retry.'},500)}
  }
  if(path==='/admin/access'||path==='/admin/access/'){
   const {owner,platformOwner,account}=await describe(request,env);
   if(!owner)return new Response('Owner access required.',{status:403,headers:authHeaders});
   return new Response(ACCESS,{headers:{...authHeaders,'Content-Type':'text/html; charset=utf-8'}})
  }
  if(path==='/admin'||path==='/admin/'){
   const {mine,admin,owner,account}=await describe(request,env);
   if(!mine)return new Response(null,{status:302,headers:{...headers,Location:'/admin/login'}});
   if(!admin)return new Response('Only the Sona owner can manage music.',{status:403,headers});
   return new Response(/* MANAGE */'',{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
  }
  if(path.startsWith('/api/music')){
   try{
    const user=await describe(request,env);
    const res=await music(request,env,path,user);
    if(path!=='/api/music/lyric-studio'&&res.ok&&user.admin&&['POST','PUT','DELETE'].includes(request.method))await audit(env,user,decodeURIComponent(res.headers.get('X-Sona-Action')||'')||request.method+' '+path).catch(()=>{});
    return res
   }catch(e){return json({error:e.status?e.message:'Music library unavailable. Please retry.'},e.status||500)}
  }
  if(path.startsWith('/api/')){
   try{return await api(request,env,path)}catch(e){return json({error:e.status?e.message:'Appearance could not be saved or loaded. Please retry.'},e.status||500)}
  }
  if(path==='/'||path==='/index.html')return new Response(SHELL,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
  return env.ASSETS?env.ASSETS.fetch(request):new Response('Not found',{status:404})
 }
};
const SHELL=/* HTML */'';
const LOGIN=/* LOGIN */'';
const ACCESS=/* ACCESS */'';

const librarySQL=`SELECT t.*, l.version lyricVersion, COALESCE(a.name,p.name) artist,
 COALESCE(a.id,p.id) artistId,COALESCE(a.bio,p.bio) bio,
 COALESCE(a.cover,p.cover) portrait,COALESCE(a.artworkBytes,p.artworkBytes) portraitSize,
 COALESCE(a.banner,p.banner) backdrop,COALESCE(a.bannerBytes,p.bannerBytes) backdropSize,
 CASE WHEN p.kind='album' THEN p.id ELSE '' END albumId,
 CASE WHEN p.kind='album' THEN p.name ELSE 'Singles' END album,
 COALESCE(NULLIF(t.cover,''),p.cover) image,
 COALESCE(NULLIF(t.artworkBytes,0),p.artworkBytes) imageSize,
 p.featured albumFeatured,p.released albumDate,p.releaseType
 FROM music t LEFT JOIN song_lyrics l ON t.id=l.song_id JOIN music p ON t.parent=p.id LEFT JOIN music a ON p.parent=a.id
 WHERE t.kind='song'`;
async function audioDigest(bytes){
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
async function genreCatalogue(env){
 const query=(sql,...args)=>env.DB.prepare(sql).bind(...args);
  const {results}=await query(librarySQL+' AND '+liveSQL+' ORDER BY t.rowid DESC').all();
  const reviews=new Map((await query('SELECT song,body FROM credit_reviews c WHERE version=(SELECT MAX(version) FROM credit_reviews WHERE song=c.song)').all()).results.map(r=>[r.song,JSON.parse(r.body)]));
  const releases=new Map((await query("SELECT m.id albumId,m.name album,m.released albumDate,m.releaseType FROM music m JOIN music p ON p.id=m.parent WHERE m.kind='album' AND m.trashed=0 AND p.trashed=0").all()).results.map(t=>[t.albumId,t]));
  for(const t of results){
   const r=reviews.get(t.id);t.primaryArtist=recordingCredits(t.artist).primary;if(t.creditText)t.artist=t.creditText;if(!r)continue;
   if(r.artist&&r.artist!==t.artist){t.primaryArtist=recordingCredits(r.artist).primary;t.artist=r.artist;t.artistId='';t.portrait=t.backdrop=t.bio=''}
   const a=releases.get(r.albumId);
   if(a){t.albumId=a.albumId;t.album=a.album;t.albumDate=a.albumDate;t.releaseType=a.releaseType}
   t.aliases=r.aliases||[]
  }
 return results
}
async function music(req,env,path,user){
 const {admin,mine,account,owner}=user;
 const cfg=await studioConfig(env);
 if(!admin&&mine){
  const uid=await audioDigest(new TextEncoder().encode(mine));
  if(path==='/api/music')await env.DB.prepare('INSERT INTO studio_members(id,seen) VALUES(?,unixepoch()) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen').bind(uid).run();
  if((await env.DB.prepare('SELECT blocked FROM studio_members WHERE id=?').bind(uid).first())?.blocked){
   if(path==='/api/music')return json({admin:false,songs:[],studio:{maintenance:true,announcement:'Shared library access restricted.'}});
   fail('Access restricted.',403)
  }
 }
 if(cfg.maintenance&&!admin){
  if(path==='/api/music')return json({admin:false,songs:[],studio:{maintenance:true,announcement:cfg.announcement||'Library maintenance in progress.'}});
  fail('Maintenance in progress.',503)
 }
 if(account?.role==='analyst'&&!owner&&req.method!=='GET')fail('Read-only role.',403);
 const query=(sql,...args)=>env.DB.prepare(sql).bind(...args);
 const get=id=>query('SELECT * FROM music WHERE id=?',id).first();
 if(path==='/api/music/lyric-studio')return lyricStudio({req,env,query,admin,owner,fail,json,sameOrigin,record:action=>audit(env,user,action),librarySQL});
 if(path==='/api/music'&&req.method==='GET'){
  const results=await genreCatalogue(env);
  const genres=await genreResults(env.DB,results);
  const artwork=new Map((await query('SELECT * FROM artist_artwork').all()).results.map(x=>[x.artist,x]));
  const publicPlaylists=await query('SELECT id,name,ids FROM studio_playlists WHERE published=1 ORDER BY updated DESC').all();
  return json({admin,canEditHome:owner,studio:cfg,playlists:publicPlaylists.results.map(x=>({id:x.id,name:x.name,ids:JSON.parse(x.ids),public:true,admin:true,readonly:true})),songs:results.map(t=>({
   primaryArtist:t.primaryArtist||recordingCredits(t.artist).primary,credits:recordingCredits(t.artist).credits,metadataReview:recordingCredits(t.artist).review,releaseType:releaseType(t.album,t.releaseType),aliases:t.aliases||[],trackNo:t.trackNo,artistId:t.artistId,bio:t.bio,albumId:t.albumId,
   portrait:t.portrait?'/api/music/portrait/'+t.id+'?v='+t.portrait:artwork.get(t.artistId)?.portrait||'',
   artworkCredit:!t.portrait?artwork.get(t.artistId)||null:null,
   banner:t.backdrop?'/api/music/backdrop/'+t.id+'?v='+t.backdrop:'',
   lyricVersion:t.lyricVersion||'',id:t.id,name:t.name,artist:t.artist,album:t.album,genre:t.genre,released:t.albumDate,genreResult:genres.get(t.id)||null,
   featured:!!(t.featured||t.albumFeatured),duration:t.duration,shared:true,
   video:t.video?'/api/music/video/'+t.id+'?v='+t.video:'',source:'/api/music/audio/'+t.id+'?v='+t.audio,art:t.image?'/api/music/cover/'+t.id+'?v='+t.image:''
  }))})
 }
 const lyricPath=path.match(/^\/api\/music\/lyrics\/([a-f0-9-]+)$/);
 if(lyricPath){
  const id=lyricPath[1];
  if(req.method==='GET'){
   const row=await query("SELECT l.body,l.version FROM music t LEFT JOIN song_lyrics l ON t.id=l.song_id JOIN music p ON p.id=t.parent LEFT JOIN music a ON a.id=p.parent WHERE t.id=? AND t.kind='song' AND t.trashed=0 AND p.trashed=0 AND COALESCE(a.trashed,0)=0 AND ((t.published=1 AND t.scheduled<=unixepoch()) OR ?=1)",id,Number(admin)).first();
   if(!row)fail('Song unavailable.',404);
   return json({lyrics:row.body||'',version:row.version||''})
  }
  if(!admin)fail('Sign in as an admin to publish lyrics.',mine?403:401);
  if(req.method!=='PUT'||!sameOrigin(req))fail('Invalid lyrics request.',403);
  const song=await get(id);
  if(song?.kind!=='song')fail('Song unavailable.',404);
  if(+req.headers.get('content-length')>500000)fail('Lyrics too long.',413);
  const data=await req.json().catch(()=>null);
  if(typeof data?.lyrics!=='string'||typeof data.version!=='string')fail('Invalid lyrics.');
  const lyrics=data.lyrics.trim().replace(/\r\n?/g,'\n');
  if(lyrics.length>100000||lyrics.includes('\0'))fail('Use UTF-8 text up to 100,000 characters.');
  const version=crypto.randomUUID();
  const result=data.version
   ?await query('UPDATE song_lyrics SET body=?,version=? WHERE song_id=? AND version=?',lyrics,version,id,data.version).run()
   :await query('INSERT INTO song_lyrics(song_id,body,version) VALUES(?,?,?) ON CONFLICT(song_id) DO NOTHING',id,lyrics,version).run();
  if(!result.meta.changes)fail('Lyrics changed elsewhere. Copy your edits and reopen the editor.',409);
  return json({lyrics,version})
 }
 const media=path.match(/^\/api\/music\/(audio|cover|video|portrait|backdrop)\/([a-f0-9-]+)$/);
 if(media&&['HEAD','GET'].includes(req.method)){
  const t=await query(librarySQL+' AND t.id=? AND t.trashed=0 AND p.trashed=0 AND COALESCE(a.trashed,0)=0'+(admin?'':' AND '+liveSQL),media[2]).first();
  if(!t||(!t.published&&!admin))fail('Unavailable.',404);
  const profile=['portrait','backdrop'].includes(media[1]),art=profile||media[1]==='cover',video=media[1]==='video',key=profile?t[media[1]]:art?t.image:video?t.video:t.audio,total=profile?t[media[1]+'Size']:art?t.imageSize:video?t.videoBytes:t.bytes;
  if(!key)fail('Unavailable.',404);
  const h={...headers,'Accept-Ranges':'bytes','Content-Type':art?'image/jpeg':video?t.videoMime:t.mime};
  let start=0,end=total-1;
  const range=req.headers.get('Range');
  if(range){
   const m=/^bytes=(\d*)-(\d*)$/.exec(range);
   start=m?.[1]?Number(m[1]):Math.max(0,total-Number(m?.[2]));
   if(m?.[1]&&m[2])end=Math.min(end,Number(m[2]));
   if(!m||!(start<=end))return new Response(null,{status:416,headers:{...h,'Content-Range':'bytes */'+total}});
   h['Content-Range']='bytes '+start+'-'+end+'/'+total;
  }
  const length=end-start+1;
  h['Content-Length']=String(length);
  let body=null;
  if(req.method==='GET'){
   const obj=await env.BUCKET.get('music/'+key,range?{range:{offset:start,length}}:undefined);
   if(!obj)fail('File missing.',404);
   body=obj.body
  }
  return new Response(body,{headers:h,status:range?206:200})
 }
 if(!admin)fail('Owner sign-in required.',mine?403:401);
 if(media?.[1]==='video'&&['PUT','DELETE'].includes(req.method)){
  if(req.headers.get('x-sona-edit')!=='1'||(req.headers.has('Origin')&&req.headers.get('Origin')!==new URL(req.url).origin))fail('Invalid request.',403);
  const song=await get(media[2]);
  if(song?.kind!=='song')fail('Choose a song.',404);
  if(req.headers.get('x-revision')!==song.revision)fail('Song changed. Reload before editing.',409);
  const upload=req.method==='PUT',key=upload?crypto.randomUUID():'';
  const size=upload?Number(req.headers.get('content-length')):0;
  const type=upload?req.headers.get('content-type'):'';
  if(upload){
   if(req.headers.get('x-rights')!=='yes')fail('Confirm video rights.');
   if(!['video/mp4','video/webm'].includes(type))fail('Use MP4 or WebM.');
   if(!req.body||!(size>=16&&size<=90*1024*1024))fail('Choose a video up to 90 MB.',413);
  }
  try{
   if(upload){
    await env.BUCKET.put('music/'+key,req.body);
    const file=await env.BUCKET.get('music/'+key,{range:{offset:0,length:16}});
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(type==='video/mp4'?String.fromCharCode(...bytes.slice(4,8))!=='ftyp':bytes.slice(0,4).join()!=='26,69,223,163')fail('Invalid video file.');
   }
   const r=await query('UPDATE music SET video=?,videoBytes=?,videoMime=?,revision=? WHERE id=? AND revision=?',key,size,type,crypto.randomUUID(),song.id,song.revision).run();
   if(!r.meta.changes)fail('Song changed. Reload before editing.',409);
  }catch(e){if(key)await env.BUCKET.delete('music/'+key).catch(()=>{});throw e}
  if(song.video)await env.BUCKET.delete('music/'+song.video).catch(()=>{});
  return json({ok:true})
 }
 if(path!=='/api/music/manage')fail('Not found.',404);
 if(req.method==='GET')return json({items:(await query("SELECT m.*,l.version lyricVersion FROM music m LEFT JOIN song_lyrics l ON l.song_id=m.id WHERE m.trashed=0 AND NOT EXISTS (SELECT 1 FROM music p LEFT JOIN music a ON p.parent=a.id WHERE p.id=m.parent AND (p.trashed>0 OR a.trashed>0)) ORDER BY m.rowid DESC").all()).results,inventory:(await query("SELECT sum(bytes) bytes,sum(videoBytes) videoBytes,sum(artworkBytes) artworkBytes,sum(bannerBytes) bannerBytes FROM music").all()).results,trash:(await query("SELECT * FROM music WHERE trashed>0 ORDER BY trashed DESC").all()).results,username:account?.username||'',role:owner?'owner':account?.role});
 if(req.method!=='POST'||req.headers.get('x-sona-edit')!=='1'||(req.headers.has('Origin')&&req.headers.get('Origin')!==new URL(req.url).origin))fail('Invalid request.',403);
 if(Number(req.headers.get('content-length'))>36*1024*1024)fail('Upload too large.',413);
 const f=await req.formData(),field=(k,max=140)=>String(f.get(k)||'').trim().slice(0,max);
 const id=field('id')||crypto.randomUUID(),old=await get(id);
 if(field('id')&&(!old||old.revision!==field('revision')))fail('Library changed. Reload to continue.',409);
 const rev=crypto.randomUUID(),action=field('action');
 const sourceCredits=f.has('creditText')?field('creditText',400):old?.creditText||'';
 const type=f.has('releaseType')?choose(field('releaseType'),releaseTypes):old?.releaseType||'unknown';
 const done=(value={ok:true})=>{const res=json(value);res.headers.set('X-Sona-Action',encodeURIComponent(action+' · '+(old?.name||field('name'))));return res};
 const check=r=>{if(!r.meta.changes)fail('Library changed. Reload to continue.',409)};
 const remove=key=>key&&env.BUCKET.delete('music/'+key).catch(()=>{});
 if(old?.trashed&&action!=='restore')fail('Restore the item first.',409);
 if(old&&['delete','restore'].includes(action)){
  if(action==='restore'&&old.parent&&(await get(old.parent))?.trashed)fail('Restore its parent first.');
  check(await query('UPDATE music SET trashed=?,revision=? WHERE id=? AND revision=?',action==='delete'?Date.now():0,rev,id,old.revision).run());
  return done({ok:true})
 }
 if(old?.kind==='song'&&action==='schedule'){
  const scheduled=number(Number(field('scheduled')),0,4102444800);
  if(scheduled&&field('rights')!=='yes')fail('Confirm distribution rights.');
  check(await query('UPDATE music SET scheduled=?,published=?,revision=? WHERE id=? AND revision=?',scheduled,Number(!!scheduled),rev,id,old.revision).run());return done({ok:true})
 }
 if(action==='merge'&&old?.kind==='artist'){
  const target=await get(field('parent'));
  if(target?.kind!=='artist'||target.trashed||target.id===id)fail('Choose a different artist.');
  const children=(await query('SELECT * FROM music WHERE parent=?',id).all()).results;
  for(const row of [old,...children])await query('INSERT INTO catalogue_snapshots(id,item,before,applied,created) VALUES(?,?,?,?,unixepoch())',crypto.randomUUID(),row.id,JSON.stringify(row),rev).run();
  await query('UPDATE music SET parent=?,revision=? WHERE parent=?',target.id,rev,id).run();
  check(await query('UPDATE music SET trashed=?,revision=? WHERE id=? AND revision=?',Date.now(),rev,id,old.revision).run());
  return done({ok:true})
 }
 if(action==='removeEmptyGroup'&&['artist','album'].includes(old?.kind)){
  if(await query('SELECT id FROM music WHERE parent=? LIMIT 1',id).first())fail('Move or remove the songs or albums inside first.');
  check(await query('DELETE FROM music WHERE id=? AND revision=?',id,old.revision).run());
  await remove(old.banner);await remove(old.video);await remove(old.audio);await remove(old.cover);return done({ok:true})
 }
 if(['publish','hide'].includes(action)&&old?.kind==='song'){
  if(action==='publish'&&field('rights')!=='yes')fail('Confirm distribution rights.');
  check(await query('UPDATE music SET published=?,scheduled=0,revision=? WHERE id=? AND revision=?',Number(action==='publish'),rev,id,old.revision).run());
  return done({ok:true})
 }
 if(action==='moveTrack'&&old?.kind==='song'){
  const album=await get(field('parent')),source=await get(old.parent);
  if(!album||album.kind!=='album'||album.revision!==field('albumRevision'))fail('Album changed. Refresh and retry.',409);
  if(!source||(source.kind==='artist'?source.id:source.parent)!==album.parent)fail('Choose a song by the same artist.');
  await query('INSERT INTO catalogue_snapshots(id,item,before,applied,created) VALUES(?,?,?,?,unixepoch())',crypto.randomUUID(),old.id,JSON.stringify(old),rev).run();
  check(await query('UPDATE music SET parent=?,revision=? WHERE id=? AND revision=? AND EXISTS (SELECT 1 FROM music WHERE id=? AND revision=?)',album.id,rev,id,old.revision,album.id,album.revision).run());
  return done({ok:true,id})
 }
 if(action!=='save')fail('Unknown action.');
 const kind=old?.kind||choose(field('kind'),['song','album','artist']),name=field('name'),parent=kind==='artist'?null:field('parent');
 if(kind==='artist'&&name!==old?.name&&/^(?:cast|actor|actress|director|starring|film|movie|label|composer|producer|lyricist|lyrics)\s*[:=-]|^(?:unknown artist|various artists)$/i.test(name.trim()))fail('Review the recording artist before saving.');
 if(!name)fail('Enter a name.');
 if(kind==='artist'&&(!old||old.name!==name)&&recordingCredits(name).review)fail('Choose one reviewed primary artist. Keep other performers in song credits.');
 if(kind!=='artist'){
  const p=await get(parent);
  if(!p||p.trashed||!(p.kind==='artist'||kind==='song'&&p.kind==='album'))fail('Choose an artist or album.');
 }
 const trackNo=kind==='song'?(f.has('trackNo')?Number(field('trackNo')):old?.trackNo||0):0;
 if(!Number.isInteger(trackNo)||trackNo<0||trackNo>9999)fail('Invalid track number.');
 let snapshot;
 if(old&&(parent!==old.parent||name!==old.name||sourceCredits!==old.creditText||kind==='album'&&type!==old.releaseType)){
 snapshot=crypto.randomUUID();
 await query('INSERT INTO catalogue_snapshots(id,item,before,applied,created) VALUES(?,?,?,?,unixepoch())',snapshot,id,JSON.stringify(old),rev).run();
 }
 const clearArt=old&&kind==='song'&&field('removeAddedCover')==='yes';
 const audio=f.get('audio'),cover=f.get('cover'),banner=kind==='artist'?f.get('banner'):null;
 const bio=kind==='artist'?(f.has('bio')?field('bio',1500):old?.bio||''):'';
 if(banner?.size&&(banner.size<2||banner.size>2097152||new DataView(await banner.slice(0,2).arrayBuffer()).getUint16(0)!==65496))fail('Use JPEG banners up to 2 MB.');
 const backdrop=banner?.size?crypto.randomUUID():old?.banner||'';
 let mime=old?.mime||'',duration=old?.duration||0;
 const publishNow=kind==='song'&&!old&&field('publishNow')==='yes';
 if(publishNow&&field('rights')!=='yes')fail('Confirm distribution rights.');
 const replaceAudio=old&&kind==='song'&&audio?.size;
 if(kind==='song'&&(!old||replaceAudio)){
  mime='';if(!audio?.size||audio.size>32*1024*1024)fail('Choose an audio file up to 32 MB.');
  const b=new Uint8Array(await audio.slice(0,16).arrayBuffer()),tag=String.fromCharCode(...b);
  const ext=audio.name.toLowerCase().split('.').pop();
  if(ext==='mp3'&&(tag.startsWith('ID3')||b[0]===255&&(b[1]&224)===224))mime='audio/mpeg';
  if(ext==='flac'&&tag.startsWith('fLaC'))mime='audio/flac';
  if(ext==='wav'&&tag.startsWith('RIFF')&&tag.slice(8,12)==='WAVE')mime='audio/wav';
  if(ext==='m4a'&&tag.slice(4,8)==='ftyp')mime='audio/mp4';
  duration=Number(field('duration'));
  if(!mime||!(duration>0&&duration<86400))fail('Invalid audio format or duration.');
 }
 if(cover?.size){
  if(cover.size>2*1024*1024||new DataView(await cover.slice(0,2).arrayBuffer()).getUint16(0)!==65496)fail('Use JPEG artwork up to 2 MB.')
 }
 let digest=null,bytes;
 const rejectDuplicate=async()=>{
  const match=await query(librarySQL+' AND t.audioDigest=?',digest).first();
  if(match)fail('Duplicate audio already saved as “'+match.name+'” · '+match.artist+' · '+match.album+' ('+(match.published?'published':'draft')+').',409)
 };
 if((!old||replaceAudio)&&kind==='song'){
  bytes=await audio.arrayBuffer();
  digest=await audioDigest(bytes);
  await rejectDuplicate();
  // Only older tracks of identical size can match. Index them lazily.
  const legacy=await query("SELECT id,audio FROM music WHERE kind='song' AND audioDigest IS NULL AND bytes=?",audio.size).all();
  for(const track of legacy.results){
   const obj=await env.BUCKET.get('music/'+track.audio);
   if(!obj)continue;
   const hash=await audioDigest(await obj.arrayBuffer());
   await query('UPDATE OR IGNORE music SET audioDigest=? WHERE id=? AND audioDigest IS NULL',hash,track.id).run();
   if(hash===digest)await rejectDuplicate()
  }
 }
 const audioKey=replaceAudio?crypto.randomUUID():old?.audio||(mime?crypto.randomUUID():''),image=cover?.size?crypto.randomUUID():clearArt?'':old?.cover||'';
 try{
  if((!old||replaceAudio)&&audioKey)await env.BUCKET.put('music/'+audioKey,bytes);
  if(cover?.size)await env.BUCKET.put('music/'+image,await cover.arrayBuffer());
  if(banner?.size)await env.BUCKET.put('music/'+backdrop,await banner.arrayBuffer());
  const fields=[trackNo,bio,backdrop,banner?.size||old?.bannerBytes||0,name,parent,field('genre',60),field('released',10),image,cover?.size||(clearArt?0:old?.artworkBytes||0),Number(field('featured')==='yes'),rev];
  if(replaceAudio)check(await query('UPDATE music SET audio=?,mime=?,bytes=?,duration=?,audioDigest=?,revision=? WHERE id=? AND revision=?',audioKey,mime,audio.size,duration,digest,rev,id,old.revision).run());
  else if(old)check(await query('UPDATE music SET trackNo=?,bio=?,banner=?,bannerBytes=?,name=?,parent=?,genre=?,released=?,cover=?,artworkBytes=?,featured=?,revision=? WHERE id=? AND revision=?',...fields,id,old.revision).run());
  else await query('INSERT INTO music (trackNo,bio,banner,bannerBytes,name,parent,genre,released,cover,artworkBytes,featured,revision,id,kind,audio,mime,bytes,duration,published,audioDigest) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',...fields,id,kind,audioKey,mime,mime?audio.size:0,duration,Number(publishNow),digest).run();
 }catch(e){
  if(!old||replaceAudio)await remove(audioKey);if(cover?.size)await remove(image);if(banner?.size)await remove(backdrop);if(digest)await rejectDuplicate();throw e
 }
 if(kind==='song'&&sourceCredits!==old?.creditText)await query('UPDATE music SET creditText=? WHERE id=?',sourceCredits,id).run();
 if(snapshot)await audit(env,user,'Catalogue snapshot '+snapshot);
 if(kind==='album')await query('UPDATE music SET releaseType=? WHERE id=?',type,id).run();
 if(replaceAudio)await remove(old.audio);
 if(banner?.size)await remove(old?.banner);
 if(cover?.size||clearArt)await remove(old?.cover);
 return done({ok:true,id,revision:rev})
}
const liveSQL=" t.trashed=0 AND t.published=1 AND t.scheduled<=unixepoch() AND p.trashed=0 AND COALESCE(a.trashed,0)=0 ";
async function studioConfig(env){
 const row=await env.DB.prepare("SELECT * FROM studio_settings WHERE id=1").bind().first();
 return row?{...JSON.parse(row.body),revision:row.revision}:{revision:''}
}
async function audit(env,user,action){
 await env.DB.prepare('INSERT INTO studio_events(actor,action,created) VALUES(?,?,unixepoch())').bind(user.account?.username||'Site owner',action.slice(0,200)).run()
}
async function studio(req,env,path){
 const user=await describe(req,env),{admin,owner}=user;
 const q=(sql,...params)=>env.DB.prepare(sql).bind(...params);
 const rows=async(sql,...p)=>(await q(sql,...p).all()).results;
 const cfg=await studioConfig(env);
 if(path==='/api/studio/banner'&&req.method==='GET'){
  if(!cfg.hero?.image||new URL(req.url).searchParams.get('v')!==cfg.hero.image)fail('Unavailable',404);
  const obj=await env.BUCKET.get('home/'+cfg.hero.image);
  if(!obj)fail('Unavailable',404);
  return new Response(obj.body,{headers:{...headers,'Content-Type':'image/jpeg'}})
 }
 const multipart=path==='/api/studio/settings'&&req.headers.get('content-type')?.startsWith('multipart/form-data');
 if(req.method==='POST'&&(!sameOrigin(req)||Number(req.headers.get('content-length'))>(multipart?2300000:80000)))fail('Invalid request.',403);
 if(path==='/api/studio/listen'&&req.method==='POST'){
  const {id,listener,event,seconds}=await req.json();
  if(!uuid.test(id)||!uuid.test(listener)||!['play','skip','tick'].includes(event))fail('Invalid listen');
  if(cfg.maintenance||!await q(librarySQL+' AND '+liveSQL+' AND t.id=?',id).first())return json({});
  const secs=event==='tick'?number(seconds,1,60):0;
  await q("INSERT INTO listening(day,listener,song,plays,seconds,skips,lastSeen) VALUES(date('now','+330 minutes'),?,?,?,?,?,unixepoch()) ON CONFLICT(day,listener,song) DO UPDATE SET plays=plays+excluded.plays,seconds=seconds+excluded.seconds,skips=skips+excluded.skips,lastSeen=excluded.lastSeen",listener,id,Number(event==='play'),secs,Number(event==='skip')).run();
  return json({ok:true})
 }
 if(!admin)fail('Admin required.',403);
 if(path==='/api/studio/artwork'){
  if(!owner)fail('Owner required.',403);
  const response=await artworkApi({req,env,q,rows,fail,json});if(req.method==='POST'&&response.ok)await audit(env,user,'Artist artwork updated');return response
 }
 if(path==='/api/studio/discovery-refresh'&&req.method==='POST'){if(!owner)fail('Owner required.',403);await q('DELETE FROM discovery_cache').run();await audit(env,user,'Refreshed daily recommendations');return json({ok:true})}
 if(path==='/api/studio/catalogue'){
  if(!owner)fail('Owner required.',403);
  if(req.method==='GET'){
   const items=await rows('SELECT id,kind,name,parent,releaseType,revision FROM music WHERE trashed=0');
   const names=new Map();for(const x of items){const key=x.kind+'|'+(x.parent||'')+'|'+x.name.normalize('NFKC').trim().toLowerCase();names.set(key,[...(names.get(key)||[]),x.id])}
   return json({uncertainArtists:items.filter(x=>x.kind==='artist'&&recordingCredits(x.name).review),unclassifiedReleases:items.filter(x=>x.kind==='album'&&x.releaseType==='unknown'),possibleDuplicates:[...names.values()].filter(x=>x.length>1),snapshots:await rows('SELECT id,item,applied,created,restored FROM catalogue_snapshots ORDER BY created DESC LIMIT 100')})
  }
  const b=await req.json();
  if(req.method!=='POST'||b.action!=='rollback'||!uuid.test(b.id))fail('Invalid repair.');
  const row=await q('SELECT * FROM catalogue_snapshots WHERE id=? AND restored=0',b.id).first();if(!row)fail('Snapshot unavailable.',404);
  const before=JSON.parse(row.before),current=await q('SELECT * FROM music WHERE id=?',row.item).first();
  if(!current||current.revision!==row.applied)fail('Item changed after this repair. Review manually; later edits were preserved.',409);
  for(const key of ['audio','cover','banner','video'])if(current[key]!==before[key])fail('Media changed during this edit. Restore relationships manually from the backup.',409);
  const revision=crypto.randomUUID();
  const result=await q('UPDATE music SET name=?,parent=?,trackNo=?,genre=?,released=?,releaseType=?,creditText=?,trashed=?,revision=? WHERE id=? AND revision=?',before.name,before.parent,before.trackNo,before.genre,before.released,before.releaseType,before.creditText,before.trashed,revision,row.item,row.applied).run();
  if(!result.meta.changes)fail('Item changed. Reload.',409);
  await q('UPDATE catalogue_snapshots SET restored=1 WHERE id=?',row.id).run();
  await audit(env,user,'Rolled back catalogue snapshot '+row.id);return json({ok:true})
 }
 if(path==='/api/studio/intelligence'){
  if(user.account?.role==='analyst'&&!owner)fail('Read only.',403);
  if(req.method==='GET')return json(await rows('SELECT * FROM credit_reviews ORDER BY version DESC'));
  if(req.method!=='POST')fail('Invalid action.');
  const b=await req.json();
  if(!uuid.test(b.song)||!await q("SELECT id FROM music WHERE kind='song' AND trashed=0 AND id=?",b.song).first())fail('Invalid track.');
  if(b.albumId&&(!uuid.test(b.albumId)||!await q("SELECT id FROM music WHERE kind='album' AND trashed=0 AND id=?",b.albumId).first()))fail('Invalid album.');
  const artist=String(b.artist||'').trim();
  if(!b.reset&&(!artist||artist.length>200))fail('Check artist.');
  const data=b.reset?{}:{artist,albumId:b.albumId||'',aliases:String(b.aliases||'').slice(0,300).split(',').map(s=>s.trim()).filter(Boolean)};
  number(b.version,0,100000);
  const result=await q("INSERT OR IGNORE INTO credit_reviews SELECT ?,?,?,unixepoch() WHERE ?=(SELECT coalesce(max(version),0) FROM credit_reviews WHERE song=?)",b.song,b.version+1,JSON.stringify(data),b.version,b.song).run();
  if(!result.meta.changes)fail('Review changed. Reload.',409);
  await audit(env,user,'Reviewed credits '+b.song);return json({ok:true})
 }
 if(path==='/api/studio'&&req.method==='GET'){
  const today="date('now','+330 minutes')";
  const stats=await q("SELECT count(distinct listener) monthly,count(distinct case when day="+today+" then listener end) daily,count(distinct case when lastSeen>unixepoch()-65 then listener end) live,sum(seconds) seconds,sum(plays) plays FROM listening WHERE day>=date("+today+",'-29 days')").first();
  const songs=await rows("SELECT song,sum(plays) plays,sum(skips) skips,sum(case when day="+today+" then plays else 0 end) recent FROM listening WHERE day>=date("+today+",'-29 days') GROUP BY song ORDER BY plays DESC");
  return json({stats,songs,cfg,owner,users:(await q('SELECT count(*) n FROM studio_members').first()).n,events:await rows('SELECT * FROM studio_events ORDER BY id DESC LIMIT 60'),members:owner?await rows('SELECT * FROM studio_members ORDER BY seen DESC LIMIT 500'):[]})
 }
 if(path==='/api/studio/backup'&&req.method==='GET'){
  if(!owner)fail('Owner required.',403);
  const key=new URL(req.url).searchParams.get('asset');
  if(!key)return json({items:await rows('SELECT * FROM music'),lyrics:await rows('SELECT * FROM song_lyrics'),creditReviews:await rows('SELECT * FROM credit_reviews'),playlists:await rows('SELECT * FROM studio_playlists'),snapshots:await rows('SELECT * FROM catalogue_snapshots'),cfg});
  if(!uuid.test(key)||!await q('SELECT id FROM music WHERE ? IN(audio,video,cover,banner)',key).first())fail('Unavailable',404);
  const obj=await env.BUCKET.get('music/'+key);
  if(!obj)fail('File missing',404);
  return new Response(obj.body,{headers:{...headers,'Content-Type':'application/octet-stream'}})
 }
 if(req.method!=='POST'||!owner)fail('Owner required.',403);
 const form=multipart?await req.formData():null;
 const body=form?JSON.parse(form.get('settings')):await req.json();
 if(path==='/api/studio/member'){
  if(!/^[a-f0-9]{64}$/.test(body.id))fail('Invalid account');
  await q('UPDATE studio_members SET blocked=? WHERE id=?',Number(!!body.blocked),body.id).run();
  await audit(env,user,(body.blocked?'Blocked ':'Unblocked ')+body.id.slice(0,10));return json({ok:true})
 }
 if(path==='/api/studio/playlists'){
  if(!body.id||!body.name||!Array.isArray(body.ids))fail('Invalid playlist.');
  const id=uuid.test(body.id)?body.id:crypto.randomUUID(),name=String(body.name).trim().slice(0,80);
  const ids=[...new Set(body.ids.filter(x=>uuid.test(x)))].slice(0,1000);
  await q('INSERT INTO studio_playlists(id,name,ids,published,created,updated) VALUES(?,?,?,?,unixepoch(),unixepoch()) ON CONFLICT(id) DO UPDATE SET name=excluded.name,ids=excluded.ids,published=excluded.published,updated=unixepoch()',id,name,JSON.stringify(ids),Number(body.published!==false)).run();
  await audit(env,user,(body.published===false?'Unpublished ':'Published ')+name);return json({ok:true,id,name,ids,published:body.published!==false})
 }
 if(path!=='/api/studio/settings')fail('Not found',404);
 const str=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
 const h=body.hero||{},file=form?.get('image');
 if(file&&(!file.size||file.size>2097152||file.size<3||new DataView(await file.slice(0,2).arrayBuffer()).getUint16(0)!==65496))fail('Use a JPEG under 2 MB.');
 const image=file?crypto.randomUUID():h.background==='custom'?cfg.hero?.image||'':'';
 const hero={image,background:image?'custom':choose(h.background||'night',['night','deep','dawn']),title:str(h.title,48),label:str(h.label,36),
 hidden:['banner','label','stats','play','shuffle','greeting','moods','personalized','madeForYou','curated','videos','featured','added','recent','picks','playlists'].filter(k=>Array.isArray(h.hidden)&&h.hidden.includes(k)),
 autoplay:h.autoplay!==false,carouselSeconds:[4,6,8,10].includes(h.carouselSeconds)?h.carouselSeconds:0};
 const order=['madeForYou','curated','videos','featured','added','recent','picks','playlists'];
 hero.order=[...new Set(Array.isArray(h.order)?h.order.filter(k=>order.includes(k)):[])];hero.order.push(...order.filter(k=>!hero.order.includes(k)));
 const config={hero,maintenance:!!body.maintenance,announcement:str(body.announcement,300),sections:body.sections.slice(0,40).map(s=>({
  title:str(s.title,70),type:choose(s.type,['songs','artists','albums','playlist','banner']),ids:s.ids.filter(id=>uuid.test(id)).slice(0,500)
 }))};
 const rev=crypto.randomUUID(),data=JSON.stringify(config);
 if(file)await env.BUCKET.put('home/'+image,await file.arrayBuffer());
 const result=body.revision?await q('UPDATE studio_settings SET body=?,revision=? WHERE id=1 AND revision=?',data,rev,body.revision).run():await q('INSERT OR IGNORE INTO studio_settings VALUES(1,?,?)',data,rev).run();
 if(!result.meta.changes){
  if(file)await env.BUCKET.delete('home/'+image);
  fail('Settings changed. Reload before editing.',409)
 }
 if(cfg.hero?.image&&cfg.hero.image!==image)await env.BUCKET.delete('home/'+cfg.hero.image).catch(()=>{});
 await audit(env,user,'Updated homepage and site controls');return json({...config,revision:rev})
}
async function requestDesk(req,env){
 const {mine,admin,account,owner}=await describe(req,env);
 if(!mine)fail('Sign in to Sona first.',401);
 const uid=await audioDigest(new TextEncoder().encode(mine));
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args), rows=async(...args)=>(await q(...args).all()).results;
 if(!admin&&((await studioConfig(env)).maintenance||(await q('SELECT blocked FROM studio_members WHERE id=?',uid).first())?.blocked))fail('Library unavailable.',403);
 const board=new URL(req.url).searchParams.has('admin');
 if(board&&(!admin||account?.role==='analyst'&&!owner))fail('Admin required.',403);
 const normal=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
 const tracks=await rows("SELECT id,name,artist,album,duration FROM ("+librarySQL+' AND '+liveSQL+')');
 const byTitle=new Map();
 for(const t of tracks){const key=normal(t.name);if(!byTitle.has(key))byTitle.set(key,[]);byTitle.get(key).push(t)}
 const match=x=>{
  const candidates=(byTitle.get(normal(x.title))||[]).filter(t=>normal(t.artist)===normal(x.artist)&&(!x.duration||Math.abs(t.duration-x.duration)<=3));
  const exact=candidates.filter(t=>normal(t.album)===normal(x.album));
  return (exact.length===1?exact:candidates).length===1?(exact[0]||candidates[0]).id:''
 };
 const check=(s,n)=>{if(typeof s!=='string'||s.length>n)fail('Check field length.');return s.trim()};
 if(req.method==='POST'){
  if(!sameOrigin(req))fail('Invalid origin.',403);
  const raw=await req.text();if(raw.length>95000)fail('Batch too large.');
  const b=JSON.parse(raw),k=check(b.k||'',600);
  if(board){
   if(!await q("SELECT k FROM requests WHERE k=? AND alias=''",k).first())fail('Refresh requests.');
   if(b.merge){
    if(k===b.merge||!await q("SELECT k FROM requests WHERE k=? AND alias=''",b.merge).first())fail('Invalid merge.');
    await q("UPDATE requests SET alias=? WHERE k=? OR alias=?",b.merge,k,k).run()
   }else{
    const status=choose(b.status,['Pending','In Progress','Unavailable','Rejected','Added']);
    if(status==='Added'&&!tracks.some(t=>t.id===b.song))fail('Select a published song.');
    await q('UPDATE requests SET status=?,song=?,reason=?,memo=? WHERE k=?',status,status==='Added'?b.song:'',check(b.reason||'',300),check(b.memo||'',1000),k).run()
   }
   await audit(env,{account},'Request '+(b.merge?'merged':b.status)+' '+k.slice(0,80))
  }else if(b.cancel){
   await q("DELETE FROM demand WHERE uid=? AND k IN (SELECT k FROM requests WHERE k=? OR alias=?) AND EXISTS(SELECT 1 FROM requests WHERE k=? AND status='Pending')",uid,k,k,k).run()
  }else if(b.remove){
   await q('DELETE FROM demand WHERE uid=? AND src=? AND src NOT LIKE ?'+(b.pos==null?'':' AND pos=?'),uid,b.remove,'manual:%',...(b.pos==null?[]:[b.pos])).run()
  }else{
   const manual=!b.src;
   if(!Array.isArray(b.items)||!b.items.length||b.items.length>(manual?1:50))fail('Invalid batch.');
   if(!manual&&!/^(playlist|album|liked):[A-Za-z0-9]{1,30}$/.test(b.src))fail('Invalid source.');
   const limit=Number(env.REQUEST_LIMIT||30);
   if((await q('SELECT count(*) n FROM demand WHERE uid=? AND created>unixepoch()-3600 AND src LIKE ?',uid,manual?'manual:%':'%').first()).n>=(manual?limit:10000))fail('Hourly limit reached. Try later.',429);
   const data=b.items.map((x,i)=>{
    const title=check(x.title,200),artist=check(x.artist,200),album=check(x.album||'',200),url=check(x.url||'',400),duration=number(x.duration||0,0,86400),isrc=check(x.isrc||'',20);
    if(!normal(title)||!normal(artist)||url&&!/^https:\/\/(open\.spotify\.com|music\.apple\.com|(?:music\.|www\.)?youtube\.com|youtu\.be)\/\S+$/i.test(url))fail('Check title, artist and music link.');
    const key=JSON.stringify([normal(title),normal(artist),normal(album),isrc||duration||'']);
    if(key.length>600)fail('Shorten metadata.');
    return {title,artist,album,duration,isrc,url,k:key,song:match({title,artist,album,duration}),note:check(x.note||'',500),src:manual?'manual:'+key:b.src,label:check(b.label||'',200),pos:manual?0:number(b.start,0,100000)+i}
   });
   if(manual&&data[0].song)return json({song:data[0].song});
   const candidates=await rows("SELECT k,title,artist,album,isrc,duration FROM requests WHERE alias='' AND status!='Matched'");
   for(const x of data){
    const same=candidates.filter(y=>normal(y.title)===normal(x.title)&&normal(y.artist)===normal(x.artist)&&(!x.album||!y.album||normal(y.album)===normal(x.album))&&(!x.isrc||!y.isrc||x.isrc===y.isrc)&&(!x.duration||!y.duration||Math.abs(x.duration-y.duration)<=3));
    if(same.length===1&&(!x.isrc||same[0].isrc||manual))x.k=same[0].k;
    if(manual)x.src='manual:'+x.k
   }
   const payload=JSON.stringify(data);
   await q("INSERT OR IGNORE INTO requests(k,title,artist,album,duration,isrc,song,status) SELECT value->>'k',value->>'title',value->>'artist',value->>'album',value->>'duration',value->>'isrc',value->>'song',CASE WHEN value->>'song'='' THEN 'Pending' ELSE 'Matched' END FROM json_each(?)",payload).run();
   const result=await q("INSERT OR IGNORE INTO demand SELECT ?,value->>'src',value->>'pos',value->>'k',value->>'label',value->>'url',value->>'note',unixepoch() FROM json_each(?)",uid,payload).run();
   return json({saved:result.meta.changes,matched:data.filter(t=>t.song).length})
  }
  return json({ok:true})
 }
 const all=await rows("SELECT d.uid,d.src,d.label,d.pos,d.created,d.url,d.note,r.*,r.k master FROM demand d JOIN requests a ON a.k=d.k JOIN requests r ON r.k=coalesce(nullif(a.alias,''),a.k) "+(board?'':'WHERE d.uid=? ')+'ORDER BY d.created DESC',...(board?[]:[uid]));
 const groups=new Map(),lists=new Map(),live=new Set(tracks.map(t=>t.id));
 for(const d of all){
  const key=d.master;
  let x=groups.get(key);
  if(!x){
   const song=live.has(d.song)?d.song:['Pending','In Progress','Matched','Added'].includes(d.status)?match(d):'';
   x={k:key,title:d.title,artist:d.artist,album:d.album,song,status:song?'Added':['Added','Matched'].includes(d.status)?'Pending':d.status,reason:d.reason,first:d.created,last:d.created,users:new Set(),sources:new Set(),links:new Set(),notes:new Set(),memo:board?d.memo:undefined,matched:d.status==='Matched'};
   groups.set(key,x)
  }
  x.users.add(d.uid);x.first=d.created;if(d.url)x.links.add(d.url);if(d.note)x.notes.add(d.note);
  const manual=d.src.startsWith('manual:');x.sources.add(manual?'Manual':'Spotify');
  if(!manual&&!board){
   if(!lists.has(d.src))lists.set(d.src,{id:d.src,name:d.label,entries:[],readonly:true,imported:true});
   lists.get(d.src).entries.push({pos:d.pos,id:x.song,title:x.title,status:x.status})
  }
 }
 return json({items:[...groups.values()].filter(x=>!x.matched||!x.song).map(x=>({...x,users:x.users.size,sources:[...x.sources],links:[...x.links],notes:[...x.notes]})),lists:[...lists.values()].map(l=>({...l,ids:l.entries.sort((a,b)=>a.pos-b.pos).map(e=>e.id).filter(Boolean)})),tracks:board?tracks:undefined})
}
async function plus(req,env){
 const {mine,admin}=await describe(req,env);
 const uid=mine?await audioDigest(new TextEncoder().encode(mine)):null;
 const q=(sql,...params)=>env.DB.prepare(sql).bind(...params);
 if(!admin&&((await studioConfig(env)).maintenance||uid&&(await q('SELECT blocked FROM studio_members WHERE id=?',uid).first())?.blocked))fail('Library unavailable.',403);
 const id=new URL(req.url).searchParams.get('link');
 if(id&&req.method==='GET'){
  const row=await q('SELECT body FROM sona_links WHERE id=?',id).first();
  if(!row)fail('Playlist unavailable or private.',404);
  return json(JSON.parse(row.body))
 }
 if(!uid)fail('Sign in to Sona in Settings first.',401);
 if(req.method==='GET'){
  const row=await q('SELECT * FROM sona_cloud WHERE uid=?',uid).first();
  const links=(await q("SELECT id,local,json_extract(body,'$.name') name FROM sona_links WHERE uid=?",uid).all()).results;
  return json({uid,links,rev:row?.rev||0,data:row?JSON.parse(row.body):null})
 }
 if(req.method!=='POST'||!sameOrigin(req))fail('Invalid request.',403);
 const raw=await req.text();if(raw.length>400000)fail('Library too large.');
 const b=JSON.parse(raw);
 if(b.action==='private'||b.action==='share'){
  if(!uuid.test(b.local))fail('Duplicate this playlist first.');
  if(b.action==='private'){
   await q('DELETE FROM sona_links WHERE uid=? AND local=?',uid,b.local).run();return json({ok:true})
  }
  const live=new Set((await q(librarySQL+' AND '+liveSQL).all()).results.map(t=>t.id));
  const ids=b.ids.filter(x=>live.has(x));
  if(!ids.length||ids.length!==b.ids.length)fail('Share only published Sona tracks.');
  const key=crypto.randomUUID();
  await q('INSERT INTO sona_links VALUES(?,?,?,?) ON CONFLICT(uid,local) DO UPDATE SET body=excluded.body',key,uid,b.local,JSON.stringify({name:String(b.name).slice(0,100),ids})).run();
  return json(await q('SELECT id FROM sona_links WHERE uid=? AND local=?',uid,b.local).first())
 }
 if(b.action!=='sync'||b.uid!==uid)fail('Account changed. Reconnect.',403);
 const d=b.data;
 const ids=a=>Array.isArray(a)&&a.every(x=>typeof x==='string'&&uuid.test(x));
 if(!ids(d.fav)||!ids(d.history)||!Array.isArray(d.followed)||!d.followed.every(x=>typeof x==='string'&&x.length<300)||!Array.isArray(d.lists)||!d.lists.every(l=>uuid.test(l.id)&&typeof l.name==='string'&&ids(l.ids)))fail('Invalid library.');
 const data=JSON.stringify({name:typeof d.name==='string'?d.name.trim().slice(0,55):'',fav:d.fav,history:d.history,followed:d.followed,lists:d.lists.map(({name,id,ids})=>({name,id,ids})),resume:uuid.test(d.resume)?d.resume:'',at:Number(d.at)||0});
 const rev=number(b.rev,0,100000000);
 const result=rev?await q('UPDATE sona_cloud SET body=?,rev=rev+1 WHERE uid=? AND rev=?',data,uid,rev).run():await q('INSERT OR IGNORE INTO sona_cloud VALUES(?,1,?)',uid,data).run();
 if(!result.meta.changes)fail('Library changed on another device. Reconnect to review.',409);
 return json({rev:rev+1})
}
const deviceToken=req=>req.headers.get('cookie')?.match(/(?:^|; *)__Host-sona_device=([a-f0-9]{64})(?:;|$)/)?.[1];
const deviceHash=token=>audioDigest(new TextEncoder().encode(token));
const deviceRandom=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const mayLink=visitor=>!!(visitor.mine&&(visitor.google||visitor.platformIdentity)&&!visitor.linked);
function linkPage(visitor,returned){
 const allowed=mayLink(visitor);
 const signIn='/signin-with-chatgpt?return_to='+encodeURIComponent('/link-app?returned=1');
 const body=allowed?
  '<p>Your Sona account is verified. Generate a one-time code, then paste it into Settings of your installed Android app.</p><button id="generate" type="button">Generate one-time code</button><div id="result" hidden><label for="code">One-time code</label><input id="code" readonly autocomplete="off"><button id="copy" type="button">Copy code</button></div><p id="status" role="status" aria-live="polite"></p>':
  '<p>'+ (visitor.linked?'This browser is a linked device. Open Sona in your original signed-in browser to generate another code.':returned?'ChatGPT sign-in returned, but Sona could not verify your browser session. Sign in again in this Chrome tab. No code can be generated until your account is verified.':'Sign in to your Sona account in this browser before generating an Android link code.')+'</p><a class="primary" href="'+signIn+'" target="_top">Sign in with ChatGPT</a>'+ (returned?'<a class="secondary" href="/link-app?returned=1">Check session again</a>':'');
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>Link Android app · Sona</title><link rel="icon" href="/art/sona-favicon.png?v=54" type="image/png"><link rel="stylesheet" href="/link-app.css?v=52"><script defer src="/link-app.js?v=52"></script></head><body><main><a class="back" href="/"><img src="/art/sona-mark.png?v=54" width="22" height="22" alt="" style="vertical-align:middle"> Sona · Back to music</a><h1>Link Android app</h1><span class="state">'+(allowed?'Account verified':'Sign-in required')+'</span>'+body+'<p class="note">Use only a code you generated yourself. It expires in 3 minutes and grants access to your Sona account for 7 days. Never share it.</p></main></body></html>';
 return new Response(html,{headers:{...authHeaders,'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'}});
}
async function device(req,env){
 if(req.method==='GET'){
  const v=await describe(req,env);
  return json({signedIn:!!v.mine,linked:!!v.linked,google:!!v.google,googleAvailable:googleConfigured(env),canIssue:mayLink(v)});
 }
 if(req.method!=='POST'||!sameOrigin(req))fail('Invalid request.',403);
 const {action,code}=await req.json();
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args);
 const cookie=(v,ttl)=>'__Host-sona_device='+v+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+ttl;
 const token=deviceToken(req);
 if(action==='logout'){
  if(token)await q('DELETE FROM sona_devices WHERE digest=?',await deviceHash(token)).run();
  return Response.json({ok:true},{headers:{...headers,'Set-Cookie':cookie('',0)}})
 }
 const visitor=await describe(req,env);
 if(action==='redeem'){
  if(visitor.mine)fail('Already signed in. Reload Sona.',409);
  const key=String(code).replace(/[\s-]/g,'').toLowerCase();
  if(!/^[a-f0-9]{24}$/.test(key))fail('Enter all 24 characters.');
  const value=deviceRandom(),ttl=604800;
  const res=await q('UPDATE sona_devices SET digest=?,pending=0,expires=unixepoch()+? WHERE digest=? AND pending=1 AND expires>unixepoch()',await deviceHash(value),ttl,await deviceHash(key)).run();
  if(!res.meta.changes)fail('Invalid, expired or already used code. Generate another in Chrome.',403);
  return Response.json({ok:true},{headers:{...headers,'Set-Cookie':cookie(value,ttl)}})
 }
 if(!mayLink(visitor))fail('Sign in to Sona in your system browser.',401);
 if(action==='revoke'){
  await q("DELETE FROM sona_devices WHERE uid=? AND kind='linked'",visitor.mine).run();return json({ok:true})
 }
 if(action!=='issue')fail('Unknown action.');
 await q('DELETE FROM sona_devices WHERE expires<=unixepoch() OR (uid=? AND pending=1)',visitor.mine).run();
 const key=deviceRandom().slice(0,24);
 await q('INSERT INTO sona_devices(digest,uid,owner,pending,expires) VALUES(?,?,?,1,unixepoch()+180)',await deviceHash(key),visitor.mine,Number(visitor.platformOwner)).run();
 return json({code:key})
}

