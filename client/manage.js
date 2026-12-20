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
function draw(){
 const list=all.filter(t=>t.kind===kind&&(t.name+' '+describe(t)).toLowerCase().includes($('#filter').value.toLowerCase()));
 $('#heading').textContent=title(kind)+' · '+list.length;
 $('#items').innerHTML=list.map(t=>`<article data-id="${t.id}"><div class="line"><b>${esc(t.name)}</b>${kind==='song'?t.published?'<em>Published</em>':'Draft':''}</div><small>${esc(describe(t))}</small>
 ${kind==='song'?'<audio controls preload="none" src="/api/music/audio/'+t.id+'"></audio>':''}
 <div class="actions">${kind==='song'?'<button class="primary" data-act="'+(t.published?'hide':'publish')+'">'+(t.published?'Unpublish':'Publish')+'</button>':''}<button data-act="edit">Edit</button><button class="danger" data-act="delete">Delete</button></div></article>`).join('')||'<p>No matching '+title(kind).toLowerCase()+'.</p>'
}
function render(t={}){
 editing=t.id?t:null;
 $('nav').innerHTML=['song','artist','album'].map(k=>'<button data-tab="'+k+'" aria-pressed="'+(k===kind)+'">'+title(k)+'</button>').join('');
 const options=all.filter(x=>x.kind==='artist'||kind==='song'&&x.kind==='album');
 const song=kind==='song';
 form.innerHTML=`<h2>${editing?'Edit':song?'Upload':'New'} ${kind}</h2>
 ${kind!=='artist'&&!options.length?'<p>Create an artist first, then add an album or upload a single.</p><button type="button" data-tab="artist">Create artist</button>':''}
 ${song&&!editing?'<label>Audio file<input type="file" name="audio" accept=".mp3,.m4a,.flac,.wav" required></label><small>MP3, M4A, FLAC or WAV · up to 32 MB</small>':''}
 <label>${song?'Song title':'Name'}<input name="name" required maxlength="140" value="${esc(t.name)}"></label>
 ${kind!=='artist'?`<label>${song?'Album or artist for a single':'Artist'}<select name="parent" required><option value="">Choose…</option>${options.map(x=>'<option value="'+x.id+'" '+(x.id===t.parent?'selected':'')+'>'+(x.kind==='album'?'Album · '+esc(x.name)+' / '+esc(find(x.parent)?.name):'Artist · '+esc(x.name))+'</option>').join('')}</select></label>
 <label>Cover image (optional)<input type="file" name="cover" accept="image/jpeg,image/webp,image/png"></label>
 ${song?'<label>Genre<input name="genre" maxlength="60" value="'+esc(t.genre)+'"></label>':'<label>Release date<input name="released" type="date" value="'+esc(t.released)+'"></label>'}
 <label><input type="checkbox" name="featured" value="yes" ${t.featured?'checked':''}> Feature on Home</label>`:''}
 <div class="actions"><button type="submit" class="primary">${editing?'Save changes':song?'Save draft':'Create '+kind}</button>${editing?'<button type="button" data-tab="'+kind+'">Cancel</button>':''}</div>
 ${song?'<small>Only published songs are available to listeners. Album artwork is used when a song has no cover.</small>':''}`;
 draw()
}
async function refresh(){
 all=(await api()).items;
 $('#stats').textContent=all.filter(x=>x.published).length+' published · '+all.filter(x=>x.kind==='song'&&!x.published).length+' drafts · '+(all.reduce((a,x)=>a+x.bytes+x.artworkBytes,0)/1048576).toFixed(1)+' MB stored';
 $('main').hidden=false;$('main').style.display='';render()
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
 if(b.dataset.tab){kind=b.dataset.tab;$('#filter').value='';msg('');render();return}
 if(!b.dataset.act)return;
 const t=find(b.closest('article').dataset.id),a=b.dataset.act;
 if(a==='edit'){render(t);form.scrollIntoView({block:'center'});return}
 if(a==='delete'&&!confirm('Permanently delete “'+t.name+'” from Sona?'))return;
 const f=fields(t,a);
 if(a==='publish'){
  if(!confirm('Publish “'+t.name+'” to everyone on Sona? Confirm you have permission to distribute this music and artwork.'))return;
  f.set('rights','yes')
 }
 run(async()=>{msg('Updating…');await api(f);await refresh();msg({delete:'Deleted.',publish:'Published for everyone.',hide:'Unpublished.'}[a])})
};
$('#filter').oninput=draw;
form.onchange=e=>{if(e.target.name==='audio'&&!form.elements.namedItem('name').value)form.elements.namedItem('name').value=e.target.files[0]?.name.replace(/\.[^.]+$/,'')||''};
async function duration(file){
 const audio=new Audio(),url=URL.createObjectURL(file);
 try{return await new Promise((ok,bad)=>{audio.onloadedmetadata=()=>ok(audio.duration);audio.onerror=()=>bad(Error('Cannot read this audio file. Try an MP3.'));audio.preload='metadata';audio.src=url})}finally{URL.revokeObjectURL(url)}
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
  if(f.has('cover')){
   const img=await createImageBitmap(f.get('cover')),canvas=document.createElement('canvas'),scale=Math.min(1,1100/Math.max(img.width,img.height));
   canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
   f.set('cover',await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',.88)),'cover.jpg')
  }
  msg('Saving…');await api(f);$('#filter').value='';const draft=kind==='song'&&!editing;await refresh();msg(draft?'Draft saved. Preview it, then choose Publish.':'Saved.')
 })
};
run(refresh)
