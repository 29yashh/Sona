'use strict';
const layout=(()=>{
 let offset=0,key='',current,filtered=[];
 const limit=10;
 const art=t=>t.cover||find(t.parent)?.cover?'<img loading="lazy" alt="" src="/api/music/cover/'+t.id+'">':'<i class="fallback">♫</i>';
 const status=t=>'<span class="badge '+(t.published?'live':'')+'">'+(t.scheduled>Date.now()/1000?'Scheduled':t.published?'Published':'Draft')+'</span>';
 const wrap=(name,sub)=>'<span class="trackname"><b>'+esc(name)+'</b><small>'+esc(sub)+'</small></span>';
 function home(tracks,filters,role,userArtist,username){
  const owner=role==='owner',read=role==='analyst',name=username||(owner?'Yash Raj':'Studio');
  const hour=new Date().getHours();
  $('#hello').textContent='Good '+(hour<12?'morning':hour<18?'afternoon':'evening')+', '+name.split(' ')[0];
  $('#account i').textContent=$('#mobileUser').textContent=name.split(' ').map(s=>s[0]).join('').slice(0,2).toUpperCase();
  $('#account span').innerHTML=esc(name)+'<small>'+esc(role)+'</small>';
  $('#latest .line button').hidden=read;
  $('#health').innerHTML=[['art','missing covers','▧'],['lyrics','missing lyrics','☷'],['artist','unknown artists','♙']].map(([k,label,symbol])=>{
   const n=tracks.filter(filters[k]).length;
   return n?'<div><i>'+symbol+'</i><b>'+n+' '+label+'</b><button data-health="'+k+'">Review</button></div>':''
  }).join('')||'<p>All caught up. No missing covers, lyrics or artists.</p>';
  $('#recent').innerHTML=tracks.slice(0,4).map(t=>'<div class="newRow">'+art(t)+wrap(t.name,userArtist(t)?.name)+status(t)+(read?'':'<button data-jump="'+t.id+'" aria-label="Edit '+esc(t.name)+'">•••</button>')+'</div>').join('')||'<p>Upload your first song to see it here.</p>'
 }
 function controls(){
  $('#columns').hidden=$('#artistFilter').hidden=kind!=='song';
  $('#catalogue').dataset.type=kind;
  $('#pager').replaceChildren();
  $('#newItem').textContent=kind==='song'?'Advanced upload':'+ New '+kind;
  $('#filter').placeholder='Search '+title(kind).toLowerCase()
 }
 $('#newItem').onclick=()=>{render();form.classList.add('expanded');form.scrollIntoView({block:'start'});form.elements.namedItem('name').focus({preventScroll:true})};
 function paginate(list){
  if(kind!=='song')return list;
  filtered=list;
  const next=list.map(t=>t.id).join('|');
  if(next!==key){offset=0;key=next}
  const end=Math.min(offset+limit,list.length);
  $('#pager').innerHTML=list.length?'<span>'+(offset+1)+'–'+end+' of '+list.length+'</span><div>'+(offset?'<button aria-label="Previous page">‹</button>':'')+(end<list.length?'<button aria-label="Next page">›</button>':'')+'</div>':'';
  $('#pager').querySelectorAll('button').forEach(b=>b.onclick=()=>{offset+=b.textContent==='‹'?-limit:limit;draw();$('#heading').scrollIntoView({block:'start'})});
  return list.slice(offset,end)
 }
 function table(){
  if(kind!=='song')return;
  for(const row of $('#items').querySelectorAll('article[data-id]')){
   const t=find(row.dataset.id),parent=find(t.parent),album=parent?.kind==='album'?parent:null,artist=album?find(parent.parent):parent;
   const bar=document.createElement('div'),tools=document.createElement('div'),audio=row.querySelector('audio');
   bar.className='songLine';tools.className='songTools';tools.hidden=true;
   bar.innerHTML='<button class="record" aria-label="Preview '+esc(t.name)+'">'+art(t)+'<span>▶</span></button>'+wrap(t.name,artist?.name)+'<span class="credit">'+esc(artist?.name)+'</span><span class="release">'+esc(album?.name||'Single')+'</span>'+status(t)+'<button class="dots" aria-label="Actions for '+esc(t.name)+'" aria-expanded="false">•••</button>';
   bar.prepend(row.querySelector('[data-select]'));
   row.querySelector('.line').remove();
   tools.append(...Array.from(row.children));row.replaceChildren(bar,tools);
   const more=bar.querySelector('.dots'),play=bar.querySelector('.record');
   more.onclick=()=>{tools.hidden=!tools.hidden;more.setAttribute('aria-expanded',String(!tools.hidden))};
   play.onclick=()=>{if(!audio.paused)return audio.pause();current?.pause();current=audio;audio.play().catch(()=>msg('Audio preview unavailable.'))};
   audio.onplay=()=>{play.classList.add('playing');play.lastElementChild.textContent='Ⅱ'};
   audio.onpause=()=>{play.classList.remove('playing');play.lastElementChild.textContent='▶'}
  }
 }
 document.addEventListener('play',e=>{if(current!==e.target)current?.pause();current=e.target},true);
 return {home,controls,paginate,table,filtered:()=>filtered}
})();

(()=>{
 const panel=$('#guide');
 panel.innerHTML=`<ol id="steps">${['Choose files','Details','Review','Publish'].map((s,i)=>'<li><b>'+(i+1)+'</b>'+s+'</li>').join('')}</ol>
 <section id="chooseOne"><h2>Choose an audio file</h2><p>MP3, M4A, FLAC or WAV · Up to 32 MB</p><input id="oneFile" type="file" aria-label="Choose audio" accept=".mp3,.m4a,.flac,.wav"><p>Adding a folder or multiple songs? <button data-view="batch">Bulk upload</button></p></section>
 <section id="previewFile"><button id="playFile" aria-label="Play preview">▶</button><span id="fileText"></span><canvas width="600" height="76" id="peaks" aria-hidden="true"></canvas><span class="ready">✓ Ready</span><audio id="listenFile"></audio></section>
 <section id="oneDetails"><h2>Track details</h2><div class="detailGrid"><div><div id="oneArtwork">♫</div><button id="pickArtwork">Change cover</button><input type="file" hidden id="oneCover" accept="image/jpeg,image/png,image/webp"></div>
 <div><label>Title <small>✦ Suggested</small><input id="oneName" maxlength="140" required></label>
 <label>Artist <small>✦ Suggested</small><input id="oneArtist" list="oneArtists" maxlength="140" required></label><datalist id="oneArtists"></datalist>
 <label>Album <small>✦ Suggested</small><input id="oneAlbum" list="oneAlbums" placeholder="Single" maxlength="140"></label><datalist id="oneAlbums"></datalist></div></div>
 <details><summary>More details</summary><label>Genre<input id="oneGenre" maxlength="60"></label><label>Track number<input type="number" min="1" max="9999" id="oneTrack"></label><label><input type="checkbox" id="oneLyrics">Search online for missing lyrics after upload</label></details></section>
 <section id="oneReview"></section><div id="guideActions"><button id="prevStep">← Back</button><button id="oneDraft">Save draft</button><button class="primary" id="nextStep">Continue to review →</button></div>`;
 let step=0,file,cover,artUrl,seconds;
 const audio=$('#listenFile'),input=$('#oneFile');
 const val=id=>$('#one'+id).value.trim();
 function stage(n){
  step=n;
  panel.querySelectorAll('#steps li').forEach((li,i)=>{li.className=i<n?'done':i===n?'active':'';li.firstChild.textContent=i<n?'✓':i+1;if(i===n)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current')});
  $('#chooseOne').hidden=n!==0;$('#previewFile').hidden=n===0;$('#oneDetails').hidden=n!==1;
  $('#oneReview').hidden=n<2;$('#guideActions').hidden=n===0;
  $('#nextStep').textContent=['','Continue to review →','Continue to publish →','Publish music'][n];
  if(n>=2)$('#oneReview').innerHTML='<h2>'+(n===2?'Review track':'Publish music')+'</h2><b>'+esc(val('Name'))+'</b><p>'+esc(val('Artist'))+' · '+esc(val('Album')||'Single')+'</p>'+(n===3?'<label><input type="checkbox" id="rightsCheck">I have permission to share this music and artwork with everyone on Sona.</label>':'<p>New artist and album names will be created when you save.</p>')
 }
 stage(0);
 function artwork(blob){
  if(artUrl)URL.revokeObjectURL(artUrl);
  cover=blob;artUrl=blob?URL.createObjectURL(blob):'';
  $('#oneArtwork').innerHTML=blob?'<img alt="Selected cover" src="'+artUrl+'">':'♫'
 }
 function suggestions(){
  $('#oneArtists').replaceChildren(...artists().map(a=>new Option(a.name,a.name)));
  const match=artists().find(a=>artistKey(a.name)===artistKey(val('Artist')));
  $('#oneAlbums').replaceChildren(...(match?albums(match.id):[]).map(a=>new Option(a.name,a.name)))
 }
 $('#oneArtist').addEventListener('input',suggestions);
 $('#pickArtwork').onclick=()=>$('#oneCover').click();
 $('#oneCover').onchange=e=>{if(e.target.files[0])artwork(e.target.files[0])};
 $('#playFile').onclick=()=>audio.paused?audio.play().catch(()=>msg('Cannot play this file.')):audio.pause();
 audio.onplay=()=>$('#playFile').textContent='Ⅱ';audio.onpause=()=>$('#playFile').textContent='▶';
 async function waveform(track){
  const c=$('#peaks');c.hidden=true;
  if(seconds>600)return;
  try{
   const ctx=new OfflineAudioContext(1,1,12000),decoded=await ctx.decodeAudioData(await track.arrayBuffer());
   if(file!==track)return;
   const samples=decoded.getChannelData(0),g=c.getContext('2d');
   g.clearRect(0,0,c.width,c.height);g.fillStyle='#bcabff';
   for(let i=0;i<100;i++){
    let peak=0;for(let j=Math.floor(i*samples.length/100);j<(i+1)*samples.length/100;j+=8)peak=Math.max(peak,Math.abs(samples[j]));
    const h=Math.max(3,Math.min(74,peak*76));g.fillRect(i*6,38-h/2,3,h)
   }
   c.hidden=false
  }catch{}
 }
 input.onchange=()=>run(async()=>{
  const track=input.files[0];input.value='';if(!track)return;
  if(!track.size||track.size>33554432||!/[.](mp3|wav|m4a|flac)$/i.test(track.name))throw Error('Choose supported audio up to 32 MB.');
  input.disabled=true;
  try{
   msg('Reading track details…');seconds=await duration(track);const tags=await files.parse(track);
   if(audio.src)URL.revokeObjectURL(audio.src);
   file=track;audio.src=URL.createObjectURL(file);artwork(tags.cover);$('#oneCover').value='';
   const values={Name:tags.name,Artist:tags.artist==='Unknown artist'?'':tags.artist,Album:/^(unknown album|singles?)$| - single$/i.test(tags.album)?'':tags.album,Genre:tags.genre,Track:parseInt(tags.track)||''};
   if(globalThis.requestUpload){const x=globalThis.requestUpload;Object.assign(values,{Name:x.title,Artist:x.artist,Album:x.album});globalThis.requestUpload=null}
   for(const [k,v] of Object.entries(values)){
    const el=$('#one'+k);el.value=String(v||'').slice(0,el.maxLength>0?el.maxLength:6);
    const flag=el.parentElement.querySelector('small');if(flag){flag.hidden=!v;el.oninput=()=>flag.hidden=true}
   }
   suggestions();$('#fileText').innerHTML='<b>'+esc(file.name)+'</b><small>'+(file.size/1048576).toFixed(1)+' MB · '+Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')+'</small>';
   stage(1);waveform(track);msg('')
  }finally{input.disabled=false}
 });
 $('#prevStep').onclick=()=>{if(step===1)audio.pause();stage(step-1)};
 function valid(){
  for(const k of ['Name','Artist','Track']){
   const el=$('#one'+k);
   if(!el.reportValidity()||(el.required&&!el.value.trim())){el.focus();msg('Check the track details.');return false}
  }
  msg('');return true
 }
 async function submit(publish){
  if(!file||!valid())return;
  if(publish&&!$('#rightsCheck')?.checked)throw Error('Confirm your sharing rights first.');
  const name=val('Name'),artistName=val('Artist'),albumName=val('Album');
  const f=fields(null,'save');f.set('kind','song');f.set('name',name);f.set('audio',file);f.set('duration',seconds);f.set('genre',val('Genre'));f.set('trackNo',val('Track'));
  if(cover)f.set('cover',cover,'cover.jpg');
  if(publish){f.set('publishNow','yes');f.set('rights','yes')}
  const lyrics=$('#oneLyrics').checked;
  panel.inert=true;
  try{
   msg('Saving music…');await compressArt(f);
   const cache=(await api()).items;
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
   const prior=cache.find(t=>t.audioDigest===hash);if(prior)throw Error('Duplicate audio already saved as '+prior.name);
   async function resolve(type,value,parent){
    const matches=cache.filter(t=>t.kind===type&&(!parent||parent===t.parent)&&artistKey(t.name)===artistKey(value));
    if(matches.length>1)throw Error('Multiple matches for '+value+'. Choose the exact record in Advanced upload.');
    if(matches.length)return matches[0].id;
    const body=fields(null,'save');body.set('kind',type);body.set('name',value);if(parent)body.set('parent',parent);
    return (await api(body)).id
   }
   const artist=await resolve('artist',artistName),album=albumName?await resolve('album',albumName,artist):'';
   f.set('parent',album||artist);
   const result=await api(f);
   audio.pause();URL.revokeObjectURL(audio.src);audio.removeAttribute('src');artwork(null);file=null;stage(0);
   await refresh();const note=lyrics?await lookupNew(result.id,{name,artist,album},f):'';
   msg((publish?'Published ':'Draft saved · ')+name+note)
  }finally{panel.inert=false}
 }
 $('#oneDraft').onclick=()=>run(()=>submit(false));
 $('#nextStep').onclick=()=>{if(step===3)return run(()=>submit(true));if(valid())stage(step+1)}
})();
