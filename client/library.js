'use strict';
(()=>{
 const categories=[['playlists','Playlists'],['songs','Songs'],['albums','Albums'],['artists','Artists']];
 let category='playlists',source='sona',query='',sort='default',layout='grid',sp={status:'idle',items:[],at:0},serial=0;
 const recent=(history,lookup,limit=8)=>[...new Set(history)].map(lookup).filter(Boolean).slice(0,limit);
 const filtered=(items,q,order)=>{const needle=q.trim().toLocaleLowerCase();const a=items.filter(x=>x.name.toLocaleLowerCase().includes(needle));return order==='name'?a.sort((x,y)=>x.name.localeCompare(y.name)):order==='reverse'?a.sort((x,y)=>y.name.localeCompare(x.name)):a};
 const action=(name,val)=>'data-library="'+name+'" data-value="'+esc(val)+'"';
 const chip=(name,val,label,selected,i='')=>'<button type="button" '+action(name,val)+' aria-pressed="'+selected+'" class="libraryChip">'+(i?icon(i,19):'')+esc(label)+'</button>';
 const shortcut=(act,val,i,label)=>'<button class="libraryShortcut" '+attr(act,val)+'><span class="libraryGlyph">'+icon(i,22)+'</span><span>'+esc(label)+'</span></button>';
 const shortcuts=()=>'<div class="libraryShortcuts">'+[
 ['nav','favorites','favorites','Liked songs'],['nav','downloads','downloads','Downloads'],
 ['nav','shared','songs','Sona Music'],['nav','recent','recent','Listening history'],
 ['plus2','cloud','library','Cloud library'],['nav','picks','shuffle','Taste mix'],
 ['plus2','dj','wave','Sona DJ'],['plus2','hub','settings','Sona 2.0']
 ].map(x=>shortcut(...x)).join('')+'</div><div class="libraryTools">'+requestButtons()+'</div>';
 function recents(){
  const items=recent(p.history,get);
  return section('Recently Listened','recent')+(items.length?'<div class="grid libraryRecentGrid">'+items.map(s=>card(s)).join('')+'</div>':'<p class="libraryMessage">Songs you listen to will appear here.</p>');
 }
 function updateRecent(){const node=document.querySelector('#libraryRecent');if(node){node.innerHTML=recents();sync()}}
 function playlistContents(){
  if(source==='spotify'){
   if(!window.sonaSpotify?.connected())return '<div class="libraryMessage"><p>Connect Spotify to view your playlists here.</p>'+pill('spotify','wave','Connect Spotify','','accent')+'</div>';
   if(sp.status==='loading'||sp.status==='idle')return '<p class="libraryMessage" role="status">Loading Spotify playlists…</p>';
   if(sp.status==='error')return '<div class="libraryMessage" role="status"><p>'+esc(sp.error)+'</p><button class="pill" '+action('reload','')+'>Retry</button></div>';
   const items=filtered(sp.items,query,sort);
   return items.length?'<div class="libraryPlaylistGrid '+(layout==='list'?'libraryList':'')+'">'+items.map(x=>'<article class="librarySpotifyCard"><button '+action('spotify-open',x.id)+' aria-label="Open '+esc(x.name)+'">'+art({art:x.art})+'<span><b>'+esc(x.name)+'</b><small>'+esc(x.count===null?'Spotify playlist':count(x.count))+'</small></span></button><a href="https://open.spotify.com/playlist/'+encodeURIComponent(x.id)+'" target="_blank" rel="noopener noreferrer">Open on Spotify</a></article>').join('')+'</div>':'<p class="libraryMessage">'+(query?'No matching Spotify playlists.':'No Spotify playlists found.')+'</p>';
  }
  const items=filtered(lists(),query,sort);
  return items.length?'<div class="libraryPlaylistGrid '+(layout==='list'?'libraryList':'')+'">'+items.map(l=>card({...listArt(l),name:l.name},'playlist',l.id,count(valid(l.ids).length)+(l.public?' · Public':''))).join('')+'</div>':'<p class="libraryMessage">'+(query?'No matching playlists.':'Your playlists will appear here. Create one to get started.')+'</p>';
 }
 function controls(){
  return '<div class="libraryPlaylistToolbar"><label class="librarySearch">'+icon('search',20)+'<input id="libraryFilter" type="search" placeholder="Filter '+(source==='spotify'?'Spotify ':'')+'playlists" aria-label="Filter playlists" value="'+esc(query)+'"></label><div class="librarySort"><select id="librarySort" aria-label="Sort playlists">'+[['default','Default order'],['name','Name A–Z'],['reverse','Name Z–A']].map(([v,t])=>'<option value="'+v+'" '+(sort===v?'selected':'')+'>'+t+'</option>').join('')+'</select><button class="libraryLayout" '+action('layout','')+' aria-label="'+(layout==='grid'?'Switch to list view':'Switch to grid view')+'" title="'+(layout==='grid'?'List view':'Grid view')+'">'+icon(layout==='grid'?'queue':'albums',21)+'</button>'+(source==='spotify'?'<button class="libraryLayout" '+action('reload','')+' aria-label="Refresh Spotify playlists" title="Refresh Spotify playlists">'+icon('repeat',20)+'</button>':newBtn())+'</div></div>';
 }
 function renderLibrary(){
  let body;
  if(category==='playlists')body='<div class="librarySources" aria-label="Playlist source">'+chip('source','sona','Sona Library',source==='sona','library')+chip('source','spotify','Spotify',source==='spotify','wave')+'</div>'+(source==='sona'?shortcuts():'')+controls()+'<div id="libraryPlaylists" aria-live="polite">'+playlistContents()+'</div>';
  else if(category==='songs'){context='Songs';body=collection('songs')}
  else if(category==='albums')body=group('album')||empty('albums','No albums yet','Imported albums appear here.',importBtn());
  else body=artistBrowser();
  return '<section class="libraryPage"><div class="libraryCategories" aria-label="Library categories">'+categories.map(([v,t])=>chip('category',v,t,category===v)).join('')+'</div>'+body+(category==='playlists'&&source==='sona'?'<section id="libraryRecent">'+recents()+'</section>':'')+'</section>';
 }
 function update(){const node=document.querySelector('#libraryPlaylists');if(node){node.innerHTML=playlistContents();sync()}}
 async function load(force=false){
  if(!window.sonaSpotify?.connected()){sp={status:'idle',items:[],at:0};update();return}
  if(sp.status==='loading'||(!force&&sp.status==='ready'&&Date.now()-sp.at<120000))return;
  const id=++serial;sp={status:'loading',items:[],at:0};update();
  try{const items=await window.sonaSpotify.libraryPlaylists();if(id!==serial)return;sp={status:'ready',items,at:Date.now()}}
  catch(e){if(id!==serial)return;sp={status:'error',items:[],error:e.message||'Unable to load Spotify playlists.',at:0}}
  update()
 }
 function mount(){if(page==='library'&&category==='playlists'&&source==='spotify'&&sp.status==='idle')load()}
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-library]');if(!b)return;
  const {library:k,value:v}=b.dataset;
  if(k==='category'){category=v;source='sona';query='';render();document.querySelector('[data-library="category"][data-value="'+v+'"]')?.focus({preventScroll:true})}
  if(k==='source'){source=v;query='';render();if(v==='spotify')load();document.querySelector('[data-library="source"][data-value="'+v+'"]')?.focus({preventScroll:true})}
  if(k==='layout'){layout=layout==='grid'?'list':'grid';render();document.querySelector('[data-library="layout"]')?.focus({preventScroll:true})}
  if(k==='reload')load(true);
  if(k==='spotify-open'){const item=sp.items.find(x=>x.id===v);if(item)window.sonaSpotify.openPlaylist(item)}
 });
 document.addEventListener('input',e=>{if(e.target.id==='libraryFilter'){query=e.target.value;update()}});
 document.addEventListener('change',e=>{if(e.target.id==='librarySort'){sort=e.target.value;update()}});
 window.addEventListener('sona-spotify-session',()=>{serial++;sp={status:'idle',items:[],at:0};mount();update()});
 window.sonaLibrary={render:renderLibrary,mount,updateRecent,recent,filtered};
})();
