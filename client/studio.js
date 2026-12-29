'use strict';
const studio=(()=>{
 let view='summary',cfg=null,trash=[],sections=[],owner=false,role,selected=new Set();
 const names={summary:'Home',library:'Music',guide:'Upload music',more:'More',organise:'Library assistant',batch:'Bulk upload',control:'Access & history',charts:'Listening',curate:'Website',bin:'Recycle bin'};
 const songs=()=>all.filter(t=>t.kind==='song');
 const line=(text,val)=>'<div class="statrow">'+esc(text)+'<span>'+esc(val)+'</span></div>';
 const metric=(label,n)=>'<div class="metric"><small>'+label+'</small><b>'+esc(n||0)+'</b></div>';
 const size=n=>(n/1048576).toFixed(1)+' MB';
 const date=n=>new Date(n*1000).toLocaleString();
 const actor=t=>{const p=find(t.parent);return p?.kind==='album'?find(p.parent):p};
 const filters={live:t=>t.published&&t.scheduled<=Date.now()/1000,art:t=>!t.cover&&!find(t.parent)?.cover,lyrics:t=>!t.lyricVersion,genre:t=>!t.genre,single:t=>find(t.parent)?.kind!=='album',artist:t=>!actor(t)||/unknown/i.test(actor(t).name),draft:t=>!t.published,schedule:t=>t.scheduled>Date.now()/1000};
 async function request(path='',data){
  const res=await fetch('/api/studio'+path,data?{method:'POST',headers:{'content-type':'application/json','x-sona-edit':'1'},body:JSON.stringify(data)}:{cache:'no-store'});
  const out=await res.json();if(!res.ok)throw Error(out.error||'Try again.');return out
 }
 function page(v){
  if(v==='curate'&&!owner)return;
  view=v;
  document.body.dataset.view=v;
  if(v!=='guide')$('#listenFile')?.pause();
  if(v!=='library')document.querySelectorAll('#items audio,#items video').forEach(el=>el.pause());
  const active=['control','organise','bin'].includes(v)?'more':v==='batch'?'guide':v;
  $('#studioTitle').textContent=names[v];
  document.querySelectorAll('#pages button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===active)));
  document.querySelectorAll('.sheet').forEach(el=>el.hidden=el.id!==v);
  $('main').hidden=!['batch','organise','library'].includes(v);
  $('nav[aria-label]').hidden=v!=='library';
  for(const el of $('main').children)el.hidden=el.id==='batch'?v!=='batch':['organise','lyricsTools'].includes(el.id)?v!=='organise'&&!(v==='batch'&&el.id==='organise'):v!=='library';
  if(v==='batch'){$('#batch').open=true;$('main').prepend($('#batch'))}
  if(v==='charts'||v==='control')stats().catch(e=>msg(e.message));
 }
 function overview(data){
  trash=data.trash||[];role=data.role;owner=role==='owner';
  if($('#desk').hidden)msg('');
  if($('#desk').hidden&&location.hash==='#homepage'){
   if(owner)view='curate';else msg('Sign in with the owner account to edit the homepage.')
  }
  document.body.dataset.role=role;
  $('#finder').hidden=$('#tools').hidden=role==='analyst';
  document.querySelectorAll('[data-view="curate"]').forEach(b=>b.hidden=!owner);
  $('#editHome').hidden=!owner;
  $('#homeLogin').hidden=owner;
  $('#desk').hidden=false;
  $('#workbar').hidden=$('#shortcuts').hidden=role==='analyst';
  for(const b of document.querySelectorAll('[data-view="library"],[data-view="batch"],[data-view="organise"],[data-view="bin"],[data-health]'))b.hidden=role==='analyst';
  $('#health').parentElement.hidden=role==='analyst';
  $('[data-view="curate"]').hidden=$('#backup').hidden=$('#exportNote').hidden=!owner;
  const tracks=songs(),groups=all.filter(t=>t.kind==='album');
  $('#metrics').innerHTML=metric('Songs',tracks.length)+metric('Artists',directoryData().size)+metric('Albums',groups.length)+metric('Published',tracks.filter(t=>t.published&&t.scheduled<=Date.now()/1000).length)+metric('Recycle bin',trash.length);
  while($('#metrics').children.length>3)$('#metrics').lastElementChild.remove();
  const destinations=[{kind:'song'},{kind:'artist'},{kind:'album'},{health:'live'},{view:'bin'}];
  if(role!=='analyst')Array.from($('#metrics').children).forEach((m,i)=>{
   const b=document.createElement('button');b.className='metric';b.innerHTML=m.innerHTML;Object.assign(b.dataset,destinations[i]);m.replaceWith(b)
  });
  layout.home(tracks,filters,role,actor,data.username);
  const oldFilter=$('#artistFilter').value;
  $('#artistFilter').replaceChildren(new Option('Artist',''),...[...directoryData().values()].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>new Option(p.name,p.key)));
  $('#artistFilter').value=oldFilter;
  const bytes=['bytes','artworkBytes','bannerBytes','videoBytes'].map(k=>(data.inventory||[...all,...trash]).reduce((n,t)=>n+(+t[k]||0),0)),total=bytes.reduce((a,b)=>a+b,0);
  $('#storage').innerHTML='<h2>'+size(total)+' including recycled media</h2>'+bytes.map((n,i)=>line(['Audio','Covers','Banners','Videos'][i],size(n))+'<i style="width:'+100*n/(total||1)+'%"></i>').join('');
  $('#deleted').innerHTML=trash.map(t=>'<div class="statrow">'+esc(t.name)+' · '+t.kind+'<button data-restore="'+t.id+'">Restore</button></div>').join('')||'No recycled items.';
  $('#moveTo').replaceChildren(new Option('Keep current assignment',''),...all.filter(t=>t.kind!=='song').map(t=>new Option(t.name+' · '+(find(t.parent)?.name||'Single'),t.id)));
  if(!cfg||view==='summary')stats().catch(e=>msg(e.message));
  page(view)
 }
 async function stats(){
  const d=await request(),s=d.stats;
  if(!cfg){
   cfg=d.cfg;loadHome()

  }
  $('#userCount').innerHTML=metric('Signed-in listeners',d.users)+metric('Live devices',s.live);
  $('#counts').innerHTML=metric('Live devices',s.live)+metric('Today',s.daily)+metric('30-day devices',s.monthly)+metric('Plays',s.plays)+metric('Hours',((s.seconds||0)/3600).toFixed(1));
  const tracks=d.songs.filter(t=>find(t.song)),byArtist=new Map();
  for(const t of tracks)for(const name of credits(actor(find(t.song))?.name||'')){
   const canonical=directoryData().get(artistKey(name))?.name||name;
   byArtist.set(canonical,(byArtist.get(canonical)||0)+t.plays)
  }
  const rank=(name,items)=>'<article><h2>'+name+'</h2>'+(items.filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,10).map(x=>line(...x)).join('')||'No activity yet.')+'</article>';
  $('#rankings').innerHTML=rank('Top artists',[...byArtist])+['plays','recent','skips'].map((k,i)=>rank(['Most played','Trending today','Early skips'][i],tracks.map(t=>[find(t.song).name,t[k]]))).join('');
  $('#historyLog').innerHTML=d.events.map(e=>line(e.actor+' · '+e.action,date(e.created))).join('')||'No changes recorded yet.';
  $('#members').innerHTML=owner?'<h2>Signed-in listeners</h2><small>Account reference and last visit. Anonymous visitors are not accounts.</small>'+d.members.map(m=>'<div class="statrow">'+m.id.slice(0,10)+' · '+date(m.seen)+'<button data-user="'+m.id+'" data-block="'+(m.blocked?0:1)+'">'+(m.blocked?'Allow':'Block')+'</button></div>').join(''):''
 }
 function draggable(el,move){
  let start;
  [...el.children].forEach((row,i)=>{
   row.draggable=true;row.ondragstart=e=>{start=i;e.dataTransfer.setData('text/plain',String(i))};
   row.ondragover=e=>e.preventDefault();row.ondrop=e=>{e.preventDefault();if(start!=null)move(start,i);start=null};
   row.ondragend=()=>start=null
  })
 }
 function paintSections(){
  const el=$('#sections');el.replaceChildren();
  const move=(i,j)=>{if(j>=0&&j<sections.length){sections.splice(j,0,sections.splice(i,1)[0]);paintSections()}};
  sections.forEach((s,i)=>{
   const row=document.createElement('article');
   row.innerHTML='<div class="line"><b>Section '+(i+1)+'</b><div><button aria-label="Move up">↑</button><button aria-label="Move down">↓</button><button>Remove</button></div></div><label>Heading<input maxlength="70"></label><label>Display<select><option value="songs">Songs</option><option value="artists">Pinned artists</option><option value="albums">Albums</option><option value="playlist">Pinned playlist</option><option value="banner">Banner using song art</option></select></label><label>Choose items<select multiple></select></label>';
   const [up,down,remove]=row.querySelectorAll('button'),[type,items]=row.querySelectorAll('select'),input=row.querySelector('input');
   up.onclick=()=>move(i,i-1);down.onclick=()=>move(i,i+1);remove.onclick=()=>{sections.splice(i,1);paintSections()};
   input.value=s.title;input.oninput=()=>{s.title=input.value;preview()};
   type.value=s.type;type.onchange=()=>{s.type=type.value;s.ids=[];paintSections()};
   const k=s.type==='artists'?'artist':s.type==='albums'?'album':'song';
   items.multiple=s.type!=='banner';
   for(const t of all.filter(t=>t.kind===k))items.add(new Option(t.name+' · '+(find(t.parent)?.name||k),t.id,false,s.ids.includes(t.id)));
   if(!s.ids.length)items.selectedIndex=-1;
   items.onchange=()=>{s.ids=Array.from(items.selectedOptions,o=>o.value);preview()};
   el.append(row)
  });draggable(el,move);preview()
 }
 $('#addSection').onclick=()=>{sections.push({title:'',type:'songs',ids:[]});paintSections()};
 const options={
  greeting:['Greeting','Time-aware welcome at the top of Home.'],
  moods:['Mood filters','Mobile quick filters and shuffle.'],
  banner:['Featured carousel','Swipeable song artwork and personalised discovery.'],
  personalized:['Personalised recommendations','Matching headline, mix cards and track list on mobile; discovery mixes on desktop.']
 };
 const standard={madeForYou:'Made for you',curated:'Custom sections',videos:'Music videos',featured:'Featured on Sona',added:'Recently added',recent:'Recently played',picks:'Quick picks',playlists:'Playlists'};
 const defaults=Object.keys(standard),checks=[...Object.keys(options),...defaults];
 let homeOrder=[...defaults],homeHidden=new Set(),previewDevice='phone';
 const control=(k,title,detail='')=>'<label class="websiteToggle"><span><b>'+title+'</b>'+(detail?'<small>'+detail+'</small>':'')+'</span><input type="checkbox" id="show_'+k+'" '+(!homeHidden.has(k)?'checked':'')+'></label>';
 function readHero(){
  return {...(cfg?.hero||{}),hidden:[...homeHidden],order:[...homeOrder],autoplay:$('#homeAutoplay').checked,carouselSeconds:Number($('#homeSeconds').value)||0}
 }
 function drawControls(){
  $('#homeOptions').innerHTML=Object.entries(options).map(([k,[title,detail]])=>control(k,title,detail)).join('');
  $('#homeOrder').innerHTML=homeOrder.map((k,i)=>'<div class="websiteOrderRow">'+control(k,standard[k])+'<button type="button" data-move-home="'+k+'" data-step="-1" aria-label="Move '+standard[k]+' up" '+(!i?'disabled':'')+'>↑</button><button type="button" data-move-home="'+k+'" data-step="1" aria-label="Move '+standard[k]+' down" '+(i===homeOrder.length-1?'disabled':'')+'>↓</button></div>').join('');
 }
 const previewArt=t=>t&&(t.cover||find(t.parent)?.cover)?'<img alt="" src="/api/music/cover/'+esc(t.id)+'">':'<span class="exampleArt">♫</span>';
 function preview(){
  const h=readHero(),show=k=>!h.hidden.includes(k),p=$('#heroPreview'),scroll=p.querySelector('.exampleContent')?.scrollTop||0;
  const catalog=songs().filter(filters.live),t=catalog[0],name=t?esc(t.name):'Your next discovery',artist=t?esc(actor(t)?.name||'Sona Music'):'Sona Music';
  const cards=(tracks=catalog)=>'<div class="exampleCards">'+Array.from({length:Math.min(3,Math.max(1,tracks.length))},(_,i)=>'<div>'+previewArt(tracks[i])+'<b>'+esc(tracks[i]?.name||'Music')+'</b></div>').join('')+'</div>';
  const hour=new Date().getHours(),greeting=(hour<12?'Good morning':hour<17?'Good afternoon':'Good evening')+', Listener';
  const heading=title=>'<h4>'+esc(title)+'</h4>',list=()=>'<div class="exampleTracks">'+catalog.slice(0,3).map(t=>'<div>'+previewArt(t)+'<b>'+esc(t.name)+'</b><span>⋯</span></div>').join('')+'</div>';
  const rail=title=>heading(title)+cards();
  const pieces={madeForYou:()=>rail('Made for you'),curated:()=>sections.map(s=>heading(s.title||'Custom section')+cards(s.ids.map(find).filter(Boolean))).join('')||'<small>No custom sections yet.</small>',videos:()=>catalog.some(x=>x.video)?rail('Music videos'):'<small>Music videos appear when available.</small>',featured:()=>heading('Featured on Sona')+cards(catalog.filter(x=>x.featured).length?catalog.filter(x=>x.featured):catalog),added:()=>rail('Recently added'),recent:()=>heading('Recently played')+'<small>Based on each listener’s history.</small>',picks:()=>heading('Quick picks')+list(),playlists:()=>heading('Playlists')+'<small>Listener and published playlists appear here.</small>'};
  p.dataset.device=previewDevice;
  p.innerHTML='<div class="exampleScreen"><div class="exampleHeader"><b><img src="/art/sona-mark.png?v=54" alt="">Sona</b><span>◷　↗　⚙</span></div><div class="exampleContent">'+(show('greeting')?heading(greeting):'')+
  (show('moods')&&previewDevice==='phone'?'<div class="exampleMoods"><span>Shuffle</span><span>Feel good</span><span>Romance</span><span>Relax</span></div>':'')+
  (show('banner')?'<div class="exampleHero">'+previewArt(t)+'<div><b>'+name+'</b><small>'+artist+'</small></div>'+(h.autoplay?'<span class="examplePause">Ⅱ</span>':'')+'</div>':'')+
  (show('personalized')?heading('Your personal rotation')+cards()+heading('On repeat')+list():'')+
  ( $('#notice').value.trim()?'<small class="exampleNotice">'+esc($('#notice').value.trim())+'</small>':'')+
  homeOrder.filter(show).map(k=>pieces[k]()).join('')+
  '</div><div class="exampleDock">'+previewArt(t)+'<div><b>'+name+'</b><small>'+artist+'</small></div><span>◀　▶　▶|</span></div><div class="exampleNav"><b>⌂ Home</b><span>◉</span><span>⌕</span><span>▣</span><span>⋯</span></div></div>';
  p.querySelector('.exampleContent').scrollTop=scroll;
 }
 function loadHero(h={}){
  homeHidden=new Set(h.hidden||[]);
  homeOrder=[...new Set((h.order||[]).filter(k=>defaults.includes(k)))];homeOrder.push(...defaults.filter(k=>!homeOrder.includes(k)));
  $('#homeAutoplay').checked=h.autoplay!==false;$('#homeSeconds').value=h.carouselSeconds||'';
  drawControls();preview()
 }
 function loadHome(){
  sections=structuredClone(cfg.sections||[]);
  $('#maintenance').checked=!!cfg.maintenance;$('#notice').value=cfg.announcement||'';
  loadHero(cfg.hero);paintSections();$('#saveHome').disabled=false
 }
 $('#heroEditor').oninput=e=>{
  if(e.target.id.startsWith('show_')){const k=e.target.id.slice(5);if(e.target.checked)homeHidden.delete(k);else homeHidden.add(k)}
  preview();$('#homeStatus').textContent=''
 };
 $('#heroEditor').onclick=e=>{
  const b=e.target.closest('[data-move-home],[data-preview]');if(!b)return;
  if(b.dataset.preview){previewDevice=b.dataset.preview;document.querySelectorAll('[data-preview]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));preview();return}
  const i=homeOrder.indexOf(b.dataset.moveHome),j=i+Number(b.dataset.step);if(i<0||j<0||j>=homeOrder.length)return;
  [homeOrder[i],homeOrder[j]]=[homeOrder[j],homeOrder[i]];drawControls();preview()
 };
 $('#notice').oninput=preview;
 $('#resetHero').onclick=()=>loadHero({hidden:(cfg?.hero?.hidden||[]).filter(k=>!checks.includes(k))});
 $('#cancelHome').onclick=()=>{if(cfg)loadHome()};
 $('#saveHome').onclick=()=>run(async()=>{
  const status=$('#homeStatus');status.textContent='Saving…';
  try{
   if(!cfg)throw Error('Reload the editor and try again.');
   if(sections.length>40||sections.some(s=>!s.title.trim()||!s.ids.length||s.ids.length>500))throw Error('Add a heading and 1–500 items to each section. Maximum 40 sections.');
   const hero=readHero(),settings={hero,revision:cfg.revision,sections,announcement:$('#notice').value,maintenance:$('#maintenance').checked};
   cfg=await request('/settings',settings);
   loadHome();status.textContent='Homepage saved.';msg('Homepage saved.')
  }catch(e){status.textContent=e.message;throw e}
 });
 function save(t,extra={}){
  const f=fields(t,'save');
  for(const k of ['name','parent','trackNo','genre','released'])f.set(k,extra[k]??t[k]??'');
  if(extra.featured??t.featured)f.set('featured','yes');
  return f
 }
 async function bulk(action){
  const rows=all.filter(t=>selected.has(t.id)&&t.kind==='song');
  if(!rows.length)throw Error('Select songs first.');
  const when=Date.parse($('#releaseAt').value);
  if(action==='schedule'&&!(when>Date.now()))throw Error('Choose a future time.');
  if(!confirm(action+' · '+rows.length+' songs? '+(['publish','schedule'].includes(action)?'Confirm you have distribution rights.':'')))return;
  const cover=$('#editCover').files[0],genre=$('#editGenre').value.trim(),parent=$('#moveTo').value;
  if(action==='edit'&&!cover&&!genre&&!parent)throw Error('Choose a change first.');
  let failed=0,reason='';
  for(const t of rows){
   try{
    let f=fields(t,action);
    if(action==='edit'){
     f=save(t,{genre:genre||t.genre,parent:parent||t.parent});
     if(cover){f.set('cover',cover);await compressArt(f)}
    }
    if(['feature','unfeature'].includes(action))f=save(t,{featured:action==='feature'});
    if(action==='schedule')f.set('scheduled',Math.floor(when/1000));
    if(['schedule','publish'].includes(action))f.set('rights','yes');
    await api(f);selected.delete(t.id)
   }catch(e){failed++;reason=e.message}
  }
  await refresh();msg((rows.length-failed)+' updated · '+failed+' failed. '+reason)
 }
 $('#missing').onchange=()=>{kind='song';render()};
 $('#selectShown').onclick=()=>{layout.filtered().forEach(t=>selected.add(t.id));$('#items').querySelectorAll('[data-select]').forEach(b=>{selected.add(b.dataset.select);b.checked=true});selectionCount()};
 $('#clearShown').onclick=()=>{selected.clear();draw()};
 $('#reloadStats').onclick=()=>run(stats);
 setInterval(()=>{if(view==='charts'&&!document.hidden)stats().catch(()=>{})},30000);
 let snapshot,people,scope=null,record=null;
 function directoryData(){
  if(snapshot!==all){people=artistDirectory(all);snapshot=all}
  return people
 }
 function reset(){
  record=scope=null;$('#artistFilter').value='';$('#missing').value='';$('#filter').value='';$('#order').value='new';selected.clear()
 }
 function sort(rows){
  const mode=$('#order').value;
  if(mode==='old')rows.reverse();
  if(mode==='az'||mode==='za')rows.sort((a,b)=>a.name.localeCompare(b.name)*(mode==='az'?1:-1));
  return rows
 }
 function directory(){
  layout.controls();
  const box=$('#directory'),items=$('#items');
  box.replaceChildren();items.hidden=false;
  const person=directoryData().get(scope);
  if(!person)scope=null;
  if(kind!=='artist'){
   if(person)box.innerHTML='<button data-kind="artist">← All artists</button> <b>'+esc(person.name)+'</b>';
   return false
  }
  $('#bulk').hidden=$('#missing').hidden=true;
  if(person&&record){
   box.innerHTML='<button data-person="'+esc(scope)+'">← '+esc(person.name)+'</button><p>Editing this credit affects every release assigned to it.</p>';
   return false
  }
  items.replaceChildren();items.hidden=true;
  const query=artistKey($('#filter').value.trim());
  const list=person?[person]:sort([...directoryData().values()].filter(p=>p.key.includes(query)));
  $('#heading').textContent=person?person.name:'Artists · '+list.length;
  box.innerHTML=(person?'<button data-kind="artist">← All artists</button>':'')+list.map(p=>{
   const t=p.tracks.find(x=>{const a=actor(x);return a?.cover&&credits(a.name).length===1&&artistKey(a.name)===p.key});
   const k=esc(p.key);
   const info='<div class="person">'+(t?'<img loading="lazy" alt="" src="/api/music/portrait/'+t.id+'">':'<i>'+esc(p.name.slice(0,1))+'</i>')+'<span><b>'+esc(p.name)+'</b><small>'+p.tracks.length+' songs · '+p.records.length+' credits</small></span></div>';
   if(!person)return '<button class="personRow" data-person="'+k+'">'+info+'<span>›</span></button>';
   return info+'<button data-tracks="'+k+'">View all songs</button><h3>Manage credits</h3><p>Choose the solo name or a collaboration to edit its photo, name or releases.</p>'+p.records.map(r=>'<button class="personRow" data-record="'+r.id+'">'+esc(r.name)+'<span>Manage ›</span></button>').join('')
  }).join('')||'<p>No artists match this search.</p>';
  return true
 }
 function showResults(){
  if(window.matchMedia('(max-width:780px)').matches)$('#heading').scrollIntoView({block:'start'});
  else window.scrollTo(0,0)
 }
 function openLibrary(type,key=null,item=null){
  reset();kind=type;scope=key;record=item;
  if(type==='song')$('#missing').value='';
  render();page('library');showResults()
 }
 $('#order').onchange=draw;
 $('#clearFilter').onclick=()=>{reset();draw()};
 const search=$('#globalFind'),hits=$('#hits');
 search.oninput=()=>{
  const q=artistKey(search.value.trim());
  hits.hidden=!q;if(!q)return;
  const results=[];
  for(const p of directoryData().values())if(p.key.includes(q))results.push({name:p.name,kind:'Artist',key:p.key});
  for(const t of all)if(t.kind!=='artist'&&artistKey(t.name).includes(q))results.push(t);
  const score=t=>artistKey(t.name)===q?0:artistKey(t.name).startsWith(q)?1:2;
  hits.innerHTML=results.sort((a,b)=>score(a)-score(b)).slice(0,9).map(t=>'<button '+(t.key?'data-person="'+esc(t.key):'data-jump="'+t.id)+'">'+esc(t.name)+'<small>'+esc(t.kind)+' · '+esc(t.key?directoryData().get(t.key).tracks.length+' songs':actor(t)?.name)+'</small></button>').join('')||'<p>No results</p>'
 };
 search.onkeydown=e=>{if(e.key==='Escape')hits.hidden=true;if(e.key==='Enter'&&!hits.hidden)hits.querySelector('button')?.click()};
 document.addEventListener('click',e=>{if(!e.target.closest('#finder'))hits.hidden=true});
 search.onfocus=search.oninput;
 $('#artistFilter').onchange=()=>{scope=$('#artistFilter').value||null;draw()};
 $('#checkPage').onchange=e=>{
  for(const b of document.querySelectorAll('#items [data-select]')){
   b.checked=e.target.checked;if(b.checked)selected.add(b.dataset.select);else selected.delete(b.dataset.select)
  }
  selectionCount()
 };
 function selectionCount(){
  $('#bulk').hidden=kind!=='song'||!selected.size;
  const boxes=Array.from(document.querySelectorAll('#items [data-select]'));
  $('#checkPage').checked=boxes.length>0&&boxes.every(b=>b.checked);
  $('#checkPage').indeterminate=!$('#checkPage').checked&&boxes.some(b=>b.checked);
  $('#bulk summary').textContent='Bulk edit & manage · '+selected.size+' selected'
 }
 function decorate(){
  selectionCount();
  $('#bulk').hidden=$('#missing').hidden=kind!=='song';
  for(const row of $('#items').querySelectorAll('article[data-id]')){
   const t=find(row.dataset.id);
   if(t.kind==='song'){
    const input=document.createElement('input');input.type='checkbox';input.dataset.select=t.id;input.checked=selected.has(t.id);input.setAttribute('aria-label','Select '+t.name);
    input.onchange=()=>{if(input.checked)selected.add(t.id);else selected.delete(t.id);selectionCount()};
    row.querySelector('.line').prepend(input);
    const info=document.createElement('details');
    info.innerHTML='<summary>Audio quality & replacement</summary><small>'+esc(t.mime)+' · '+size(t.bytes)+' · ~'+Math.round(t.bytes*8/t.duration/1000)+' kbps average</small><input aria-label="New audio" type="file" accept=".mp3,.wav,.flac,.m4a"><button>Replace audio</button>';
    info.querySelector('button').onclick=()=>run(async()=>{
     const file=info.querySelector('input').files[0];if(!file||!confirm('Replace audio for '+t.name+'? Lyrics and artwork stay attached. This replaces the old recording.'))return;
     const f=save(t);f.set('audio',file);f.set('duration',await duration(file));await api(f);await refresh();msg('Recording replaced.')
    });
    row.append(info);
    if(t.scheduled>Date.now()/1000)row.querySelector('em').textContent='Scheduled · '+date(t.scheduled)
   }
   if(t.kind==='artist'){
    const box=document.createElement('details');
    box.innerHTML='<summary>Artist photo & merge</summary><button>Look up artist photo</button><div></div><label>Merge into<select></select></label><button>Merge artist</button>';
    const select=box.querySelector('select'),[photo,merge]=box.querySelectorAll('button');
    select.add(new Option('Choose destination',''));artists().filter(a=>a.id!==t.id).forEach(a=>select.add(new Option(a.name,a.id)));
    photo.onclick=()=>run(async()=>{
     const q=new URLSearchParams({action:'query',format:'json',origin:'*',prop:'pageimages',piprop:'thumbnail',pithumbsize:'700',redirects:'1',titles:t.name});
     const out=await (await fetch('https://en.wikipedia.org/w/api.php?'+q)).json();
     const src=Object.values(out.query.pages)[0]?.thumbnail?.source;
     if(!src||new URL(src).hostname!=='upload.wikimedia.org')throw Error('No Wikipedia photo found. Use Edit to choose a file.');
     const img=new Image(),use=document.createElement('button'),link=document.createElement('a');
     img.src=src;img.width=110;img.alt=t.name;use.textContent='Use photo';link.href='https://en.wikipedia.org/wiki/'+encodeURIComponent(t.name);link.target='_blank';link.rel='noopener';link.textContent='Check source and usage rights';
     box.querySelector('div').replaceChildren(img,link,use);
     use.onclick=()=>run(async()=>{const f=save(t);f.delete('parent');f.set('cover',await (await fetch(src)).blob(),'photo.jpg');await compressArt(f);await api(f);await refresh()})
    });
    merge.onclick=()=>run(async()=>{
     if(!select.value||!confirm('Move all albums and singles from '+t.name+' to '+find(select.value).name+' and recycle the old profile? Restoring the profile will not undo moves.'))return;
     const f=fields(t,'merge');f.set('parent',select.value);await api(f);await refresh()
    });
    row.append(box)
   }
   if(t.kind==='album'){
    const tracks=songs().filter(x=>x.parent===t.id).sort((a,b)=>(a.trackNo||Infinity)-(b.trackNo||Infinity));
    if(tracks.length<2)continue;
    const box=document.createElement('details');box.innerHTML='<summary>Reorder tracks</summary><div></div><button>Save order</button>';
    const list=box.querySelector('div');
    const move=(i,j)=>{if(j>=0&&j<tracks.length){tracks.splice(j,0,tracks.splice(i,1)[0]);paint()}};
    function paint(){
     list.innerHTML=tracks.map((x,i)=>'<div class="statrow">'+(i+1)+'. '+esc(x.name)+'<button aria-label="Move up">↑</button><button aria-label="Move down">↓</button></div>').join('');
     [...list.children].forEach((item,i)=>{item.children[0].onclick=()=>move(i,i-1);item.children[1].onclick=()=>move(i,i+1)});draggable(list,move)
    }
    paint();box.lastElementChild.onclick=()=>run(async()=>{try{for(const [i,x] of tracks.entries())if(x.trackNo!==i+1)await api(save(x,{trackNo:i+1}))}finally{await refresh()}msg('Track order saved.')});row.append(box)
   }
  }
  layout.table();selectionCount()
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||busy)return;
  const d=b.dataset;
  if(d.tab)showResults();
  if(d.view){if(d.view==='library'&&view!=='library')openLibrary('song');else page(d.view);window.scrollTo(0,0)}
  if(d.kind)openLibrary(d.kind);
  if(d.person)openLibrary('artist',d.person);
  if(d.record)openLibrary('artist',scope,d.record);
  if(d.tracks)openLibrary('song',d.tracks);
  if(d.jump||d.person){hits.hidden=true;search.value=''}
  if(d.jump){
   const t=find(d.jump);if(!t)return;
   reset();kind=t.kind;$('#filter').value=t.name;render(t);page('library');form.scrollIntoView({block:'start'})
  }
  if(d.health){reset();window.scrollTo(0,0);kind='song';$('#filter').value='';$('#missing').value=d.health;render();page('library');showResults()}
  if(d.bulk)run(()=>bulk(d.bulk));
  if(d.restore)run(async()=>{await api(fields(trash.find(t=>t.id===d.restore),'restore'));await refresh();msg('Restored.')});
  if(d.user&&confirm('Change access for this signed-in listener?'))run(async()=>{await request('/member',{id:d.user,blocked:d.block==='1'});await stats()})
 });
 // Store a standard uncompressed tar. Stream directly to disk when available.
 $('#backup').onclick=()=>run(async()=>{
  const name='Sona-'+new Date().toISOString().slice(0,10)+'.tar';
  const sink=window.showSaveFilePicker?await (await showSaveFilePicker({suggestedName:name})).createWritable():null;
  const parts=[],enc=new TextEncoder(),write=async b=>{if(sink)await sink.write(b);else parts.push(b)};
  async function entry(path,data){
   const head=new Uint8Array(512),put=(at,s)=>head.set(enc.encode(s),at);
   put(0,path);put(100,'0000644');put(108,'0000000');put(116,'0000000');put(124,data.size.toString(8).padStart(11,'0'));put(136,Math.floor(Date.now()/1000).toString(8).padStart(11,'0'));put(148,'        0');put(257,'ustar');put(263,'00');
   put(148,head.reduce((a,b)=>a+b,0).toString(8).padStart(6,'0')+'\0 ');
   await write(head);await write(data);await write(new Uint8Array((512-data.size%512)%512))
  }
  try{
   const data=await request('/backup');
   if(!sink&&data.items.reduce((s,t)=>s+t.bytes+t.videoBytes+t.artworkBytes+t.bannerBytes,0)>180000000)throw Error('Use desktop Chrome or Edge for a streaming backup of this size.');
   await entry('library.json',new Blob([JSON.stringify(data,null,2)]));
   for(const [i,t] of data.items.entries()){
    msg('Backing up '+(i+1)+' / '+data.items.length);
    for(const k of ['audio','cover','banner','video'])if(t[k]){
     const r=await fetch('/api/studio/backup?asset='+t[k]);if(!r.ok)throw Error('Missing file for '+t.name);
     const ext=k==='audio'?({'audio/mpeg':'mp3','audio/flac':'flac','audio/mp4':'m4a','audio/wav':'wav'}[t.mime]||'bin'):k==='video'?(t.videoMime==='video/webm'?'webm':'mp4'):'jpg';
     await entry(k+'/'+t[k]+'.'+ext,await r.blob())
    }
   }
   await write(new Uint8Array(1024));
   if(sink)await sink.close();else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(parts));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
   msg('Backup exported.')
  }catch(e){if(sink)await sink.abort();throw e}
 });
 return {overview,decorate,page,sort,reset,directory,filter:t=>t.kind===kind&&(!record||record===t.id)&&(kind!=='song'||((!scope||directoryData().get(scope)?.tracks.includes(t))&&(!$('#missing').value||filters[$('#missing').value](t))))}
})();
