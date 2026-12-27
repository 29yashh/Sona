'use strict';
const $=s=>document.querySelector(s),form=$('form'),msg=m=>$('#msg').textContent=m;
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let all=[],kind='song',editing=null,busy=false;
const find=id=>all.find(x=>x.id===id);
const title=k=>({song:'Songs',artist:'Artists',album:'Albums'})[k];
const describe=t=>[find(t.parent)?.name,find(find(t.parent)?.parent)?.name,t.genre,t.released,t.featured?'Featured':''].filter(Boolean).join(' · ');
async function api(body){
 const r=await fetch('/api/music/manage',body?{method:'POST',headers:{'x-sona-edit':'1'},body}:{cache:'no-store'});
 const data=await r.json();
 if(!r.ok)throw Error(data.error||'Please try again.');
 return data
}
function albumTools(album){
 const tracks=all.filter(x=>x.kind==='song'&&x.parent===album.id).sort((a,b)=>(a.trackNo||Infinity)-(b.trackNo||Infinity));
 const choices=all.filter(x=>x.kind==='song'&&x.parent!==album.id&&(x.parent===album.parent||find(x.parent)?.parent===album.parent));
 const live=tracks.filter(x=>x.published).length;
 return `<details><summary>Add songs · ${tracks.length} tracks · ${live} published</summary>
 ${tracks.map(x=>`<p>${x.trackNo?x.trackNo+'. ':''}${esc(x.name)} · ${x.published?'Published':'Draft'} <button data-act="openTrack" data-track="${x.id}">Manage</button></p>`).join('')}
 ${!live?'<p>Publish at least one song to show this album in the player.</p>':''}
 <button class="primary" data-act="batchAlbum">Bulk upload to this album</button> <button data-act="uploadTrack">Upload new song</button>
 ${choices.length?`<label>Existing songs by ${esc(find(album.parent)?.name)}</label>
 ${choices.map(x=>`<label><input type="checkbox" value="${x.id}"> ${esc(x.name)} · ${x.parent===album.parent?'Single':esc(find(x.parent)?.name)} · ${x.published?'Published':'Draft'}</label>`).join('')}
 <small>Each song belongs to one album. Moving it keeps its publication status.</small>
 <button data-act="moveTracks">Move selected songs here</button>`:'<small>No other songs by this artist in the admin library.</small>'}
 </details>`
}
function showAlbum(id){
 const box=document.querySelector('article[data-id="'+id+'"] details');
 if(box){box.open=true;box.scrollIntoView({block:'center'})}
}
function draw(){
 if(studio.directory())return;
 let list=all.filter(t=>studio.filter(t)&&t.kind===kind&&(t.name+' '+describe(t)).toLowerCase().includes($('#filter').value.toLowerCase()));
 studio.sort(list);
 $('#heading').textContent=title(kind)+' · '+list.length;
 list=layout.paginate(list);
 $('#items').innerHTML=list.map(t=>`<article data-id="${t.id}"><div class="line"><b>${esc(t.name)}</b>${kind==='song'?t.published?'<em>Published</em>':'Draft':''}</div><small>${esc(describe(t))}</small>
 ${kind==='album'?albumTools(t):''}
 ${kind==='song'?'<audio controls preload="none" src="/api/music/audio/'+t.id+'"></audio>':''}
 ${kind==='song'?`<details><summary>Music video · ${t.video?'Attached':'Add video'}</summary>
 ${t.video?'<video controls playsinline preload="metadata" src="/api/music/video/'+t.id+'?v='+t.video+'"></video>':''}
 <label>MP4 or WebM · up to 90 MB<input type="file" accept="video/mp4,video/webm,.mp4,.webm"></label>
 <button data-act="uploadVideo">${t.video?'Replace':'Upload'} video</button> ${t.video?'<button class="danger" data-act="removeVideo">Remove video</button>':''}</details>`:''}
 <div class="actions">${kind==='song'?'<button data-act="editLyrics">Lyrics</button><button class="primary" data-act="'+(t.published?'hide':'publish')+'">'+(t.published?'Unpublish':'Publish')+'</button>':''}<button data-act="edit">Edit</button><button class="danger" data-act="delete">Delete</button></div></article>`).join('')||'<p>No matching '+title(kind).toLowerCase()+'.</p>'
 studio.decorate()
}
function render(t={}){
 editing=t.id?t:null;form.classList.toggle('expanded',!!(t.id||t.parent));
 $('nav[aria-label]').innerHTML=['song','album','artist'].map(k=>'<button data-tab="'+k+'" aria-pressed="'+(k===kind)+'">'+title(k)+'</button>').join('');
 const options=all.filter(x=>x.kind==='artist'||kind==='song'&&x.kind==='album');
 const song=kind==='song';
 form.innerHTML=`<h2>${editing?'Edit':song?'Upload':'New'} ${kind}</h2>
 ${kind!=='artist'&&!options.length?'<p>Create an artist first, then add an album or upload a single.</p><button type="button" data-tab="artist">Create artist</button>':''}
 ${song&&!editing?'<label>Audio file<input type="file" name="audio" accept=".mp3,.m4a,.flac,.wav" required></label><small>MP3, M4A, FLAC or WAV · up to 32 MB</small><label><input type="checkbox" name="autoLookup"> Look up and share lyrics after upload</label>':''}
 <label>${song?'Song title':'Name'}<input name="name" required maxlength="140" value="${esc(t.name)}"></label>
 ${kind==='artist'?`<label>Profile picture<input name="cover" type="file" accept="image/jpeg,image/png,image/webp"></label>
 <small>${t.cover?'Photo saved. ':''}Use a square photo for the circular crop.</small>
 <label>Profile banner<input name="banner" type="file" accept="image/jpeg,image/png,image/webp"></label>
 <small>${t.banner?'Banner saved. ':''}Choose a wide landscape image. Leave files blank to keep existing images.</small>
 <label>Biography<textarea style="display:block;width:100%;font:inherit;padding:10px;border-radius:10px" rows="5" name="bio" maxlength="1500">${esc(t.bio)}</textarea></label>
 <small>Profiles appear when at least one song is published.</small>`:''}
 ${kind!=='artist'?`<label>${song?'Album or artist for a single':'Artist'}<select name="parent" required><option value="">Choose…</option>${options.map(x=>'<option value="'+x.id+'" '+(x.id===t.parent?'selected':'')+'>'+(x.kind==='album'?'Album · '+esc(x.name)+' / '+esc(find(x.parent)?.name):'Artist · '+esc(x.name))+'</option>').join('')}</select></label>
 <label>Cover image (optional)<input type="file" name="cover" accept="image/jpeg,image/webp,image/png"></label>
 ${song?'<label>Track number<input name="trackNo" min="1" max="9999" type="number" value="'+(t.trackNo||'')+'"></label><label>Genre<input name="genre" maxlength="60" value="'+esc(t.genre)+'"></label>':'<label>Release date<input name="released" type="date" value="'+esc(t.released)+'"></label>'}
 <label><input type="checkbox" name="featured" value="yes" ${t.featured?'checked':''}> Feature on Home</label>`:''}
 <div class="actions"><button type="submit" class="primary">${editing?'Save changes':song?'Save draft':'Create '+kind}</button>${editing?'<button type="button" data-tab="'+kind+'">Cancel</button>':''}</div>
 ${song?'<small>Only published songs are available to listeners. Album artwork is used when a song has no cover.</small>':''}`;
 if(!editing)form.insertAdjacentHTML('beforeend','<button type="button" id="closeNew">Cancel</button>');
 if($('#closeNew'))$('#closeNew').onclick=()=>form.classList.remove('expanded');
 draw()
}
async function refresh(keepForm=false){
 const data=await api();all=data.items;
 $('#stats').textContent=all.filter(x=>x.published).length+' published · '+all.filter(x=>x.kind==='song'&&!x.published).length+' drafts · '+(all.reduce((a,x)=>a+x.bytes+x.artworkBytes+x.bannerBytes+x.videoBytes,0)/1048576).toFixed(1)+' MB stored';
 $('main').hidden=false;$('main').style.display='';if(keepForm)draw();else render();syncBatch();studio.overview(data)
}
async function run(fn){
 if(busy)return;busy=true;
 document.querySelectorAll('button').forEach(b=>b.disabled=true);
 try{await fn()}catch(e){msg(e.message||'Please retry.')}finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false)}
}
function fields(t,action){
 const f=new FormData();
 if(t){f.set('id',t.id);f.set('revision',t.revision)}
 f.set('action',action);return f
}
document.onclick=e=>{
 const b=e.target.closest('button');if(!b||busy)return;
 if(b.dataset.tab){studio.reset();$('#missing').value='';kind=b.dataset.tab;$('#filter').value='';msg('');render();return}
 if(!b.dataset.act)return;
 const t=find(b.closest('article').dataset.id),a=b.dataset.act;
 if(a==='batchAlbum'){
  if(pending.some(r=>!r.saved)&&!confirm('Assign all pending songs to '+t.name+'?'))return;
  setAlbumPanel(false);
  artist.value=t.parent;chooseRelease(release,t.parent,t.id);applyDestination(true);
  studio.page('batch');$('#batch').open=true;$('#batch').scrollIntoView({block:'start'});
  return
 }
 if(a==='uploadTrack'||a==='openTrack'){
  studio.reset();kind='song';$('#filter').value='';render(a==='openTrack'?find(b.dataset.track):{parent:t.id});
  form.scrollIntoView({block:'center'});
  return
 }
 if(a==='moveTracks'){
  const chosen=[...b.closest('details').querySelectorAll('input:checked')].map(x=>find(x.value));
  if(!chosen.length)return msg('Select at least one song.');
  if(!confirm('Move '+chosen.length+' song(s) to “'+t.name+'”? They will leave their previous album or Singles.'))return;
  return run(async()=>{
   let n=0;
   try{
    for(const song of chosen){
     const f=fields(song,'moveTrack');f.set('parent',t.id);f.set('albumRevision',t.revision);
     await api(f);n++;
    }
   }catch(err){await refresh();showAlbum(t.id);throw Error(n+' moved. '+err.message)}
   await refresh();showAlbum(t.id);msg(n+' moved to '+t.name+'. Publish drafts to make them visible.')
  })
 }
 if(a==='editLyrics'){
  let copy='';
  try{copy=JSON.parse(localStorage.getItem('sona-v1')||'{}').lyrics?.[t.id]||''}catch{}
  return window.sharedLyrics.editor(t,copy,()=>msg(t.published?'Lyrics updated for everyone.':'Lyrics saved with draft.'))
 }
 if(a==='uploadVideo'||a==='removeVideo')return run(async()=>{
  const upload=a==='uploadVideo',file=b.closest('details').querySelector('input').files[0];
  if(upload&&(!file||!/[.](mp4|webm)$/i.test(file.name)||file.size>90*1024*1024))throw Error('Choose an MP4 or WebM up to 90 MB.');
  if(!confirm(upload?'Confirm you can distribute this video. '+(t.video?'It replaces the current video. ':'')+(t.published?'It will be public immediately.':'It stays private until you publish the song.'):'Remove the video and keep the audio?'))return;
  const headers={'x-sona-edit':'1','x-revision':t.revision};
  if(upload){
   msg('Checking video…');
   const el=document.createElement('video'),url=URL.createObjectURL(file);let timer;
   try{await new Promise((ok,bad)=>{timer=setTimeout(()=>bad(Error('Video metadata timed out.')),20000);el.onloadedmetadata=()=>el.videoWidth?ok():bad(Error('No video track found.'));el.onerror=()=>bad(Error('Try an H.264 MP4 file.'));el.src=url})}finally{clearTimeout(timer);URL.revokeObjectURL(url)}
   headers['Content-Type']=/webm$/i.test(file.name)?'video/webm':'video/mp4';headers['x-rights']='yes'
  }
  msg(upload?'Uploading video…':'Removing video…');
  const r=await fetch('/api/music/video/'+t.id,{method:upload?'PUT':'DELETE',headers,body:upload?file:undefined});
  if(!r.ok)throw Error((await r.json().catch(()=>null))?.error||'Video update failed. Try a smaller file.');
  await refresh();msg(upload?'Video saved for '+t.name+'.':'Video removed.')
 });
 if(a==='edit'){render(t);form.scrollIntoView({block:'center'});return}
 if(a==='delete'&&!confirm('Recycle “'+t.name+'” from Sona?'))return;
 const f=fields(t,a);
 if(a==='publish'){
  if(!confirm('Publish “'+t.name+'” to everyone on Sona? Confirm you have permission to distribute this music and artwork.'))return;
  f.set('rights','yes')
 }
 run(async()=>{msg('Updating…');await api(f);await refresh();msg({delete:'Moved to recycle bin.',publish:'Published for everyone.',hide:'Unpublished.'}[a])})
};
$('#filter').oninput=draw;
form.onchange=e=>{if(e.target.name==='audio'&&!form.elements.namedItem('name').value)form.elements.namedItem('name').value=e.target.files[0]?.name.replace(/\.[^.]+$/,'')||''};
async function duration(file){
 const audio=new Audio(),url=URL.createObjectURL(file);let timer;
 try{return await new Promise((ok,bad)=>{timer=setTimeout(()=>bad(Error('Audio metadata timed out.')),20000);
 audio.onloadedmetadata=()=>Number.isFinite(audio.duration)&&audio.duration>0?ok(audio.duration):bad(Error('Invalid duration.'));audio.onerror=()=>bad(Error('Cannot read this audio file. Try an MP3.'));audio.preload='metadata';audio.src=url})}finally{clearTimeout(timer);URL.revokeObjectURL(url)}
}
async function compressArt(f){
  for(const key of ['cover','banner'])if(f.has(key)){
   const img=await createImageBitmap(f.get(key)),canvas=document.createElement('canvas'),scale=Math.min(1,1100/Math.max(img.width,img.height));
   canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
   f.set(key,await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',.88)),'cover.jpg')
  }
}
form.onsubmit=e=>{
 e.preventDefault();run(async()=>{
  const f=fields(editing,'save');f.set('kind',kind);
  for(const [k,v] of new FormData(form))if(typeof v==='string'||v.size)f.set(k,v);
  msg('Preparing upload…');
  if(f.has('audio')){
   if(f.get('audio').size>32*1024*1024)throw Error('Choose audio up to 32 MB.');
   f.set('duration',await duration(f.get('audio')))
  }
  await compressArt(f);
  msg('Saving…');const result=await api(f);$('#filter').value='';const draft=kind==='song'&&!editing;
  const dest=find(f.get('parent'));
  const note=draft&&f.has('autoLookup')?await lookupNew(result.id,{name:f.get('name'),artist:dest?.parent||dest?.id,album:dest?.kind==='album'?dest.id:''},f):'';
  await refresh();
  if(kind==='album')showAlbum(result.id);
  if(draft)document.querySelector('article[data-id="'+result.id+'"]')?.scrollIntoView({block:'center'});
  msg(draft?'Draft saved. Choose Publish on the song to show it to listeners.'+note:'Saved.')
 })
};
// Keep file handles in memory across library tab changes.
let pending=[],stopRequested=false,uploading=false;
const artist=$('#artist'),release=$('#release'),rows=$('#rows'),statusText=$('#batchStatus');
const artists=()=>all.filter(x=>x.kind==='artist');
const albums=id=>all.filter(x=>x.kind==='album'&&x.parent===id);
function options(select,list,placeholder,value){
 select.replaceChildren(new Option(placeholder,''),...list.map(x=>new Option(x.name,x.id)));
 select.value=list.some(x=>x.id===value)?value:''
}
function chooseRelease(select,id,value=''){
 options(select,albums(id),'Single',value);
 select.disabled=!id
}
function syncBatch(){
 options(artist,artists(),'Choose artist',artist.value);
 chooseRelease(release,artist.value,release.value);showDestination();
 for(const r of pending)if(!r.saved){
  if(r.artist&&(!artists().some(a=>a.id===r.artist)||r.album&&!albums(r.artist).some(a=>a.id===r.album))){
   r.artist=r.album='';r.error='Release changed. Choose the artist again.'
  }
 }
 drawBatch()
}
function drawBatch(){
 rows.replaceChildren();
 for(const r of pending){
  const el=document.createElement('article');
  el.innerHTML='<div class="line"><small></small><button type="button">Remove</button></div><div class="group"><label>Title<input maxlength="140"></label><label>Artist<select></select></label><label>Release<select></select></label></div><small class="state"></small>';
  el.querySelector('small').textContent=r.filename;
  const name=el.querySelector('input'),[a,b]=el.querySelectorAll('select');
  name.value=r.name;
  if(r.trackNo||r.artwork)el.querySelector('small').textContent+=[r.trackNo?' · #'+r.trackNo:'',r.artwork?' · Cover attached':''].join('');
  options(a,artists(),'Choose artist',r.artist);
  chooseRelease(b,r.artist,r.album);
  name.oninput=()=>r.name=name.value;
  a.onchange=()=>{r.custom=true;r.artist=a.value;if(a.value){r.error='';r.state.textContent='Ready for review';r.state.className=''}r.album='';chooseRelease(b,r.artist)};
  b.onchange=()=>{r.custom=true;r.album=b.value};
  el.querySelector('button').onclick=()=>{pending=pending.filter(x=>x!==r);drawBatch()};
  if(r.saved){
   el.querySelector('.group').remove();
   el.querySelector('small').textContent=[r.name,find(r.artist)?.name,find(r.album)?.name||'Single'].join(' · ')
  }
  r.state=el.querySelector('.state');
  r.state.textContent=r.saved||r.error||'Ready for review';
  r.state.className=r.saved?'done':r.error?'bad':'';
  rows.append(el)
 }
}
function applyDestination(force=false){
 for(const r of pending)if(!r.saved&&(force||!r.custom))
  Object.assign(r,{artist:artist.value,album:release.value,error:'',custom:false,reviewRelease:false});
 showDestination();drawBatch()
}
function showDestination(){
 const a=find(artist.value),album=find(release.value);
 $('#destination').textContent=!a?'Select an artist to see their albums.':album?
 'Album · '+album.name+' — '+a.name:'Single · '+a.name+(albums(a.id).length?'':' · No albums yet. Create one above.')
}
function setAlbumPanel(open){
 $('#albumFields').hidden=!open;
 $('#newAlbum').setAttribute('aria-expanded',String(open));
 $('#newAlbum').textContent=open?'Cancel new album':'+ Create album'
}
artist.onchange=()=>{chooseRelease(release,artist.value);applyDestination()};
release.onchange=()=>{setAlbumPanel(false);applyDestination()};
$('#apply').onclick=()=>{
 if(!artist.value){artist.focus();return}
 applyDestination(true)
};
$('#newAlbum').onclick=()=>{
 setAlbumPanel($('#albumFields').hidden);
 if(!$('#albumFields').hidden)(artist.value?$('#albumName'):artist).focus()
};
$('#createAlbum').onclick=()=>run(async()=>{
 const parent=artist.value,name=$('#albumName').value.trim();
 if(!parent){artist.focus();return msg('Select the album artist first.')}
 if(!name){$('#albumName').focus();return msg('Enter the album title.')}
 const existing=albums(parent).find(a=>a.name.trim().toLowerCase()===name.toLowerCase());
 if(existing&&!confirm('This album already exists. Use it without changing its artwork or date?'))return;
 $('#queueFields').disabled=true;
 try{
  let id=existing?.id;
  if(!id){
   const f=fields(null,'save');
   f.set('kind','album');f.set('parent',parent);f.set('name',name);f.set('released',$('#albumDate').value);
   const image=$('#albumCover').files[0];
   if(image){f.set('cover',image);await compressArt(f)}
   id=(await api(f)).id;
   await refresh()
  }
  artist.value=parent;chooseRelease(release,parent,id);
  if(release.value!==id)throw Error('Reload the library and select the album.');
  applyDestination();setAlbumPanel(false);
  for(const key of ['albumName','albumDate','albumCover'])$('#'+key).value='';
  msg('Album selected. Add songs and publish to show it to listeners.')
 }finally{$('#queueFields').disabled=false}
});
$('#tracks').onchange=$('#folder').onchange=e=>{
 for(const file of e.target.files){if(!/[.](mp3|wav|flac|m4a)$/i.test(file.name))continue;

  pending.push({file,filename:file.name,size:file.size,modified:file.lastModified,name:file.name.replace(/\.[^.]+$/,'').slice(0,140),artist:artist.value,album:release.value})
 }
 e.target.value='';drawBatch();
 statusText.textContent=pending.filter(x=>!x.saved).length+' pending · Exact duplicates are checked during upload.';
 if($('#autoReleases').checked)$('#detectReleases').click()
};
$('#clearBatch').onclick=()=>{
 if(pending.some(r=>!r.saved)&&!confirm('Remove pending files from the upload list?'))return;
 pending=[];drawBatch();statusText.textContent='';$('#progress').hidden=true
};
$('#stopBatch').onclick=()=>{stopRequested=true;statusText.textContent='Stopping after this file…'};
window.addEventListener('beforeunload',e=>{if(uploading){e.preventDefault();e.returnValue=true}});
function uploadProgress(f,r){
 return new Promise((resolve,reject)=>{
  const x=new XMLHttpRequest();x.open('POST','/api/music/manage');x.setRequestHeader('x-sona-edit','1');x.responseType='json';x.timeout=300000;
  x.upload.onprogress=e=>{if(e.lengthComputable)r.state.textContent=Math.round(e.loaded/e.total*100)+'% uploaded'};
  x.onload=()=>x.status===200&&x.response?.id?resolve(x.response):reject(Error(x.response?.error||'Upload failed'));
  x.onerror=x.ontimeout=()=>reject(Error('Connection lost. Retry upload.'));x.send(f)
 })
}
async function lookupNew(id,r,f){
 try{
  const lyrics=await window.sonaLyrics.prepare({id,name:r.name,artist:find(r.artist)?.name,album:find(r.album)?.name||'Singles',duration:Number(f.get('duration'))},true);
  if(!lyrics)return ' · No lyrics match';
  await window.sharedLyrics.saveMissing(id,lyrics);return ' · Lyrics saved'
 }catch{return ' · Lyrics unavailable'}
}
async function uploadBatch(publish,only=null){
 if($('#albumFields').hidden===false){msg('Create the album or cancel the new album first.');return}
 const queue=pending.filter(r=>!r.saved&&(!only||only.has(r)));
 const known=new Map(all.filter(t=>t.audioDigest).map(t=>[t.audioDigest,t.name]));
 if(!queue.length){statusText.textContent='Choose audio files first.';return}
 if(publish&&!confirm('Publish these '+queue.length+' pending songs to everyone? Confirm that you have distribution rights for all of them.'))return;
 const progress=$('#progress'),stop=$('#stopBatch');
 stopRequested=false;uploading=true;
 $('#queueFields').disabled=true;stop.hidden=false;stop.disabled=false;
 progress.hidden=false;progress.max=queue.length;progress.value=0;
 let saved=0,failed=0,duplicates=0;
 try{
  for(const r of queue){
   if(stopRequested)break;
   statusText.textContent='Uploading '+(saved+failed+duplicates+1)+' of '+queue.length+' · '+r.filename;
   r.state.textContent='Uploading…';
   try{
    if(r.reviewRelease&&!r.custom)throw Error('Approve the release suggestion first or select a release manually.');
    if(!r.name.trim())throw Error('Enter a title.');
    if(!artists().some(a=>a.id===r.artist))throw Error('Artist missing. Use Find missing artists online or select an artist.');
    if(r.album&&!albums(r.artist).some(a=>a.id===r.album))throw Error('Check the album.');
    if(!r.size||r.size>32*1024*1024||!/[.](mp3|m4a|wav|flac)$/i.test(r.filename))throw Error('Use a supported audio file up to 32 MB.');
    let hash;
    if(window.crypto?.subtle){
     const bytes=await crypto.subtle.digest('SHA-256',await r.file.arrayBuffer());
     hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
     if(known.has(hash))throw Error('Duplicate audio already saved as “'+known.get(hash)+'”.')
    }
    const f=fields(null,'save');
    f.set('kind','song');f.set('name',r.name.trim());f.set('parent',r.album||r.artist);
    if(r.trackNo)f.set('trackNo',r.trackNo);
    if(r.artwork){f.set('cover',r.artwork,'cover.jpg');await compressArt(f)}
    f.set('audio',r.file);f.set('duration',await duration(r.file));
    if(publish){f.set('publishNow','yes');f.set('rights','yes')}
    if(r.genre)f.set('genre',r.genre);
    const result=window.XMLHttpRequest?await uploadProgress(f,r):await api(f);
    if(hash)known.set(hash,r.name);
    r.file=null;r.saved=publish?'Published':'Draft saved';saved++;if(result?.id&&$('#autoLyrics').checked)r.saved+=await lookupNew(result.id,r,f);
   }catch(e){
    if(e.message?.startsWith('Duplicate audio')){
     r.saved='Skipped · '+e.message;r.file=null;duplicates++
    }else{r.error=e.message||'Upload failed';failed++}
   }
   r.state.textContent=r.saved||r.error;progress.value=saved+failed+duplicates
  }
  statusText.textContent=saved+' saved · '+duplicates+' duplicates skipped · '+failed+' failed · '+(queue.length-saved-failed-duplicates)+' remaining. '+(failed?'Fix errors and retry pending songs.':'');
  if(saved)await refresh(true)
 }finally{
  uploading=false;stop.hidden=true;$('#queueFields').disabled=false;drawBatch()
 }
}
$('#drafts').onclick=()=>run(()=>uploadBatch(false));
$('#publishAll').onclick=()=>run(()=>uploadBatch(true));
window.addEventListener('DOMContentLoaded',()=>run(refresh))

let stopLyrics=false;
$('#cancelFetch').onclick=()=>{stopLyrics=true};
$('#fetchAll').onclick=()=>run(async()=>{
 const queue=all.filter(t=>t.kind==='song');
 if(!confirm('Search LRCLIB for '+queue.length+' songs and save matches for all listeners? Only song details are sent. Existing shared lyrics are skipped.'))return;
 const stop=$('#cancelFetch'),status=$('#lookupStatus'),results=$('#lookupResults');
 stopLyrics=false;stop.hidden=false;stop.disabled=false;results.replaceChildren();
 let saved=0,skipped=0,missed=0;
 try{
  for(const t of queue){
   if(stopLyrics)break;
   const parent=find(t.parent),album=parent?.kind==='album'?parent:null;
   const artist=album?find(album.parent):parent;
   const s={...t,artist:artist?.name||'',album:album?.name||'Singles'};
   const name=window.sonaLyrics.title(s);
   status.textContent=(1+saved+skipped+missed)+' / '+queue.length+' · '+name;
   try{
    const current=await window.sharedLyrics.read(t.id);
    if(current.version){skipped++;continue}
    const lyrics=await window.sonaLyrics.prepare(s,true);
    if(!lyrics)throw Error(window.sonaLyrics.error(s)||'No match');
    await window.sharedLyrics.saveMissing(t.id,lyrics);saved++;
   }catch(e){
    missed++;
    const line=document.createElement('small');line.textContent=name+' · '+e.message;results.append(line);
    if(/Too many requests|Offline/.test(e.message))break
   }
  }
 }finally{
  stop.hidden=true;
  status.textContent=saved+' saved · '+skipped+' already shared · '+missed+' unresolved · '+(queue.length-saved-skipped-missed)+' remaining'
 }
});
