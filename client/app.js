'use strict';
const $=q=>document.querySelector(q),all=q=>[...document.querySelectorAll(q)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));




let offlineIds=new Set(),offlineTracks=[];
let shared=[],owner=false,local=[],catalog=new Map(),page='home',detail='',trail=[],panel='',visible=[],context='',searchText='',busy=false,timerId,muted=.8,installPrompt;
const titles={downloads:'Downloads',shared:'Sona Music',home:'Home',recent:'Recently Played',favorites:'Favorites',library:'Library',songs:'Songs',artists:'Artists',albums:'Albums',playlists:'Playlists',search:'Search',playlist:'Playlist',album:'Album',artist:'Artist',picks:'Quick Picks',added:'Recently Added'};
const get=id=>catalog.get(id),songs=()=>[...catalog.values()],list=id=>lists().find(l=>l.id===id);
const lists=()=>[...p.lists,...(globalThis.plus?.remote()||[]),...(globalThis.sonaImports||[])];
const requestButtons=()=>pill('requestSong','plus','Request a Song')+pill('myRequests','songs','My Requests');
const ids=a=>a.map(s=>s.id),valid=a=>a.map(get).filter(Boolean),fav=id=>p.fav.includes(id);
const time=t=>Math.floor((t||0)/60)+':'+String(Math.floor((t||0)%60)).padStart(2,'0');
const count=n=>n+' song'+(n===1?'':'s');
const lengthText=a=>count(a.length)+'<span class="sep">•</span>'+Math.max(1,Math.round(a.reduce((v,s)=>v+s.duration,0)/60))+' min';
const art=(s,cl='')=>s?.art?`<img class="cover ${cl}" src="${esc(s.art)}" alt="" draggable="false">`:`<span class="cover blank ${cl}">${icon('songs',30)}</span>`;
const listArt=l=>valid(l.ids)[0];
const attr=(a,v='')=>`data-act="${a}" data-val="${esc(v)}"`;
const btn=(a,i,title,v='',cl='',size=20)=>`<button class="icon ${cl}" ${attr(a,v)} title="${esc(title)}" aria-label="${esc(title)}">${icon(i,size)}</button>`;
const pill=(a,i,t,v='',cl='')=>`<button class="pill ${cl}" ${attr(a,v)}>${i?icon(i,17):''}${esc(t)}</button>`;
const heart=id=>`<button class="icon heart ${fav(id)?'on':''}" ${attr('heart',id)} aria-pressed="${fav(id)}" title="${fav(id)?'Remove from favorites':'Add to favorites'}">${icon('favorites',20,fav(id))}</button>`;
const textBlock=(s,sub=s.artist)=>`<span class="info"><b>${esc(s.name)}</b><small>${esc(sub)}</small></span>`;
const nav=(id,active=page===id)=>`<button class="navitem ${active?'active':''}" ${attr('nav',id)}>${icon(id==='shared'?'songs':id,21,id==='home'&&active)}<span>${titles[id]}</span></button>`;
const section=(title,key)=>`<div class="sectionhead"><h2>${esc(title)}</h2>${key?`<button class="link" ${attr('nav',key)}>See All${icon('right',15)}</button>`:''}</div>`;
const empty=(i,t,d='',button='')=>`<div class="empty">${icon(i,42)}<h2>${esc(t)}</h2><p>${esc(d)}</p>${button}</div>`;
const importBtn=()=>pill('import','plus','Import Music','','accent');
const spotifyBtn=()=>pill('spotify','wave','Spotify');
const newBtn=()=>pill('new','plus','New Playlist','','accent');
let menuTrigger;
const closeMenu=()=>{const open=!$('#menu').hidden;$('#menu').hidden=$('#shield').hidden=true;if(open&&menuTrigger?.isConnected)menuTrigger.focus({preventScroll:true})};
function toast(t){const el=$('#snack');el.textContent=t;el.hidden=false;clearTimeout(timerId);timerId=setTimeout(()=>el.hidden=true,3500)}
function rebuild(){
 catalog=new Map([...local,...shared].map(s=>[s.id,s]));
 globalThis.sonaGenres?.scan([...catalog.values()]);
 if(page==='playlist'&&!lists().includes(list(detail))){page='home';detail=''}
 player.restore();render()
}
function navigation(){
 $('#nav').innerHTML=nav('home')+nav('shared')+'<button class="navitem" data-act="spotify">'+icon('wave',21)+'<span>Spotify</span></button>'+nav('favorites')+nav('recent')+
 `<div class="label">Library</div>`+nav('library')+nav('downloads')+nav('songs',page==='songs'||page==='added')+nav('albums',page==='albums'||page==='album')+nav('artists',page==='artists'||page==='artist')+
 `<div class="label"><button data-act="nav" data-val="playlists">Playlists</button>${btn('new','plus','Create playlist','','',18)}</div>`+
 lists().map(l=>`<button class="navitem listitem ${page==='playlist'&&detail===l.id?'active':''}" ${attr('playlist',l.id)}>${art(listArt(l))}<span>${esc(l.name)}</span></button>`).join('')+
 (!lists().length?pill('new','plus','New Playlist'):'');
 $('#profile').innerHTML=`<button data-act="settings" title="Settings"><span class="avatar">${esc(Array.from(p.name)[0]?.toUpperCase()||'L')}</span><b>${esc(p.name)}</b>${icon('settings',19)}</button>`;
 $('#tabs').innerHTML=nav('home')+nav('shared')+nav('search')+nav('library',!['home','shared','playlists','playlist','search'].includes(page))+nav('playlists',['playlists','playlist'].includes(page))
}
let canEditHome=false;
const showHome=k=>!studioHome.hero?.hidden?.includes(k);
function hero(){
 const h=studioHome.hero||{};
 if(!showHome('banner'))return '';

 if(!songs().length)return empty('songs','Your music starts here','Choose songs from this device. They stay in this browser.',importBtn());
 const a=songs(),name=h.title||'My Library';
 return `<section id="hero" class="${esc(h.background||'night')}" ${h.image?'style="--image:url(/api/studio/banner?v='+encodeURIComponent(h.image)+')"':''}>
 <div class="heroInfo">${showHome('label')?'<div class="eyebrow">'+brandMark(18)+esc(h.label||'Your collection')+'</div>':''}
 <button class="heroTitle" ${attr('nav','songs')}>${esc(name)}</button>
  ${showHome('stats')?'<div class="meta">'+lengthText(a)+'</div>':''}
 ${showHome('play')||showHome('shuffle')?'<div class="actions">'+(showHome('play')?pill('mixplay','play','Play','','white'):'')+(showHome('shuffle')?pill('mixshuffle','shuffle','Shuffle','','glass'):'')+'</div>':''}</div>

 </section>`
}
function card(s,act='song',key=s.id,sub=s.artist){
 return `<article class="card ${act}" ${act==='song'?'data-song="'+s.id+'"':''}><button class="cardArt" ${attr(act,key)} aria-label="${act==='song'?'Play':'Open'} ${esc(s.name)}">${art(s)}<span class="hoverplay">${icon(act==='song'?'play':'right',18)}</span></button>
 <div class="caption"><button class="info" ${attr(act,key)}><b>${esc(s.name)}</b><small>${esc(sub)}</small></button>${act==='song'?btn('more','more','More options for '+s.name,s.id,'',18):''}</div></article>`
}
const pendingCopies=new Set();
function downloadButton(s){
 if(!s.shared)return '';
 const saved=offlineIds.has(s.id),busy=pendingCopies.has(s.id);
 return btn(saved?'removeOffline':'saveOffline',busy?'more':saved?'check':'downloads',
 (busy?'Updating download for ':saved?'Remove download for ':'Download ')+s.name,s.id,
 'copyButton'+(saved?' on':'')).replace('<button',busy?'<button disabled aria-busy="true"':'<button')
}
function downloadsPage(){
 visible=offlineTracks.map(t=>get(t.id)||t).sort((a,b)=>a.name.localeCompare(b.name));
 const controls=visible.length?pill('all','play','Play all','','accent')+pill('random','shuffle','Shuffle'):'';
 return '<section class="savedMusic"><p>'+count(visible.length)+' on this device</p><div class="actions">'+controls+'</div>'+
 '<div class="actions">'+pill('plus2',null,'Wi-Fi only · '+(p.wifi?'On':'Off'),'wifi')+
 (plus.busy()?pill('plus2','x','Stop download','stop'):pill('plus2','favorites','Download favourites','batch|fav'))+'</div></section>'+
 (visible.length?visible.map((t,i)=>row(t,i)).join(''):empty('downloads','No downloads yet','Tap the download arrow beside a song to listen offline.',pill('nav','songs','Browse songs','songs','accent')))
}
function row(s,i,compact=false){
 return `<div class="row ${compact?'compact':''}" data-song="${s.id}"><button class="rowSong" ${attr('song',s.id)}>${art(s)}${textBlock(s)}</button>
 ${compact?'':`<button class="album" ${attr('album',entityKey(s,'album'))}>${esc(s.album)}</button>`}${downloadButton(s)}${heart(s.id)}<span class="time">${time(s.duration)}</span>${btn('more','more','More options for '+s.name,s.id)}</div>`
}
function picks(){
 if(globalThis.sonaDiscovery?.ranked().length)return sonaDiscovery.ranked();
 const likes=valid([...p.fav,...p.history.slice(0,8)]),score=s=>(Number(!!s.file)*3+likes.filter(x=>x.artist===s.artist).length*3+Number(fav(s.id))*2+(p.count[s.id]||0)*.3);
 return songs().map((s,i)=>({s,n:score(s)+((i+4)%9)/9})).sort((a,b)=>b.n-a.n).map(x=>x.s)
}
function videoStrip(current,source=shared){
 const clips=source.filter(s=>s.video&&s.id!==current?.id);
 if(!clips.length)return '';
 if(current)clips.sort((a,b)=>Number(b.artist===current.artist)-Number(a.artist===current.artist));
 return section(current?'Related music videos':'Music videos')+'<div class="filmstrip">'+clips.map(s=>
 `<button ${attr('watch',s.id)} aria-label="Watch ${esc(s.name)} by ${esc(s.artist)}"><span class="still"><video playsinline muted preload="metadata" aria-hidden="true" src="${esc(s.video)}#t=0.1"></video><i>${icon('play',19)}</i></span><b>${esc(s.name)}</b><small>${esc(s.artist)}</small></button>`
 ).join('')+'</div>'
}
function watch(s){
 if(!s?.video)return toast('This video is unavailable.');
 const dlg=$('#cinema'),previous=$('#screen');
 if(previous){previous.pause();previous.removeAttribute('src');previous.load()}
 const at=now()?.id===s.id?player.audio.currentTime:0;
 player.pause();window.sonaSpotify?.pause();closePanel();
 if(now()?.id!==s.id){
  p.queue=shared.filter(x=>x.video).map(x=>x.id);p.pos=p.queue.indexOf(s.id);
  p.context='Music videos';p.natural=[...p.queue];p.shuffle=false;player.load(false)
 }
 dlg.innerHTML=`<header><div><h2 id="movieTitle">${esc(s.name)}</h2><small>${esc(s.artist)}</small></div>${pill('listen','songs','Switch to audio')}${btn('closeMovie','x','Close video')}</header>
 <video id="screen" controls playsinline aria-label="${esc(s.name)}"></video><div role="status"></div>${videoStrip(s)}`;
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
 const video=$('#screen'),message=dlg.querySelector('[role=status]');
 video.volume=p.volume;
 video.onloadedmetadata=()=>{if(at>0&&at<video.duration)video.currentTime=at};
 video.onerror=()=>{if(video.hasAttribute('src'))message.textContent='Video unavailable in this browser. Switch to audio or try another video.'};
 video.ontimeupdate=()=>{if(now()?.id===s.id)p.elapsed=video.currentTime};
 video.onplay=()=>{if(!player.audio.paused)player.pause();window.sonaSpotify?.pause()};
 video.src=s.video;
 video.play().catch(e=>{if(e.name==='NotAllowedError')message.textContent='Tap Play to start the video.'});
 dlg.oncancel=e=>{e.preventDefault();endMovie(false)};
}
function endMovie(play){
 const video=$('#screen');if(!video)return;
 const t=video.currentTime||player.audio.currentTime;
 video.pause();video.removeAttribute('src');video.load();
 $('#cinema').close();$('#cinema').replaceChildren();
 player.seek(t>=player.duration()?0:t);
 if(play)player.play();
}

let studioHome={};
function curated(){
 const notice=studioHome.announcement|| (studioHome.maintenance?'Music library maintenance in progress.':'');
 return (notice?'<div class="studioNotice" role="status">'+esc(notice)+'</div>':'')+(showHome('curated')?studioHome.sections||[]:[]).map(({type,title,ids},i)=>{
  const key=type==='artists'?'artist':type==='albums'?'album':'';
  if(key==='artist'){
   const idx=artistIndex(),pins=[...new Set(ids.map(idx.resolve))].filter(id=>idx.links.get(id)?.tracks.some(t=>t.shared));
   return pins.length?section(title)+'<div class="grid rail">'+pins.map(id=>{const {source:t,name}=idx.links.get(id);return card({...t,name,art:t.portrait||t.art},'artist',id,'Artist')}).join('')+'</div>':''
  }
  const list=ids.map(id=>shared.find(t=>t[key?key+'Id':'id']===id)).filter(Boolean);
  if(!list.length)return '';
  if(type==='banner')return list.map(t=>'<button class="studioBanner" '+attr('song',t.id)+'>'+art({...t,art:t.banner||t.art})+'<b>'+esc(title)+'</b></button>').join('');
  return section(title)+(type==='playlist'?pill('studioPlay','play','Play playlist',String(i)):'')+'<div class="grid rail">'+list.map(t=>key?card({...t,name:t[key],art:key==='artist'?t.portrait:t.art},key,t[key+'Id'],key==='artist'?'Artist':t.artist):card(t)).join('')+'</div>'
 }).join('')
}
function tracking(){try{return !p.incognito&& navigator.doNotTrack!=='1'&&localStorage.getItem('sonaPrivate')!=='1'}catch{return false}}
globalThis.sonaEvent=(event,t,seconds)=>{
 try{
  if(!t?.shared||!tracking())return;
  globalThis.sonaDiscovery?.event(event,t,seconds);
  let listener=localStorage.getItem('sonaListener');
  if(!listener)localStorage.setItem('sonaListener',listener=crypto.randomUUID());
  fetch('/api/studio/listen',{method:'POST',credentials:'omit',keepalive:true,headers:{'content-type':'application/json','x-sona-edit':'1'},body:JSON.stringify({id:t.id,event,listener,seconds})}).catch(()=>{})
 }catch{}
};
function home(){
 const hour=new Date().getHours(), greeting=showHome('greeting')?'<div class="homeGreeting"><h1>'+ (hour<12?'Good morning':hour<17?'Good afternoon':'Good evening') +', '+esc(p.name||'Listener')+'</h1></div>':'';
 const edit=canEditHome?'<a class="pill homeEdit" href="/admin#homepage">'+icon('edit',16)+'Edit homepage</a>':'';
 const a=songs();
 if(!a.length)return greeting+edit+curated()+empty('songs','Your music starts here','Import music or browse the catalogue.',importBtn()+pill('nav','shared','Sona Music','shared'));
 const recent=valid(p.history);
 const picksByOwner=shared.filter(s=>s.featured),rail=picksByOwner.length?picksByOwner:shared;
 const phone=globalThis.mobileSona?.enabled();
 const sections={
  madeForYou:()=>globalThis.plus?.homePlus()||'',
  curated,
  videos:()=>videoStrip(),
  featured:()=>rail.length?section(picksByOwner.length?'Featured on Sona':'Sona Music','shared')+'<div class="grid rail">'+rail.slice(0,8).map(s=>card(s)).join('')+'</div>':'',
  added:()=>section('Recently Added','added')+'<div class="grid rail">'+a.slice(0,8).map(s=>card(s)).join('')+'</div>',
  recent:()=>recent.length?section('Recently Played','recent')+'<div class="twocol">'+recent.slice(0,6).map((s,i)=>row(s,i,true)).join('')+'</div>':'',
  picks:()=>section('Quick Picks','picks')+'<div class="twocol">'+picks().slice(0,6).map((s,i)=>row(s,i,true)).join('')+'</div>',
  playlists:()=>section('Playlists','playlists')+playlistGrid(lists())
 };
 const defaults=Object.keys(sections),order=[...new Set([...(Array.isArray(studioHome.hero?.order)?studioHome.hero.order:[]),...defaults].filter(k=>defaults.includes(k)))];
 return greeting+(phone?mobileSona.home()+edit:edit+(globalThis.sonaDiscovery?.home()||''))+order.filter(k=>k==='curated'||showHome(k)).map(k=>sections[k]()).join('')
}
function playlistGrid(ls){
 return ls.length?`<div class="grid">${ls.map(l=>card({...listArt(l),name:l.name},'playlist',l.id,count(valid(l.ids).length)+(l.public?' · Public':''))).join('')}</div>`:empty('playlists','No playlists yet','Create a playlist to keep your favorite songs together.')
}
function playlistUrl(l){
 const payload={name:l.name,ids:l.ids.filter(id=>shared.some(s=>s.id===id))};
 const bytes=new TextEncoder().encode(JSON.stringify(payload));
 let bin='';for(const byte of bytes)bin+=String.fromCharCode(byte);
 return location.origin+location.pathname+'#public-playlist='+btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function sharePlaylist(l){
 if(!l?.public)return toast('Make this playlist public first.');
 const url=playlistUrl(l);
 try{if(navigator.share)await navigator.share({title:l.name,text:'Listen to '+l.name+' on Sona',url});else await navigator.clipboard.writeText(url);toast(navigator.share?'':'Public playlist link copied.')}catch(e){if(e.name!=='AbortError')try{await navigator.clipboard.writeText(url);toast('Public playlist link copied.')}catch{toast('Could not share this playlist.')}}
}
function openSharedPlaylist(){
 globalThis.plus?.open();
 const raw=location.hash.match(/^#public-playlist=([^&]+)/)?.[1];if(!raw)return false;
 try{
  const bin=atob(raw.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((raw.length+3)%4));
  const data=JSON.parse(new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0))));
  const ids=data.ids.filter(id=>shared.some(s=>s.id===id));
  if(!ids.length){toast('This public playlist has no available songs.');return false}
  const l={id:'public-'+raw.slice(0,12),name:String(data.name||'Public playlist').slice(0,80),ids,public:true,shared:true,readonly:true};
  p.lists=p.lists.filter(x=>x.id!==l.id);p.lists.unshift(l);go('playlist',l.id,false);toast('Public playlist opened');return true
 }catch{toast('This public playlist link is invalid.');return false}
}
function applyAdminPlaylists(items=[]){
 const incoming=items.filter(x=>x?.admin&&x.readonly);
 p.lists=p.lists.filter(x=>!x.admin);
 p.lists=[...incoming,...p.lists];
}
const entityKey=(s,key)=>s[key+'Id']||s[key];
// Primary artist pages only; secondary performer credits remain on each track.
let indexed,artistsIndex;
function artistIndex(){
 if(indexed===catalog)return artistsIndex;
 const people=new Map(),links=new Map(),bySong=new Map(),aliases=new Map();
 const tracks=songs().map(s=>[s,s.primaryArtist||credits(s.artist||'')[0]]).filter(([,name])=>name);
 for(const [s,name] of tracks){
  if(credits(s.artist||'').length!==1||!s.artistId)continue;
  const key=artistKey(name);if(!people.has(key))people.set(key,s);
  links.set(s.artistId,{name,source:s,tracks:[]})
 }
 for(const [s,name] of tracks){
  const key=artistKey(name),source=people.get(key),solo=credits(s.artist||'').length===1;
  const id=solo&&links.has(s.artistId)?s.artistId:source?.artistId||'credit:'+key;
  if(!links.has(id))links.set(id,{name,source:{...s,portrait:'',banner:'',bio:''},tracks:[]});
  links.get(id).tracks.push(s);bySong.set(s.id,[id]);
  aliases.set('credit:'+key,source?.artistId||id);if(s.artistId&&!links.has(s.artistId))aliases.set(s.artistId,id);aliases.set(s.artist,id)
 }
 const resolve=id=>links.has(id)?id:aliases.get(id)||id;
 indexed=catalog;
 return artistsIndex={links,bySong,resolve}
}
const follows=id=>(p.followed||[]).some(x=>artistIndex().resolve(x)===id);

function profile(a,tools){
 const index=artistIndex(),id=index.resolve(detail),person=index.links.get(id),artist={...person.source,artist:person.name};
 const portrait=artist.portrait,banner=artist.banner||portrait;
 const albums=new Map(),singles=[],other=new Map();
 for(const song of a){
  if(!song.albumId||song.releaseType==='single')singles.push(song);
  else if(song.releaseType==='album')albums.set(entityKey(song,'album'),song);
  else other.set(entityKey(song,'album'),song);
 }
 const ranked=[...a].sort((x,y)=>Number(!!y.featured)-Number(!!x.featured)||(p.count[y.id]||0)-(p.count[x.id]||0));
 visible=ranked;
 const rows=ls=>'<div class="tracks">'+ls.map((s,i)=>row(s,i)).join('')+'</div>';
 return `<section class="artistHero">
 ${banner?'<img class="artistBanner" alt="" src="'+esc(banner)+'">':''}
 ${art({art:portrait},'portrait')}
 <div><strong>Artist</strong><h2>${esc(artist.artist)}</h2><span>${count(a.length)} · ${albums.size} ${albums.size===1?'album':'albums'}</span></div>
 </section>
 <div class="profileActions">${tools}<button class="pill" ${attr('follow',id)} aria-pressed="${follows(id)}">${follows(id)?'Following':'Follow'}</button></div>`+
 section('Popular songs')+rows(ranked.slice(0,5))+
 (ranked.length>5?'<details class="moreTracks"><summary>More songs ('+(ranked.length-5)+')</summary>'+rows(ranked.slice(5))+'</details>':'')+
 (albums.size?section('Albums')+'<div class="grid rail">'+[...albums].map(([key,s])=>card({...s,name:s.album},'album',key,s.released||'Album')).join('')+'</div>':'')+
 (singles.length?section('Singles')+'<div class="grid rail">'+singles.map(s=>card(s)).join('')+'</div>':'')+
 (other.size?section('Other releases')+'<div class="grid rail">'+[...other].map(([key,s])=>card({...s,name:s.album},'album',key,s.releaseType==='unknown'?'Release type under review':s.releaseType)).join('')+'</div>':'')+
 videoStrip(null,a)+(artist.artworkCredit?'<p>Artist portrait: '+esc(artist.artworkCredit.credit)+' · '+esc(artist.artworkCredit.license)+' · <a href="'+esc(artist.artworkCredit.source)+'" target="_blank" rel="noopener noreferrer">Wikimedia Commons source</a></p>':'')+(artist.bio?section('About the artist')+'<p class="artistBio">'+esc(artist.bio)+'</p>':'');
}
function searchArtists(q){
 const needle=artistKey(q),rank=n=>n===needle?0:n.startsWith(needle)?1:2;
 const results=[...artistIndex().links].filter(([,p])=>artistKey(p.name).includes(needle))
  .sort(([,a],[,b])=>rank(artistKey(a.name))-rank(artistKey(b.name))||b.tracks.length-a.tracks.length);
 if(!results.length)return '';
 const tile=([id,p])=>'<button class="artistMatch" '+attr('artist',id)+'>'+art({art:p.source.portrait})+'<span><b>'+esc(p.name)+'</b><small>Artist · '+count(p.tracks.length)+'</small></span>'+icon('right',18)+'</button>';
 return section('Artists')+results.slice(0,3).map(tile).join('')+(results.length>3?'<details class="otherArtists"><summary>More artists ('+(results.length-3)+')</summary>'+results.slice(3).map(tile).join('')+'</details>':'')
}
let artistFilter='',artistSort='name',artistLimit=48;
function artistBrowser(){
 return '<div class="artistFilters"><input type="search" aria-label="Search artists" placeholder="Search artists" id="artistInput" value="'+esc(artistFilter)+'"><button data-act="clearArtist" aria-label="Clear artist search">×</button><select id="artistSort" aria-label="Sort artists">'+[['name','A–Z'],['reverse','Z–A'],['tracks','Most songs'],['albums','Most albums']].map(([k,t])=>'<option value="'+k+'" '+(k===artistSort?'selected':'')+'>'+t+'</option>').join('')+'</select></div><div id="artistResults" aria-live="polite">'+artistResults()+'</div>'
}
function artistResults(){return group('artist',artistFilter)||empty('artists','No artists found','Try another spelling.')}
function group(key,q=''){
 const groups=new Map();
 if(key==='artist'){
  for(const [id,person] of artistIndex().links){
   if(q&&!SonaIntelligence.matches(person.name,q,person.tracks.flatMap(t=>t.aliases||[])))continue;
   const first={...person.source,artist:person.name};
   groups.set(id,[first,...person.tracks.slice(1)])
  }
 }else for(const s of songs()){
  if(key==='album'&&!s.albumId)continue;
  if(!s[key]?.toLowerCase().includes(q))continue;
  const id=entityKey(s,key);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(s);
 }
 if(!groups.size)return '';
 const grid=entries=>'<div class="grid">'+entries.map(([id,ss])=>{
  const s=ss[0],artist=key==='artist';
  return card({...s,art:artist?s.portrait:s.art,name:s[key]},key,id,artist?count(ss.length):[...new Set(ss.map(x=>x.artist))].join(', '));
 }).join('')+'</div>';
 let entries=[...groups].sort((a,b)=>a[1][0][key].localeCompare(b[1][0][key]));
 if(page==='artists'){
  const size=id=>new Set(artistIndex().links.get(id).tracks.filter(t=>t.releaseType==='album').map(t=>t.albumId).filter(Boolean)).size;
  if(artistSort==='reverse')entries.reverse();
  if(artistSort==='tracks')entries.sort((a,b)=>b[1].length-a[1].length);
  if(artistSort==='albums')entries.sort((a,b)=>size(b[0])-size(a[0]));
  entries.sort((a,b)=>Number(follows(b[0]))-Number(follows(a[0])));
  return grid(entries.slice(0,artistLimit))+(entries.length>artistLimit?pill('moreArtists','plus','Show more'):'')
 }
 if(page==='artists'&&entries.some(([id])=>follows(id))){
  const rest=entries.filter(([id])=>!follows(id));
  return section('Following')+grid(entries.filter(([id])=>follows(id)))+(rest.length?section('Other artists')+grid(rest):'');
 }
 return grid(entries)
}
function importEntries(l){
 return l.entries.map(e=>get(e.id)?row(get(e.id),e.pos):'<div class="selectRow">'+textBlock({name:e.title},e.status)+btn('removeEntry','x','Remove pending track',e.pos)+'</div>').join('')+pill('removeImport','trash','Remove imported playlist',l.id)
}
let musicStatus='loading';
globalThis.genreUpdated=()=>{if(page==='shared'&&!detail&&!panel&&!document.querySelector('dialog[open]')&&!document.activeElement?.closest('.genreGrid'))render()};
function collection(view=page){
 const page=view;
 let a=songs(),pre='',post='',l,showSort=false;
 if(page==='shared'){
 const map=sonaGenres.groups([...shared,...local]);
 const notice=musicStatus==='ready'?'':'<p role="status">'+(musicStatus==='loading'?'Loading music…':'Catalogue unavailable. Showing saved music. Retrying automatically.')+'</p>';
 if(!detail&&map.get('All Songs').length){visible=map.get('All Songs');return notice+(globalThis.genreJobs?.notice([...shared,...local])||'')+sonaGenres.grid(map)+'<p>Genre metadata from iTunes Search and <a href="https://musicbrainz.org/" target="_blank" rel="noopener noreferrer">MusicBrainz</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/">CC BY-NC-SA</a></p>'+videoStrip()}
 a=map.get(detail)||[];
 if(detail){context=detail;$('h1').textContent=detail}
 if(!a.length&&musicStatus!=='ready')return notice+pill('nav','downloads','Downloads','downloads');
 if(detail&&!a.length)return empty('songs','No matching songs','Choose another genre.',pill('nav','shared','Browse genres','shared'));
 if(!a.length)return empty('songs','Sona Music','Published songs will appear here.',owner?'<a class="pill accent" href="/admin">Manage music</a>':'');
 }
 if(page==='favorites')a=valid(p.fav);
 if(page==='recent')a=valid(p.history);
 if(page==='picks')a=picks();
 if(page==='artist'||page==='album'){
  if(page==='artist'){
   const index=artistIndex(),person=index.links.get(index.resolve(detail));
   a=person?.tracks||[];context=person?.name||''
  }else a=a.filter(s=>entityKey(s,page)===detail);
  if(page==='album')a.sort((x,y)=>(x.trackNo||Infinity)-(y.trackNo||Infinity));
  if(a.length&&page==='album')context=a[0][page];
 }
 if(page==='playlist'){l=list(detail);if(!l)return playlistGrid(lists());a=valid(l.ids)}
 if(page==='songs'){
 showSort=true;
 if(p.sort==='name'||p.sort==='artist')a.sort((x,y)=>x[p.sort].localeCompare(y[p.sort]));
 if(p.sort==='plays')a.sort((x,y)=>(p.count[y.id]||0)-(p.count[x.id]||0));
 }
 if(page==='search'){
 const q=searchText.trim().toLowerCase();
 if(!q){a=valid(p.history);return a.length?section('Recently Played','recent')+a.map((s,i)=>row(s,i)).join(''):empty('search','Search your library','Find a song, artist, album or playlist.')}
 a=a.filter(s=>[s.name,s.artist,s.album].some(x=>x.toLowerCase().includes(q))||credits(s.artist).some(n=>artistKey(n).includes(artistKey(q))));
 const ls=lists().filter(l=>l.name.toLowerCase().includes(q)),ar=searchArtists(q),al=group('album',q);
 if(ls.length)post+=section('Playlists')+playlistGrid(ls);
 pre=ar;
 if(al)post+=section('Albums')+al;
 if(!a.length)return pre+post||empty('search','No matches','Can’t find your favourite song? Request it and we’ll try to bring it to Sona.');
 pre+=section('Songs');
 }
 visible=a;
 if(!a.length){
 if(l?.imported)return section(l.name)+importEntries(l);
 if(l?.readonly)return empty('playlists',l.name,'No available tracks.');
 if(l)return empty('playlists',l.name,'Add songs from your library.',pill('manage','plus','Add Songs',l.id,'accent')+btn('listmore','more','Playlist options',l.id));
 if(page==='recent')return empty('recent','No listening history yet','Songs you play will appear here.',pill('nav','songs','Browse Songs','songs'));
 if(page==='favorites')return empty('favorites','No favorites yet','Tap the heart on a song to save it here.',pill('nav','songs','Browse Songs','songs'));
 return empty('songs','No songs here','Choose music from your device.',importBtn())
 }
 const tools=`<div class="actions">${l||page==='album'?btn('plus2','songs','Download all','batch|all','round'):''}${pill('all','play','Play','','accent')}${pill('random','shuffle','Shuffle')}${l&&!l.readonly&&!l.mix?btn('manage','plus','Add or remove songs',l.id,'round'):''}${l?btn('listmore','more','Playlist options',l.id,'round'):''}</div>`;
 if(page!=='search'){
 if(page==='artist')return profile(a,tools);
 if(l||page==='album')pre=`<section class="detail ${page}">${art(l?listArt(l):a[0])}<div><h2>${esc(context)}</h2><p>${lengthText(a)}</p>${tools}</div></section>`;
 else pre=`<div class="listhead">${tools}${showSort?`<select id="sort" aria-label="Sort music">${Object.entries({recent:'Recently added',name:'Song title',artist:'Artist',plays:'Most played'}).map(([k,n])=>`<option value="${k}" ${k===p.sort?'selected':''}>${n}</option>`).join('')}</select>`:`<small>${lengthText(a)}</small>`}</div>`;
 }
 if(l?.imported)return pre+importEntries(l);
 return pre+`<div class="tracks">${a.map((s,i)=>row(s,i)).join('')}</div>`+post
}
function render(){
 if(!window.sonaAppearance) document.documentElement.dataset.theme=p.theme;
 const sub=['playlist','artist','album'].includes(page);
 context=page==='playlist'?list(detail)?.name||'Playlist':sub?detail:titles[page];
 $('#top').classList.toggle('finding',page==='search');$('#top').classList.toggle('isHome',page==='home');
 $('#heading button').hidden=page==='home';$('h1').textContent=titles[page]||'Library';
 $('#searchBox kbd').hidden=!!searchText;navigation();
 visible=songs();let html;
 switch(page){
 case 'home':html=home();break;
 case 'downloads':html=downloadsPage();break;
 case 'library':html=window.sonaLibrary.render();break;
 case 'playlists':html=`<div class="listhead">${spotifyBtn()} ${newBtn()}</div>`+playlistGrid(lists());break;
 case 'artists':html=artistBrowser();break;
 case 'albums':html=group(page.slice(0,-1))||empty(page,'No music yet','Start by importing your music.',importBtn());break;
 default:html=(page==='search'?requestButtons():'')+collection()
 }
 $('#view').innerHTML=html;sync();globalThis.sonaDiscovery?.mount();globalThis.mobileSona?.mount();globalThis.sonaLibrary?.mount()
}
function go(to,id='',push=true){
 if(push&&!(to===page&&detail===id))trail.push([page,detail,searchText,$('#main').scrollTop]);
 if(to!=='search')searchText='';
 if(to!=='search')$('#search').blur();
 $('#search').value=searchText;page=to;detail=id;$('#main').scrollTop=0;
 closeMenu();closePanel();collapse();render();
 if(to==='search')$('#search').focus()
}
function back(){
 const [v,id,q,y]=trail.pop()||['home','','',0];searchText=q;
 go(v==='playlist'&&!list(id)?'playlists':v,id,false);$('#main').scrollTop=y
}

const range=(act,val,max=100,min=0,step=1,name=act,extra='')=>`<input type="range" aria-label="${esc(name)}" data-input="${act}" value="${val}" max="${max}" min="${min}" step="${step}" style="--pct:${(val-min)*100/(max-min)}%" ${extra}>`;
const timeline=()=>`<div class="timeline"><span class="elapsed">0:00</span>${range('seek',0,1000,0,1,'Playback position')}<span class="duration">0:00</span></div>`;
const transport=()=>`<div class="transport">${btn('shuffle','shuffle','Shuffle')+btn('prev','prev','Previous song','','',23)+btn('toggle','play','Play','','playbtn',22)+btn('next','next','Next song','','',23)+btn('repeat','repeat','Repeat')}</div>`;
const utility=()=>btn('lyrics','lyrics','Lyrics')+btn('eq','eq','Equalizer')+btn('queue','queue','Queue');
function redrawTrack(){
 const s=now();
 $('#dock').innerHTML=`<div class="dockInfo"><button class="track" ${attr(s?'expand':'import')}>${art(s)}${textBlock(s||{name:'Choose music',artist:'Import songs'})}</button>${s?heart(s.id):''}</div>
 <div class="middle">${transport()+timeline()}</div>
 <div class="utilities">${utility()}<div class="vol">${btn('mute','volume','Mute')+range('volume',p.volume*100,100,0,1,'Volume')}</div>${btn('expand','expand','Now playing')}</div>`;
 tintPlayer(s);
 if(!$('#expanded').hidden)expand();
 if(['queue','lyrics'].includes(panel))showPanel(panel);
 sync();paintTime(player.audio.currentTime,player.duration())
}
function sync(){
 const s=now(),on=s&&!player.audio.paused;
 document.title=on?s.name+' · '+s.artist+' — Sona':'Sona · Personal music player';
 all('[data-act="toggle"]').forEach(b=>{b.innerHTML=icon(on?'pause':'play',23);b.title=on?'Pause':'Play';b.setAttribute('aria-label',b.title)});
 all('[data-act="shuffle"]').forEach(b=>{b.classList.toggle('on',p.shuffle);b.setAttribute('aria-pressed',p.shuffle)});
 all('[data-act="repeat"]').forEach(b=>{b.classList.toggle('on',!!p.repeat);b.classList.toggle('one',p.repeat===2);b.title=['Repeat off','Repeat all','Repeat one'][p.repeat];b.setAttribute('aria-label',b.title)});
 all('[data-song]').forEach(el=>{
 const active=el.dataset.song===s?.id;
 el.classList.toggle('playing',active&&on);
 const hover=el.querySelector('.hoverplay');
 if(hover)hover.innerHTML=icon(on&&active?'pause':'play',19)
 });
 all('[data-act="heart"]').forEach(b=>{
 const f=fav(b.dataset.val);b.classList.toggle('on',f);b.setAttribute('aria-pressed',f);b.innerHTML=icon('favorites',20,f);b.title=f?'Remove from favorites':'Add to favorites'
 });
 volumeUI()
}
function volumeUI(){
 all('[data-act="mute"]').forEach(b=>{b.innerHTML=icon(p.volume?'volume':'mute');b.title=p.volume?'Mute':'Unmute';b.setAttribute('aria-label',b.title)});
 all('[data-input="volume"]').forEach(b=>{b.value=p.volume*100;b.style.setProperty('--pct',p.volume*100+'%')})
}
function paintTime(t,d){
 if(!$('#expanded').hidden)paintPeek(t);
 const f=d?t/d:0;
 $('#dock').style.setProperty('--played',f*360+'deg');
 all('.elapsed').forEach(e=>e.textContent=time(t));all('.duration').forEach(e=>e.textContent=time(d));
 all('[data-input="seek"]').forEach(e=>{e.value=f*1000;e.style.setProperty('--pct',f*100+'%');e.setAttribute('aria-valuetext',time(t)+' of '+time(d))});
 if(panel==='lyrics'){
 const ls=timedNodes,i=activeTimestamp(ls,t);
 ls[i]?.querySelectorAll('[data-word]').forEach(w=>w.classList.toggle('sung',+w.dataset.word<=t));
 if(i!==lyricIndex){ls[lyricIndex]?.classList.remove('current');lyricIndex=i;ls[i]?.classList.add('current');ls[i]?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
 }
}
function expand(){
 const s=now();if(!s){collapse();return choose()}
 const el=$('#expanded');if(el.hidden)el.scrollTop=0;el.hidden=false;peekLines=[];
 el.innerHTML=`<div class="blur">${art(s)}</div><div class="full">
 <div class="fullhead">${btn('collapse','down','Minimize','','',26)}${s.video?pill('watch','play','Switch to video',s.id):'<b>'+esc(p.context)+'</b>'}${btn('more','more','Song options',s.id,'',24)}</div>
 ${art(s,'bigcover')}
 <div class="fullInfo">${textBlock(s)}${heart(s.id)}</div>${timeline()+transport()}
 <div class="fullTools">${utility()+btn('shareSong','share','Share song')+btn('settings','moon','Sleep timer')}</div>
 <section id="lyricPeek"><header><strong>Lyrics</strong>${btn('shareLines','share','Share lyrics')+btn('lyrics','expand','Full lyrics')}</header>
 <button id="peekText" data-act="lyrics" aria-label="Open full lyrics">Open lyrics</button></section>
 </div>`;
 updatePeek(s);
 sync();paintTime(player.audio.currentTime,player.duration())
}
function collapse(){$('#expanded').hidden=true;$('#expanded').innerHTML=''}
function closePanel(){timedNodes=[];panel='';$('#panel').hidden=$('#shade').hidden=true;$('#panel').innerHTML=''}
function refreshQueue(){if(panel==='queue')showPanel('queue')}
function queueHTML(){
 const q=valid(p.queue);
 if(!q.length)return empty('queue','Your queue is empty');
 return `<div class="queueRows">${q.map((s,i)=>`${i===p.pos?'<div class="label">Now playing</div>':i===p.pos+1?'<div class="label">Up next</div>':i===0?'<div class="label">Played</div>':''}
 <div draggable="true" data-position="${i}" class="row qrow ${i===p.pos?'active':''}"><button class="rowSong" ${attr('jump',i)}>${art(s)}${textBlock(s)}</button>
 ${i>p.pos+1?btn('raise','up','Move up',i,'',17):''}${i>p.pos&&i<q.length-1?btn('lower','down','Move down',i,'',17):''}${i!==p.pos?btn('qremove','x','Remove from queue',i,'',17):btn('toggle','play','Play')}</div>`).join('')}</div>`
}
let lyricIndex=-2,timedNodes=[];
function activeTimestamp(nodes,t){
 let left=0,right=nodes.length;
 while(left<right){const mid=(left+right)>>1;if(+nodes[mid].dataset.val<=t)left=mid+1;else right=mid}
 return left-1
}
const publicText=new Map();
function applyLyrics(id,data){
 publicText.set(id,data);
 const track=get(id);if(track)track.lyricVersion=data.version;
 if(now()?.id===id)updatePeek(now());
 if(panel==='lyrics'&&now()?.id===id)showPanel('lyrics')
}
const fetchedLyrics=new Map(),lyricStatus=new Map(),autoLookups=new Map();
window.sonaPrepareLyrics=async function(s,force=false){
 if(!s||(!force&&(s.lyrics||p.lyrics[s.id]||publicText.get(s.id)?.lyrics||fetchedLyrics.has(s.id))))return;
 if(!force&&autoLookups.get(s.id)>Date.now())return;
 autoLookups.set(s.id,Date.now()+300000);
 if(!force&&s.lyricVersion){
  try{
   const shared=await window.sharedLyrics.read(s.id);
   if(shared.lyrics){applyLyrics(s.id,shared);return}
  }catch{}
 }
 lyricStatus.set(s.id,'Looking up lyrics…');
 const result=await window.sonaLyrics.prepare(s,force);
 if(result){fetchedLyrics.set(s.id,result);lyricStatus.delete(s.id);if(force&&(s.lyrics||p.lyrics[s.id]))lyricStatus.set(s.id,'Online lyrics found. Your saved lyrics take priority.')}
 else lyricStatus.set(s.id,window.sonaLyrics.error(s)||'No matching lyrics found.');
 if(now()?.id===s.id)updatePeek(s);
 if(panel==='lyrics'&&now()?.id===s.id)showPanel('lyrics')
};
function lyricsHTML(){
 const s=now();if(!s)return empty('lyrics','Choose a song first');
 const published=s.shared&&publicText.get(s.id);
 const pending=s.lyricVersion&&published?.version!==s.lyricVersion;
 const txt=published?.lyrics||p.lyrics[s.id]||s.lyrics||fetchedLyrics.get(s.id)||'',timed=[];
 const offset=Number(txt.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
 for(const line of txt.split(/\r?\n/)){
 const re=/\[(\d+):(\d+(?:\.\d+)?)\]/g,content=line.replace(re,'').trim();
 for(const match of line.matchAll(re))if(content)timed.push([Math.max(0,Number(match[1])*60+Number(match[2])-offset),content]);
 }
 lyricIndex=-2;
 return `<div class="panelSong">${art(s)}${textBlock(s)}${s.shared&&published?.lyrics&&!owner?'':btn('editLyrics','edit',s.shared&&owner?'Edit shared lyrics':'Edit personal lyrics',s.id)}</div>`+
 (pending?'<p role="status" data-loading-lyrics>Loading shared lyrics…</p>':published?.lyrics?'<p>Shared lyrics</p>':(s.shared&&owner&&p.lyrics[s.id]?pill('editLyrics','lyrics','Publish device lyrics',s.id,'accent'):'')+
 pill('fetchLyrics','lyrics','Fetch online lyrics',s.id)+(lyricStatus.has(s.id)?'<p role="status">'+esc(lyricStatus.get(s.id))+'</p>':''))+
 (txt?pill('plus2','lyrics','Text size','font')+pill('plus2','favorites','Save current line','line'):'')+
 (pending?'':timed.length?timed.sort((a,b)=>a[0]-b[0]).map(([t,l])=>`<button class="lyr" ${attr('line',t)}>${esc(l).replace(/&lt;(\d+):(\d+(?:\.\d+)?)&gt;([^&]*)/g,(_,m,x,w)=>'<span data-word="'+(Number(m)*60+Number(x)-offset)+'">'+w+'</span>')}</button>`).join(''):txt?`<div class="lyr current">${esc(txt)}</div>`:empty('lyrics','No lyrics yet','Add plain text or a timed LRC file.',pill('editLyrics','plus','Add Lyrics',s.id)+(s.shared?pill('requestText','lyrics','Request Lyrics',s.id):'')))
}
const preset={Flat:[0,0,0,0,0],'Bass boost':[6,3,0,0,1],Vocal:[-2,1,4,2,-1],Bright:[0,-1,0,3,5],Rock:[4,2,-1,2,4]};
function eqHTML(){
 return `<div class="options">${Object.keys(preset).map(n=>pill('preset','',n,n,preset[n].join()===p.eq.join()?'accent':'')).join('')}</div>
 ${['80 Hz','250 Hz','1 kHz','4 kHz','12 kHz'].map((n,i)=>`<label class="band"><span>${n}</span>${range('band',p.eq[i],10,-10,1,n,'data-i="'+i+'"')}<output>${p.eq[i]} dB</output></label>`).join('')}
 <div class="label">Crossfade</div><label class="band fade">${range('fade',p.fade,10,0,1,'Crossfade seconds')}<output>${p.fade?p.fade+' s':'Off'}</output></label>
 <p>Overlap the end of one song with the start of the next.</p>`
}
function settingsHTML(){
 return plus.buttons()+requestButtons()+`<button class="setting" data-act="privacy">Share playback statistics<span>${tracking()?'On':'Off'}</span></button>${owner?'<a class="setting accountLink" href="/admin">Manage music <span>Admin library</span></a>':''}<div id="deviceAccountLinks">${window.sonaAppearance?.accountLinks()||'<p role="status">Checking sign-in…</p>'}</div><button class="setting" data-act="rename">Display name<span>${esc(p.name)}${icon('edit',17)}</span></button>
 ${window.sonaAppearance?.canEdit()?`<button class="setting" data-act="appearance">Appearance<span>Theme & layout${icon("right",17)}</span></button>`:''}

 <button class="setting" data-act="eq">Equalizer & crossfade${icon('right')}</button>
 <div class="label">Sleep timer</div><div class="options">${[15,30,60,-1,0].map(m=>pill('timer','',m===0?'Off':m===-1?'End of song':m+' min',m)).join('')}</div><p id="timerText"></p>
 <div class="label">On this device</div>
 <b>${count(local.length)} imported · ${(local.reduce((n,s)=>n+s.file.size,0)/1048576).toFixed(1)} MB</b>
 <p>Local audio stays in this browser. Use Cloud library to sync playlists of published songs. Clearing site data removes these copies. Keep your original files.</p>
 ${importBtn()}
 <div class="label">Discovery</div><button class="setting" type="button" data-discovery="settings">Personalized recommendations and privacy</button><div class="label">Home screen</div>${installPrompt?pill('install','plus','Install Sona'):'<p>Open Sona in Chrome on Android or Safari on iPhone. Use the browser menu or Share menu and select Add to Home Screen if available.</p>'}
 <p class="keys">Space plays or pauses. Use the left and right keys to seek, and / to search.</p>`
}
function refreshTimer(){
 if($('#timerText'))$('#timerText').textContent=player.sleep===-1?'Stops after this track':player.sleep>0?'Stops at '+new Date(player.sleep).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Timer off'
}
function showPanel(which){
 panel=which;const el=$('#panel'),names={lyrics:'Lyrics',queue:'Queue',eq:'Equalizer',settings:'Settings'};
 el.dataset.view=which;
 el.innerHTML=`<header><h2>${names[which]}</h2>${which==='lyrics'&&now()?btn('shareLines','share','Share lyrics'):''}${btn('closepanel','x','Close')}</header><div class="panelBody">${({queue:queueHTML,lyrics:lyricsHTML,eq:eqHTML,settings:settingsHTML})[which]()}</div>`;
 timedNodes=which==='lyrics'?all('.lyr[data-val]'):[];
 if(which==='lyrics'&&now())el.insertAdjacentHTML('beforeend','<div class="lyricsControls">'+timeline()+transport()+'</div>');
 el.hidden=$('#shade').hidden=false;el.setAttribute('aria-label',names[which]);el.focus({preventScroll:true});el.scrollTop=0;
 refreshTimer();sync();paintTime(player.audio.currentTime,player.duration());
 if(which==='settings')window.sonaDevice?.refresh();
 if(which==='lyrics'&&now()){
  const s=now();
  if(s.shared&&publicText.get(s.id)?.version!==s.lyricVersion){
   window.sharedLyrics.read(s.id).then(data=>{if(get(s.id)===s)applyLyrics(s.id,data)}).catch(()=>{
    if(now()===s&&panel==='lyrics'&&$('[data-loading-lyrics]')){
     publicText.set(s.id,{version:s.lyricVersion,lyrics:''});
     lyricStatus.set(s.id,'Shared lyrics unavailable. Reopen Lyrics to retry.');showPanel('lyrics');publicText.delete(s.id)
    }
   })
  }
  if(!s.lyricVersion&&!autoLookups.has(s.id))window.sonaPrepareLyrics(s);
  window.sonaLyrics.cached(s).then(v=>{if(v&&!fetchedLyrics.has(s.id)){fetchedLyrics.set(s.id,v);if(panel==='lyrics'&&now()?.id===s.id)showPanel('lyrics')}})
 }
 if(which==='queue')el.querySelector('.qrow.active')?.scrollIntoView({block:'center'})
}
function menuItem(a,i,t,v,cls=''){return `<button class="${cls}" ${attr(a,v)}>${icon(i,18)}${esc(t)}</button>`}
document.addEventListener('keydown',e=>{if(e.key!=='Tab'||$('#menu').hidden)return;const a=[...$('#menu').querySelectorAll('button:not(:disabled)')];const first=a[0],last=a.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}});
addEventListener('popstate',()=>{if(!$('#menu').hidden)closeMenu()});
function pop(b,html){
 const el=$('#menu'),r=b.getBoundingClientRect();
 menuTrigger=b;el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Song options');
 el.innerHTML='<button data-act="closemenu" aria-label="Close song options">Close</button>'+html;el.hidden=$('#shield').hidden=false;
 el.style.left=Math.max(12,Math.min(innerWidth-el.offsetWidth-12,r.right-el.offsetWidth))+'px';
 el.style.top=Math.max(12,Math.min(innerHeight-el.offsetHeight-12,r.bottom+4))+'px';
 el.querySelector('button')?.focus({preventScroll:true})
}
function songOptions(b,id){
 const s=get(id);if(!s)return;
 pop(b,menuItem('shareSong','share','Share song',id)+menuItem('plus2','wave','Song radio','radio|'+id)+menuItem('plus2','x','Hide from mixes','hide|'+id)+(s.video?menuItem('watch','play','Watch video',id):'')+menuItem('heart','favorites',fav(id)?'Remove from favorites':'Add to favorites',id)+menuItem('addto','plus','Add to playlist',id)+menuItem('soon','play','Play next',id)+menuItem('append','queue','Add to queue',id)+
 (s.shared&&s.lyricVersion&&!owner?'':menuItem('editLyrics','lyrics',s.shared&&owner?'Edit shared lyrics':'Add or edit personal lyrics',id))+(s.shared?menuItem(offlineIds.has(id)?'removeOffline':'saveOffline','songs',offlineIds.has(id)?'Remove download':'Download',id):'')+(!s.shared?menuItem('edit','edit','Edit song info',id):'')+
 (page==='playlist'&&!list(detail)?.readonly&&!list(detail)?.mix&&list(detail)?.ids.includes(id)?menuItem('unlist','x','Remove from playlist',id):'')+
 (!s.shared?menuItem('remove','trash','Remove from library',id,'danger'):'')+artistIndex().bySong.get(id).map(key=>menuItem('artist','artists',artistIndex().links.get(key).name,key)).join(''))
}
function modal(title,body,ok,handler){
 const el=$('#dialog');el.innerHTML=`<form><header><h2>${esc(title)}</h2>${btn('cancel','x','Close')}</header><div class="formBody">${body}</div>${ok?`<button class="pill accent submit" type="submit">${esc(ok)}</button>`:''}</form>`;
 const form=el.querySelector('form');all('#dialog button:not(.submit)').forEach(b=>b.type='button');
 form.onsubmit=async e=>{e.preventDefault();if(!handler)return;
 try{const done=await handler(new FormData(form));if(done!==false){el.close();save();render();redrawTrack()}}
 catch{const warning=document.createElement('p');warning.textContent='Could not save. Check available browser storage.';form.append(warning)}
 };
 if(!el.open)el.showModal();el.querySelector('input[type=text]')?.focus()
}
const field=(name,label,value='',max=100)=>`<label>${label}<input type="text" maxlength="${max}" required pattern=".*\\S.*" name="${name}" value="${esc(value)}"></label>`;
function newList(song){
 modal('New Playlist',field('name','Playlist name','',55),'Create',data=>{
 const l={name:data.get('name').trim(),id:crypto.randomUUID(),ids:song?[song]:[]};p.lists.unshift(l);
 if(song)toast('Added to '+l.name);else go('playlist',l.id)
 })
}
function manage(l){
 if(!songs().length)return choose();
 modal('Choose songs',songs().map(s=>`<label class="selectRow">${art(s)}${textBlock(s)}<input type="checkbox" name="ids" value="${s.id}" ${l.ids.includes(s.id)?'checked':''}></label>`).join(''),'Save',data=>{
 const add=data.getAll('ids');l.ids=[...new Set([...l.ids.filter(id=>!get(id)||add.includes(id)),...add])]
 })
}
function editLyrics(s,file=null){
 if(s.shared&&owner){
  return window.sharedLyrics.editor(s,p.lyrics[s.id]||fetchedLyrics.get(s.id)||'',data=>{
   applyLyrics(s.id,data);toast(data.lyrics?'Lyrics published for everyone.':'Shared lyrics removed.')
  },file)
 }
 modal(s.shared?'Personal lyrics · this device':'Lyrics',`<label>${esc(s.name)}<textarea name="lyrics" placeholder="Paste lyrics or timed lines like [00:12.50] …" maxlength="100000">${esc(s.lyrics||p.lyrics[s.id]||'')}</textarea></label><label>Or choose an LRC or TXT file<input type="file" name="lyricFile" accept=".lrc,.txt"></label>`,'Save',async data=>{
 const f=data.get('lyricFile'),lyrics=f?.size?(await f.slice(0,150000).text()):data.get('lyrics').trim();
 if(s.shared)p.lyrics[s.id]=lyrics;else await files.update(s,{lyrics});toast('Lyrics saved')
 })
}
function edit(s){
 modal('Song info',field('name','Title',s.name,250)+field('artist','Artist',s.artist,250)+field('album','Album',s.album,250)+'<label>New artwork<input type="file" accept="image/png,image/jpeg,image/webp" name="image"></label>','Save',async data=>{
 const change={name:data.get('name').trim(),artist:data.get('artist').trim(),album:data.get('album').trim()},f=data.get('image');
 if(f?.size&&/^image\/(jpeg|png|webp)$/.test(f.type))change.cover=f;
 await files.update(s,change);player.info()
 })
}

function choose(){$('#picker').click()}
async function addFiles(items){
 if(busy)return toast('An import is already running.');
 const fs=[...items],audio=fs.filter(f=>f.type.startsWith('audio/')||/\.(mp3|m4a|flac|wav|aac|ogg|opus|aiff?|webm|mp4|oga)$/i.test(f.name)),lrc=fs.filter(f=>/\.lrc$/i.test(f.name));
 if(!audio.length){
 if(lrc.length&&now()){if(now().shared&&owner)return editLyrics(now(),lrc[0]);editLyrics(now());$('#dialog textarea').value=await lrc[0].slice(0,150000).text();return}
 return toast('Select a playable audio file.')
 }
 busy=true;const msg=$('#progress');msg.hidden=false;
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
 const fresh=[];let duplicate=0,failed=0;
 try{
 for(const [i,f] of audio.entries()){
 msg.textContent='Importing '+(i+1)+' of '+audio.length+'…';
 if(local.some(s=>s.file.name===f.name&&s.file.size===f.size&&s.file.lastModified===f.lastModified)){duplicate++;continue}
 try{
 const lyr=lrc.find(l=>l.name.slice(0,-4).toLowerCase()===f.name.replace(/\.[^.]+$/,'').toLowerCase());
 const s=await files.add(f,lyr?await lyr.slice(0,150000).text():'');local.unshift(s);fresh.push(s)
 }catch{failed++}
 }
 if(fresh.length){
 const switchQueue=!now();
 if(switchQueue){p.queue=[];p.pos=0}
 rebuild();go('added')
 }
 if(fresh.some(s=>s.temporary))modal('Storage unavailable','<p>Some songs will only be available in this tab. Free up space or allow site storage, then import them again.</p>');
 else toast([fresh.length?count(fresh.length)+' imported':'',duplicate?duplicate+' already in your library':'',failed?failed+' unsupported or unreadable':''].filter(Boolean).join(' · '))
 }finally{busy=false;msg.hidden=true}
}
function onClick(e){
 const b=e.target.closest('[data-act]');if(!b)return;
 const a=b.dataset.act,v=b.dataset.val||'',s=get(v),l=list(v),i=+v;
 if(!$('#menu').hidden)closeMenu();
 switch(a){
 case 'plus2':plus.action(v);break;
 case 'clearArtist':artistFilter='';artistLimit=48;render();$('#artistInput').focus();break;
 case 'moreArtists':artistLimit+=48;$('#artistResults').innerHTML=artistResults();break;
 case 'follow':{
 const was=follows(v);
 p.followed=was?p.followed.filter(x=>artistIndex().resolve(x)!==v):[...(p.followed||[]),v];
 save();b.setAttribute('aria-pressed',String(!was));b.textContent=was?'Follow':'Following';
 toast(was?'Unfollowed':'Following on this device');break
 }
 case 'requestSong':songDesk.form(searchText);break;
 case 'myRequests':songDesk.openDesk();break;
 case 'removeImport':if(confirm('Remove this imported playlist?'))songDesk.remove(v);break;
 case 'removeEntry':songDesk.remove(detail,i);break;
 case 'shareSong':shareCard(s||now());break;
 case 'shareLines':shareCard(now(),true);break;
 case 'watch':watch(s);break;
 case 'listen':endMovie(true);break;
 case 'closeMovie':endMovie(false);break;
 case 'spotify':window.sonaSpotify.open();break;
 case 'genre':go('shared',v);break;
 case 'nav':go(v);break;
 case 'back':back();break;
 case 'artist':case 'album':case 'playlist':go(a,v);break;
 case 'import':choose();break;
 case 'expand':expand();break;
 case 'collapse':collapse();break;

 case 'mixplay':case 'mixshuffle':player.start(l?l.ids:ids(songs()),0,l?.name||'My Library',a==='mixshuffle');break;
 case 'song':{
 if(now()?.id===v){player.toggle();break}
 let arr=visible;
 if(page==='home'&&b.closest('.twocol'))arr=b.closest('.twocol').previousElementSibling.textContent.includes('Quick Picks')?picks():valid(p.history);
 if(page==='search'&&!searchText)arr=valid(p.history);
 if(page==='library'&&b.closest('#libraryRecent'))arr=valid(p.history);
 const q=ids(arr);if(q.includes(v))player.start(q,q.indexOf(v),b.closest('#libraryRecent')?'Recently Listened':page==='home'?'Library':context);else player.start([v]);break
 }
 case 'all':case 'random':player.start(ids(visible),0,context,a==='random');break;
 case 'prev':player.prev();break;
 case 'studioPlay':{const x=studioHome.sections[+v];if(x)player.start(x.ids.filter(id=>shared.some(t=>t.id===id)),0,x.title);break}
 case 'privacy':localStorage.setItem('sonaPrivate',tracking()?'1':'0');if(!tracking())localStorage.removeItem('sonaListener');b.textContent='Share playback statistics · '+(tracking()?'On':'Off');break;
 case 'next':player.next();break;
 case 'toggle':player.toggle();break;
 case 'shuffle':player.random();break;
 case 'repeat':p.repeat=(p.repeat+1)%3;save();sync();toast(['Repeat off','Repeat all','Repeat one'][p.repeat]);break;
 case 'mute':if(p.volume){muted=p.volume;p.volume=0}else p.volume=muted;player.adjust();volumeUI();save();break;
 case 'heart':p.fav=fav(v)?p.fav.filter(x=>x!==v):[v,...p.fav];save();if(page==='favorites')render();else sync();toast(fav(v)?'Added to favorites':'Removed from favorites');break;
 case 'more':songOptions(b,v);break;
 case 'line':player.seek(i);if(player.audio.paused)player.play();break;
 case 'jump':p.pos=i;player.load();break;
 case 'raise':case 'lower':case 'qremove':{
 const [id]=p.queue.splice(i,1);
 if(a==='qremove'){if(i<p.pos)p.pos--}else p.queue.splice(i+(a==='raise'?-1:1),0,id);
 p.natural=[...p.queue];save();refreshQueue();break
 }
 case 'soon':case 'append':p.queue.splice(a==='soon'?p.pos+1:p.queue.length,0,v);p.natural=[...p.queue];save();refreshQueue();toast(a==='soon'?'Playing next':'Added to queue');break;
 case 'settings':case 'lyrics':case 'queue':case 'eq':if(a==='lyrics'&&now()?.shared)publicText.delete(now().id);showPanel(a);break;
 case 'timer':player.timer(i);break;
 case 'appearance':closePanel();collapse();window.sonaAppearance.open();break;

 case 'preset':p.eq=[...preset[v]];player.fx();showPanel('eq');save();break;
 case 'install':if(installPrompt){installPrompt.prompt();installPrompt=null;closePanel()}break;
 case 'rename':modal('Display name',field('name','Your name',p.name,32),'Save',d=>{p.name=d.get('name').trim();showPanel('settings')});break;
 case 'closepanel':closePanel();break;
 case 'cancel':$('#dialog').close();break;
 case 'requestText':
 b.disabled=true;fetch('/api/music/lyric-studio',{method:'POST',headers:{'x-sona-edit':'1','Content-Type':'application/json'},body:JSON.stringify({op:'request',id:v})}).then(async r=>{if(!r.ok)throw Error((await r.json()).error);b.textContent='Requested';toast('Request sent to Lyrics Studio')}).catch(e=>{b.disabled=false;toast(e.message)});break;
 case 'fetchLyrics':lyricStatus.set(v,'Looking up lyrics…');showPanel('lyrics');window.sonaPrepareLyrics(s,true);break;
 case 'saveOffline':plus.action('single|'+v);break;
 case 'removeOffline':
 if(!pendingCopies.has(v)&&confirm('Remove this download from this device? The song will stay in your library.'))plus.action('remove|'+v);
 break;
 case 'editLyrics':editLyrics(s);break;
 case 'edit':edit(s);break;
 case 'new':newList(v);break;
 case 'manage':manage(l);break;
 case 'listmore':if(l.imported){pop(b,menuItem('removeImport','trash','Remove imported playlist',v));break}pop(b,l.readonly?(canEditHome&&l.admin?menuItem('editOfficial','edit','Edit published playlist',v)+menuItem('unpublishAdminList','x','Unpublish for everyone',v):'')+menuItem('copylist','add','Save a personal copy',v)+(l.remote||l.admin?menuItem('plus2','wave','Blend with favourites','blend|'+v)+menuItem('shareList','share','Share playlist',v):''):menuItem('togglePublic','share',l.public?'Make private':'Make public',v)+(canEditHome?menuItem('publishAdminList','check','Publish for everyone',v):'')+menuItem('shareList','share','Share playlist',v)+menuItem('copylist','add','Duplicate playlist',v)+(l.mix?'':menuItem('renameList','edit','Rename playlist',v)+menuItem('deleteList','trash','Delete playlist',v,'danger')));break;
 case 'togglePublic':if(l&&!l.readonly)plus.share(l,!!l.public);break;
 case 'editOfficial':if(l?.admin&&canEditHome)modal('Edit published playlist',field('name','Name',l.name,80)+shared.map(t=>'<label class="selectRow">'+textBlock(t)+'<input type="checkbox" name="ids" value="'+esc(t.id)+'" '+(l.ids.includes(t.id)?'checked':'')+'></label>').join(''),'Update for everyone',async f=>{
 const selected=f.getAll('ids'),ids=[...l.ids.filter(x=>selected.includes(x)),...selected.filter(x=>!l.ids.includes(x))],name=f.get('name').trim();
 const res=await fetch('/api/studio/playlists',{method:'POST',headers:{'content-type':'application/json','x-sona-edit':'1'},body:JSON.stringify({id:l.id,name,ids,published:true})});
 if(!res.ok){toast('Could not update playlist');return false}Object.assign(l,{name,ids});toast('Updated for everyone')
 });break;
 case 'publishAdminList':if(l&&!l.readonly&&owner){fetch('/api/studio/playlists',{method:'POST',headers:{'content-type':'application/json','x-sona-edit':'1'},body:JSON.stringify({id:l.adminId||l.id,name:l.name,ids:l.ids,published:true})}).then(r=>{if(!r.ok)throw Error();l.admin=true;l.public=true;l.readonly=true;l.adminId=l.id;save();render();toast('Playlist published for all users.')}).catch(()=>toast('Could not publish playlist.'));}break;
 case 'unpublishAdminList':if(l?.admin&&owner){fetch('/api/studio/playlists',{method:'POST',headers:{'content-type':'application/json','x-sona-edit':'1'},body:JSON.stringify({id:l.id,name:l.name,ids:l.ids,published:false})}).then(r=>{if(!r.ok)throw Error();Object.assign(l,{admin:false,public:false,readonly:false});save();render();toast('Unpublished. Saved a personal copy.')}).catch(()=>toast('Could not unpublish playlist.'));}break;
 case 'shareList':if(l.readonly&&!l.admin&&!l.remote)toast('Duplicate the playlist to create a new link.');else plus.share(l);break;
 case 'renameList':modal('Rename playlist',field('name','Name',l.name,55),'Save',d=>l.name=d.get('name').trim());break;
 case 'copylist':{const copy={id:crypto.randomUUID(),ids:[...l.ids],name:l.name+' Copy'};p.lists.unshift(copy);save();go('playlist',copy.id);break}
 case 'deleteList':if(l.link){toast('Make private before deleting.');break}modal('Delete playlist?',`<p>Delete “${esc(l.name)}”? Songs will stay in your library.</p>`,'Delete',()=>{p.lists=p.lists.filter(x=>x!==l);go('playlists','',false)});break;
 case 'addto':modal('Add to Playlist',pill('new','plus','New Playlist',v)+lists().filter(x=>!x.mix&&!x.readonly).map(x=>`<button class="selectRow" ${attr('addsong',x.id)} data-id="${v}">${art(listArt(x))}${textBlock(x,count(valid(x.ids).length))}${icon(x.ids.includes(v)?'check':'plus')}</button>`).join(''));break;
 case 'addsong':if(!l.ids.includes(b.dataset.id))l.ids.push(b.dataset.id);save();$('#dialog').close();render();toast('Saved to '+l.name);break;
 case 'unlist':list(detail).ids=list(detail).ids.filter(x=>x!==v);save();render();break;
 case 'remove':modal('Remove from library?',`<p>This removes “${esc(s.name)}” from Sona and your playlists. Your original file stays on your device.</p>`,'Remove',async()=>{
 await files.remove(s);local=local.filter(x=>x!==s);p.fav=p.fav.filter(x=>x!==v);p.history=p.history.filter(x=>x!==v);p.lists.forEach(x=>x.ids=x.ids.filter(id=>id!==v));delete p.count[v];rebuild()
 });break
 }
}
function init(){
 let drag;
 document.addEventListener('dragstart',e=>{drag=e.target.closest('.qrow')?.dataset.position});
 document.addEventListener('dragover',e=>{if(drag!=null&&e.target.closest('.qrow'))e.preventDefault()});
 document.addEventListener('dragend',()=>drag=null);
 document.addEventListener('drop',e=>{
  const target=e.target.closest('.qrow');
  if(!target||drag==null)return;
  e.preventDefault();
  const arr=p.queue.map((id,i)=>({id,i}));
  arr.splice(+target.dataset.position,0,arr.splice(+drag,1)[0]);
  p.pos=arr.findIndex(x=>x.i===p.pos);p.queue=ids(arr);p.natural=p.queue.slice();drag=null;save();refreshQueue()
 });
 let searchWait;
 document.addEventListener('input',e=>{
  if(!['artistInput','artistSort'].includes(e.target.id))return;
  artistFilter=$('#artistInput').value;artistSort=$('#artistSort').value;artistLimit=48;
  clearTimeout(searchWait);$('#artistResults').setAttribute('aria-busy','true');
  searchWait=setTimeout(()=>{const node=$('#artistResults');if(node){node.innerHTML=artistResults();node.removeAttribute('aria-busy')}},130)
 });
 all('.brand').forEach(b=>b.innerHTML=`<button data-act="nav" data-val="home">${brandMark(32)}Sona</button>`);
 $('#heading button').innerHTML=icon('left',22);
 $('#searchBox').insertAdjacentHTML('afterbegin',icon('search',18));
 $('#import').innerHTML=icon('plus',19)+'<span>Import Music</span>';$('#import').title='Import Music';
 $('#mobset').innerHTML=icon('settings',22);
 $('#search').oninput=e=>{searchText=e.target.value;if(page!=='search')go('search');else{$('#main').scrollTop=0;render()}};
 $('#search').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(page==='search')back();else e.target.blur()}};
 $('#picker').onchange=e=>{addFiles(e.target.files);e.target.value=''};
 document.addEventListener('click',onClick);
 document.addEventListener('input',e=>{
 const b=e.target,a=b.dataset.input,n=+b.value;if(!a)return;
 b.style.setProperty('--pct',(n-Number(b.min))*100/(b.max-b.min)+'%');
 if(a==='seek')player.seek(player.duration()*n/1000);
 if(a==='volume'){p.volume=n/100;player.adjust();volumeUI()}
 if(a==='band'){p.eq[+b.dataset.i]=n;b.nextElementSibling.textContent=n+' dB';player.fx();all('[data-act="preset"]').forEach(x=>x.classList.remove('accent'))}
 if(a==='fade'){p.fade=n;b.nextElementSibling.textContent=n?n+' s':'Off';player.fx()}
 save()
 });
 document.addEventListener('change',e=>{if(e.target.id==='sort'){p.sort=e.target.value;save();render()}});
 document.addEventListener('keydown',e=>{
 if($('#shareCard').open||$('.sharedEditor')||$('#cinema').open||$('#spotify')?.open||$('#dialog').open||$('#appearance').open)return;
 if(e.key==='Escape'){if(!$('#menu').hidden)closeMenu();else if(panel)closePanel();else if(!$('#expanded').hidden)collapse();else if(page!=='home')back();return}
 if(e.target.matches('input,textarea,select')||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='/'&&!panel){e.preventDefault();go('search')}
 if(e.key===' '&&!e.target.closest('button')){e.preventDefault();player.toggle()}
 if(e.key==='ArrowRight')player.seek(player.audio.currentTime+10);
 if(e.key==='ArrowLeft')player.seek(player.audio.currentTime-10)
 });
 document.addEventListener('dragover',e=>{if(!$('#appearance').open&&e.dataTransfer.types.includes('Files')){e.preventDefault();$('#drop').hidden=false}});
 document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('#drop').hidden=true});
 document.addEventListener('drop',e=>{e.preventDefault();$('#drop').hidden=true;if(!$('#appearance').open&&e.dataTransfer.files.length)addFiles(e.dataTransfer.files)});
 let start,topAtStart;
 document.addEventListener('touchstart',e=>{start=e.touches[0];topAtStart=$('#expanded').scrollTop}, {passive:true});
 document.addEventListener('touchend',e=>{
 if(!start)return;const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;

 if(e.target.closest('#panel[data-view=lyrics] header')&&dy>65&&dy>Math.abs(dx))closePanel();
 const track=e.target.closest('.tracks .row[data-song]');
 if(track&&dx>85&&dx>Math.abs(dy)*2){p.queue.push(track.dataset.song);p.natural=p.queue.slice();save();toast('Added to queue')}
 if(e.target.closest('.bigcover')){if(topAtStart<=0&&dy>80&&dy>Math.abs(dx))collapse();else if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy))dx<0?player.next():player.prev()}
 },{passive:true});
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
 addEventListener('resize',closeMenu);
 async function syncMusic(){
  const previous=musicStatus;
  try{
   const r=await fetch('/api/music',{cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error();
   const data=await r.json();
   data.songs=[...data.songs,...offlineTracks.filter(s=>!data.songs.some(t=>t.id===s.id))];
   musicStatus='ready';
   const revised=previous!==musicStatus||JSON.stringify(studioHome)!==JSON.stringify(data.studio||{});studioHome=data.studio||{};
   const changed=revised||canEditHome!==!!data.canEditHome||owner!==data.admin||JSON.stringify(shared)!==JSON.stringify(data.songs)||JSON.stringify(p.lists.filter(x=>x.admin))!==JSON.stringify(data.playlists||[]);
   canEditHome=!!data.canEditHome;owner=data.admin;shared=data.songs;applyAdminPlaylists(data.playlists);return changed
  }catch{
   musicStatus='error';
   if(page==='shared'&&previous!==musicStatus)render();
   // A temporary refresh failure must not remove the playing track or queue.
   const missing=offlineTracks.filter(t=>!shared.some(s=>s.id===t.id));
   if(missing.length){shared=[...shared,...missing];return true}
   return false
  }
 }
 const restoredCopies=window.sonaLyrics.offlineList().then(rows=>{
  offlineTracks=rows;offlineIds=new Set(rows.map(t=>t.id))
 }).catch(()=>{});
 Promise.all([files.init().then(a=>{local=a}).catch(()=>toast('Local storage is unavailable. Imports will last for this session.')),restoredCopies.then(syncMusic)]).finally(()=>{
  const id=new URLSearchParams(location.search).get('track');
  if(id&&shared.some(t=>t.id===id)){
   p.queue=shared.map(t=>t.id);p.pos=p.queue.indexOf(id);p.natural=[...p.queue];p.context='Shared song';p.elapsed=0;
   rebuild();player.load(false);expand();
   history.replaceState(null,'',location.pathname)
  }else{rebuild();if(id)toast('Shared song unavailable.');else openSharedPlaylist()}
 });
 const refreshMusic=async()=>{if(!document.hidden&&await syncMusic())rebuild()};
 document.addEventListener('visibilitychange',refreshMusic);
 window.addEventListener('online',refreshMusic);
 window.addEventListener('pageshow',e=>{if(e.persisted)refreshMusic()});
 setInterval(refreshMusic,60000);
 globalThis.genreJobs?.start(()=>shared,()=>{if(page==='shared'&&!detail&&!panel&&!document.querySelector('dialog[open]')&&!document.activeElement?.closest('.genreGrid'))render()});
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
}
init();
