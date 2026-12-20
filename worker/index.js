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
  bar:choose(t.bar,['classic','compact','floating']),image:t.image,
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
function describe(request,env){
 const id=request.headers.get('oai-authenticated-user-id');
 const email=request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
 return {mine:id&&email?'user:'+id:null,admin:!!(id&&email&&env.SONA_ADMIN_EMAIL&&email===env.SONA_ADMIN_EMAIL.trim().toLowerCase())}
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
 const {mine,admin}=describe(request,env);
 if(path==='/api/appearance'&&request.method==='GET'){
  const [site,personal]=await Promise.all([read(env.DB,'site'),read(env.DB,admin?mine:null)]);
  return json({signedIn:!!mine,admin,personal,site:admin?site:{...site,saved:[]}})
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
  if(!admin)fail('Only the site owner can change appearance.',403);
  const site=await read(env.DB,'site');
  return save(request,env,defaults?'site':mine,site,defaults?site:await read(env.DB,mine))
 }
 return json({error:'Unknown action.'},404)
}
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/api/spotify/callback' && request.method==='GET'){
   const query=new URL(request.url).searchParams;
   const out=new URLSearchParams();
   for(const key of ['state','code','error'])if(query.has(key))out.set(key,query.get(key));
   return new Response(null,{status:303,headers:{...headers,'Referrer-Policy':'no-referrer',Location:'/#spotify?'+out}});
  }
  if(path==='/admin'||path==='/admin/'){
   const {mine,admin}=describe(request,env);
   if(!mine)return new Response(null,{status:302,headers:{...headers,Location:'/signin-with-chatgpt?return_to=%2Fadmin'}});
   if(!admin)return new Response('Only the Sona owner can manage music.',{status:403,headers});
   return new Response(/* MANAGE */'',{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
  }
  if(path.startsWith('/api/music')){
   try{return await music(request,env,path)}catch(e){return json({error:e.status?e.message:'Music library unavailable. Please retry.'},e.status||500)}
  }
  if(path.startsWith('/api/')){
   try{return await api(request,env,path)}catch(e){return json({error:e.status?e.message:'Appearance could not be saved or loaded. Please retry.'},e.status||500)}
  }
  if(path==='/'||path==='/index.html')return new Response(SHELL,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
  return env.ASSETS?env.ASSETS.fetch(request):new Response('Not found',{status:404})
 }
};
const SHELL=/* HTML */'';

const librarySQL=`SELECT t.*, COALESCE(a.name,p.name) artist,
 CASE WHEN p.kind='album' THEN p.name ELSE 'Singles' END album,
 COALESCE(NULLIF(t.cover,''),p.cover) image,
 COALESCE(NULLIF(t.artworkBytes,0),p.artworkBytes) imageSize,
 p.featured albumFeatured,p.released albumDate
 FROM music t JOIN music p ON t.parent=p.id LEFT JOIN music a ON p.parent=a.id
 WHERE t.kind='song'`;
async function music(req,env,path){
 const {admin,mine}=describe(req,env);
 const query=(sql,...args)=>env.DB.prepare(sql).bind(...args);
 const get=id=>query('SELECT * FROM music WHERE id=?',id).first();
 if(path==='/api/music'&&req.method==='GET'){
  const {results}=await query(librarySQL+' AND t.published=? ORDER BY t.rowid DESC',1).all();
  return json({admin,songs:results.map(t=>({
   id:t.id,name:t.name,artist:t.artist,album:t.album,genre:t.genre,released:t.albumDate,
   featured:!!(t.featured||t.albumFeatured),duration:t.duration,shared:true,
   source:'/api/music/audio/'+t.id,art:t.image?'/api/music/cover/'+t.id+'?v='+t.image:''
  }))})
 }
 const media=path.match(/^\/api\/music\/(audio|cover)\/([a-f0-9-]+)$/);
 if(media&&['HEAD','GET'].includes(req.method)){
  const t=await query(librarySQL+' AND t.id=?',media[2]).first();
  if(!t||(!t.published&&!admin))fail('Unavailable.',404);
  const art=media[1]==='cover',key=art?t.image:t.audio,total=art?t.imageSize:t.bytes;
  if(!key)fail('Unavailable.',404);
  const h={...headers,'Accept-Ranges':'bytes','Content-Type':art?'image/jpeg':t.mime};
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
 if(path!=='/api/music/manage')fail('Not found.',404);
 if(req.method==='GET')return json({items:(await query('SELECT * FROM music WHERE kind!=? ORDER BY rowid DESC','').all()).results});
 if(req.method!=='POST'||req.headers.get('x-sona-edit')!=='1'||(req.headers.has('Origin')&&req.headers.get('Origin')!==new URL(req.url).origin))fail('Invalid request.',403);
 if(Number(req.headers.get('content-length'))>36*1024*1024)fail('Upload too large.',413);
 const f=await req.formData(),field=(k,max=140)=>String(f.get(k)||'').trim().slice(0,max);
 const id=field('id')||crypto.randomUUID(),old=await get(id);
 if(field('id')&&(!old||old.revision!==field('revision')))fail('Library changed. Reload to continue.',409);
 const rev=crypto.randomUUID(),action=field('action');
 const check=r=>{if(!r.meta.changes)fail('Library changed. Reload to continue.',409)};
 const remove=key=>key&&env.BUCKET.delete('music/'+key).catch(()=>{});
 if(action==='delete'&&old){
  if(await query('SELECT id FROM music WHERE parent=? LIMIT 1',id).first())fail('Move or remove the songs or albums inside first.');
  check(await query('DELETE FROM music WHERE id=? AND revision=?',id,old.revision).run());
  await remove(old.audio);await remove(old.cover);return json({ok:true})
 }
 if(['publish','hide'].includes(action)&&old?.kind==='song'){
  if(action==='publish'&&field('rights')!=='yes')fail('Confirm distribution rights.');
  check(await query('UPDATE music SET published=?,revision=? WHERE id=? AND revision=?',Number(action==='publish'),rev,id,old.revision).run());
  return json({ok:true})
 }
 if(action!=='save')fail('Unknown action.');
 const kind=old?.kind||choose(field('kind'),['song','album','artist']),name=field('name'),parent=kind==='artist'?null:field('parent');
 if(!name)fail('Enter a name.');
 if(kind!=='artist'){
  const p=await get(parent);
  if(!p||!(p.kind==='artist'||kind==='song'&&p.kind==='album'))fail('Choose an artist or album.');
 }
 const audio=f.get('audio'),cover=f.get('cover');
 let mime=old?.mime||'',duration=old?.duration||0;
 if(kind==='song'&&!old){
  if(!audio?.size||audio.size>32*1024*1024)fail('Choose an audio file up to 32 MB.');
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
 const audioKey=old?.audio||(mime?crypto.randomUUID():''),image=cover?.size?crypto.randomUUID():old?.cover||'';
 try{
  if(!old&&audioKey)await env.BUCKET.put('music/'+audioKey,await audio.arrayBuffer());
  if(cover?.size)await env.BUCKET.put('music/'+image,await cover.arrayBuffer());
  const fields=[name,parent,field('genre',60),field('released',10),image,cover?.size||old?.artworkBytes||0,Number(field('featured')==='yes'),rev];
  if(old)check(await query('UPDATE music SET name=?,parent=?,genre=?,released=?,cover=?,artworkBytes=?,featured=?,revision=? WHERE id=? AND revision=?',...fields,id,old.revision).run());
  else await query('INSERT INTO music (name,parent,genre,released,cover,artworkBytes,featured,revision,id,kind,audio,mime,bytes,duration,published) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)',...fields,id,kind,audioKey,mime,mime?audio.size:0,duration).run();
 }catch(e){
  if(!old)await remove(audioKey);if(cover?.size)await remove(image);throw e
 }
 if(cover?.size)await remove(old?.cover);
 return json({ok:true,id})
}
