'use strict';
const $=q=>document.querySelector(q),all=q=>[...document.querySelectorAll(q)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const builtins=[
 ['Afterglow','Niko Vale','Night Lines',123],['Tidal','Isla June','Saltwater',115],['Daybreak','Luca Sol','Open Fields',120],['Static Bloom','Mira Grey','Static Bloom',123],['In Motion','Nova Park','Velocity',127],
 ['Satellite','Atlas North','In Orbit',113],['Aurora','Niko Vale','Night Lines',119],['Sundaze','Luca Sol','Open Fields',117],['Low Light','Isla June','Saltwater',120]
].map(([name,artist,album,duration],i)=>({id:String(i+1),name,artist,album,duration,art:'art/'+(i+1)+'.webp',source:'music/'+(i+1)+'.mp3',demo:true}));
let shared=[],owner=false,local=[],catalog=new Map(),page='home',detail='',trail=[],slide=0,panel='',visible=[],context='',searchText='',busy=false,timerId,muted=.8,installPrompt;
const titles={shared:'Sona Music',home:'Home',recent:'Recently Played',favorites:'Favorites',library:'Library',songs:'Songs',artists:'Artists',albums:'Albums',playlists:'Playlists',search:'Search',playlist:'Playlist',album:'Album',artist:'Artist',picks:'Quick Picks',added:'Recently Added'};
const get=id=>catalog.get(id),songs=()=>[...catalog.values()],list=id=>p.lists.find(l=>l.id===id);
const lists=()=>p.lists.filter(l=>!l.mix||p.show),mixes=()=>lists().filter(l=>l.mix);
const ids=a=>a.map(s=>s.id),valid=a=>a.map(get).filter(Boolean),fav=id=>p.fav.includes(id);
const time=t=>Math.floor((t||0)/60)+':'+String(Math.floor((t||0)%60)).padStart(2,'0');
const count=n=>n+' song'+(n===1?'':'s');
const lengthText=a=>count(a.length)+'<span class="sep">•</span>'+Math.max(1,Math.round(a.reduce((v,s)=>v+s.duration,0)/60))+' min';
const art=(s,cl='')=>s?.art?`<img class="cover ${cl}" src="${esc(s.art)}" alt="" draggable="false">`:`<span class="cover blank ${cl}">${icon('songs',30)}</span>`;
const listArt=l=>l.mix?{art:'art/'+l.id+'-sm.webp'}:valid(l.ids)[0];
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
const closeMenu=()=>{$('#menu').hidden=$('#shield').hidden=true};
function toast(t){const el=$('#snack');el.textContent=t;el.hidden=false;clearTimeout(timerId);timerId=setTimeout(()=>el.hidden=true,3500)}
function rebuild(){
 catalog=new Map([...local,...shared,...(p.show?builtins:[])].map(s=>[s.id,s]));
 if(page==='playlist'&&!lists().includes(list(detail))){page='home';detail=''}
 player.restore();render()
}
function navigation(){
 $('#nav').innerHTML=nav('home')+nav('shared')+'<button class="navitem" data-act="spotify">'+icon('wave',21)+'<span>Spotify</span></button>'+nav('favorites')+nav('recent')+
 `<div class="label">Library</div>`+nav('songs',page==='songs'||page==='added')+nav('albums',page==='albums'||page==='album')+nav('artists',page==='artists'||page==='artist')+
 `<div class="label"><button data-act="nav" data-val="playlists">Playlists</button>${btn('new','plus','Create playlist','','',18)}</div>`+
 lists().map(l=>`<button class="navitem listitem ${page==='playlist'&&detail===l.id?'active':''}" ${attr('playlist',l.id)}>${art(listArt(l))}<span>${esc(l.name)}</span></button>`).join('')+
 (!lists().length?pill('new','plus','New Playlist'):'');
 $('#profile').innerHTML=`<button data-act="settings" title="Settings"><span class="avatar">${esc(Array.from(p.name)[0]?.toUpperCase()||'L')}</span><b>${esc(p.name)}</b>${icon('settings',19)}</button>`;
 $('#tabs').innerHTML=nav('home')+nav('search')+nav('library',!['home','playlists','playlist','search'].includes(page))+nav('playlists',['playlists','playlist'].includes(page))
}
function hero(){
 const ms=mixes(),l=ms[slide%ms.length];
 if(!l&&!songs().length)return empty('songs','Your music starts here','Choose songs from this device. They stay in this browser.',importBtn());
 const a=l?valid(l.ids):songs(),name=l?.name||'My Library';
 return `<section id="hero" class="${l?.id||'night'}">
 <div class="heroInfo"><div class="eyebrow">${icon('wave',18)}${l?'Featured playlist':'Your collection'}</div>
 <button class="heroTitle" ${l?attr('playlist',l.id):attr('nav','songs')}>${esc(name)}</button>
 <div class="meta">${l?esc(l.genre)+'<span class="sep">•</span>':''}${lengthText(a)}</div>
 <div class="actions">${pill('mixplay','play','Play',l?.id,'white')}${pill('mixshuffle','shuffle','Shuffle',l?.id,'glass')}</div></div>
 <div class="dots">${ms.map((m,i)=>`<button ${attr('slide',i)} class="${m===l?'active':''}" aria-label="Show ${esc(m.name)}"></button>`).join('')}</div>
 </section>`
}
function card(s,act='song',key=s.id,sub=s.artist){
 return `<article class="card ${act}" ${act==='song'?'data-song="'+s.id+'"':''}><button class="cardArt" ${attr(act,key)} aria-label="${act==='song'?'Play':'Open'} ${esc(s.name)}">${art(s)}<span class="hoverplay">${icon(act==='song'?'play':'right',18)}</span></button>
 <div class="caption"><button class="info" ${attr(act,key)}><b>${esc(s.name)}</b><small>${esc(sub)}</small></button>${act==='song'?btn('more','more','More options for '+s.name,s.id,'',18):''}</div></article>`
}
function row(s,i,compact=false){
 return `<div class="row ${compact?'compact':''}" data-song="${s.id}"><button class="rowSong" ${attr('song',s.id)}>${art(s)}${textBlock(s)}</button>
 ${compact?'':`<button class="album" ${attr('album',s.album)}>${esc(s.album)}</button>`}${heart(s.id)}<span class="time">${time(s.duration)}</span>${btn('more','more','More options for '+s.name,s.id)}</div>`
}
function picks(){
 const likes=valid([...p.fav,...p.history.slice(0,8)]),score=s=>(Number(!!s.file)*3+likes.filter(x=>x.artist===s.artist).length*3+Number(fav(s.id))*2+(p.count[s.id]||0)*.3);
 return songs().map((s,i)=>({s,n:score(s)+((i+4)%9)/9})).sort((a,b)=>b.n-a.n).map(x=>x.s)
}
function home(){
 const a=songs();
 if(!a.length)return hero();
 const recent=valid(p.history);
 const picksByOwner=shared.filter(s=>s.featured),rail=picksByOwner.length?picksByOwner:shared;
 return hero()+(rail.length?section(picksByOwner.length?'Featured on Sona':'Sona Music','shared')+'<div class="grid rail">'+rail.slice(0,8).map(s=>card(s)).join('')+'</div>':'')+section('Recently Added','added')+`<div class="grid rail">${a.slice(0,8).map(s=>card(s)).join('')}</div>`+
 (recent.length?section('Recently Played','recent')+`<div class="twocol">${recent.slice(0,6).map((s,i)=>row(s,i,true)).join('')}</div>`:'')+
 section('Quick Picks','picks')+`<div class="twocol">${picks().slice(0,6).map((s,i)=>row(s,i,true)).join('')}</div>`+
 section('Playlists','playlists')+playlistGrid(lists())
}
function playlistGrid(ls){
 return ls.length?`<div class="grid">${ls.map(l=>card({...listArt(l),name:l.name},'playlist',l.id,count(valid(l.ids).length))).join('')}</div>`:empty('playlists','No playlists yet','Create a playlist to keep your favorite songs together.')
}
function group(key,q=''){
 const groups=new Map();
 for(const s of songs()){
 const nm=s[key];if(!nm.toLowerCase().includes(q))continue;
 if(!groups.has(nm))groups.set(nm,[]);groups.get(nm).push(s)
 }
 if(!groups.size)return '';
 return `<div class="grid">${[...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([nm,ss])=>card({...ss[0],name:nm},key,nm,key==='album'?[...new Set(ss.map(s=>s.artist))].join(', '):count(ss.length))).join('')}</div>`
}
function collection(){
 let a=songs(),pre='',post='',l,showSort=false;
 if(page==='shared'){
 a=shared;
 if(!a.length)return empty('songs','Sona Music','Published songs will appear here.',owner?'<a class="pill accent" href="/admin">Manage music</a>':'');
 }
 if(page==='favorites')a=valid(p.fav);
 if(page==='recent')a=valid(p.history);
 if(page==='picks')a=picks();
 if(page==='artist'||page==='album')a=a.filter(s=>s[page]===detail);
 if(page==='playlist'){l=list(detail);if(!l)return playlistGrid(lists());a=valid(l.ids)}
 if(page==='songs'){
 showSort=true;
 if(p.sort==='name'||p.sort==='artist')a.sort((x,y)=>x[p.sort].localeCompare(y[p.sort]));
 if(p.sort==='plays')a.sort((x,y)=>(p.count[y.id]||0)-(p.count[x.id]||0));
 }
 if(page==='search'){
 const q=searchText.trim().toLowerCase();
 if(!q){a=valid(p.history);return a.length?section('Recently Played','recent')+a.map((s,i)=>row(s,i)).join(''):empty('search','Search your library','Find a song, artist, album or playlist.')}
 a=a.filter(s=>[s.name,s.artist,s.album].some(x=>x.toLowerCase().includes(q)));
 const ls=lists().filter(l=>l.name.toLowerCase().includes(q)),ar=group('artist',q),al=group('album',q);
 if(ls.length)post+=section('Playlists')+playlistGrid(ls);
 if(ar)post+=section('Artists')+ar;
 if(al)post+=section('Albums')+al;
 if(!a.length)return post||empty('search','No matches','Try another song, artist, album or playlist.');
 pre=section('Songs');
 }
 visible=a;
 if(!a.length){
 if(l)return empty('playlists',l.name,'Add songs from your library.',pill('manage','plus','Add Songs',l.id,'accent')+btn('listmore','more','Playlist options',l.id));
 if(page==='recent')return empty('recent','No listening history yet','Songs you play will appear here.',pill('nav','songs','Browse Songs','songs'));
 if(page==='favorites')return empty('favorites','No favorites yet','Tap the heart on a song to save it here.',pill('nav','songs','Browse Songs','songs'));
 return empty('songs','No songs here','Choose music from your device.',importBtn())
 }
 const tools=`<div class="actions">${pill('all','play','Play','','accent')}${pill('random','shuffle','Shuffle')}${l&&!l.mix?btn('manage','plus','Add or remove songs',l.id,'round'):''}${l?btn('listmore','more','Playlist options',l.id,'round'):''}</div>`;
 if(page!=='search'){
 if(l||page==='artist'||page==='album')pre=`<section class="detail ${page}">${art(l?listArt(l):a[0])}<div><h2>${esc(context)}</h2><p>${lengthText(a)}</p>${tools}</div></section>`;
 else pre=`<div class="listhead">${tools}${showSort?`<select id="sort" aria-label="Sort music">${Object.entries({recent:'Recently added',name:'Song title',artist:'Artist',plays:'Most played'}).map(([k,n])=>`<option value="${k}" ${k===p.sort?'selected':''}>${n}</option>`).join('')}</select>`:`<small>${lengthText(a)}</small>`}</div>`;
 }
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
 case 'library':html=spotifyBtn()+`<div class="libnav">${['shared','favorites','recent','songs','artists','albums'].map(k=>nav(k,false)).join('')}</div>`+(songs().length?section('Recently Added','added')+`<div class="grid">${songs().slice(0,8).map(s=>card(s)).join('')}</div>`:importBtn());break;
 case 'playlists':html=`<div class="listhead">${spotifyBtn()} ${newBtn()}</div>`+playlistGrid(lists());break;
 case 'albums':case 'artists':html=group(page.slice(0,-1))||empty(page,'No music yet','Start by importing your music.',importBtn());break;
 default:html=collection()
 }
 $('#view').innerHTML=html;sync()
}
function go(to,id='',push=true){
 if(push&&!(to===page&&detail===id))trail.push([page,detail,searchText,$('#main').scrollTop]);
 if(to!=='search')searchText='';
 if(to!=='search')$('#search').blur();
 $('#search').value=searchText;page=to;detail=id;$('#main').scrollTop=0;
 closePanel();collapse();render();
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
 const f=d?t/d:0;
 all('.elapsed').forEach(e=>e.textContent=time(t));all('.duration').forEach(e=>e.textContent=time(d));
 all('[data-input="seek"]').forEach(e=>{e.value=f*1000;e.style.setProperty('--pct',f*100+'%');e.setAttribute('aria-valuetext',time(t)+' of '+time(d))});
 if(panel==='lyrics'){
 const ls=all('.lyr[data-val]'),i=ls.findLastIndex(l=>+l.dataset.val<=t);
 if(i!==lyricIndex){lyricIndex=i;ls.forEach((e,x)=>e.classList.toggle('current',x===i));ls[i]?.scrollIntoView({block:'center',behavior:'smooth'})}
 }
}
function expand(){
 const s=now();if(!s){collapse();return choose()}
 const el=$('#expanded');el.hidden=false;
 el.innerHTML=`<div class="blur">${art(s)}</div><div class="full">
 <div class="fullhead">${btn('collapse','down','Minimize','','',26)}<b>${esc(p.context)}</b>${btn('more','more','Song options',s.id,'',24)}</div>
 ${art(s,'bigcover')}
 <div class="fullInfo">${textBlock(s)}${heart(s.id)}</div>${timeline()+transport()}
 <div class="fullTools">${utility()+btn('settings','moon','Sleep timer')}</div>
 </div>`;
 sync();paintTime(player.audio.currentTime,player.duration())
}
function collapse(){$('#expanded').hidden=true;$('#expanded').innerHTML=''}
function closePanel(){panel='';$('#panel').hidden=$('#shade').hidden=true;$('#panel').innerHTML=''}
function refreshQueue(){if(panel==='queue')showPanel('queue')}
function queueHTML(){
 const q=valid(p.queue);
 if(!q.length)return empty('queue','Your queue is empty');
 return `<div class="queueRows">${q.map((s,i)=>`${i===p.pos?'<div class="label">Now playing</div>':i===p.pos+1?'<div class="label">Up next</div>':i===0?'<div class="label">Played</div>':''}
 <div class="row qrow ${i===p.pos?'active':''}"><button class="rowSong" ${attr('jump',i)}>${art(s)}${textBlock(s)}</button>
 ${i>p.pos+1?btn('raise','up','Move up',i,'',17):''}${i>p.pos&&i<q.length-1?btn('lower','down','Move down',i,'',17):''}${i!==p.pos?btn('qremove','x','Remove from queue',i,'',17):btn('toggle','play','Play')}</div>`).join('')}</div>`
}
let lyricIndex=-2;
function lyricsHTML(){
 const s=now();if(!s)return empty('lyrics','Choose a song first');
 const txt=s.lyrics||p.lyrics[s.id]||'',timed=[];
 for(const line of txt.split(/\r?\n/)){
 const re=/\[(\d+):(\d+(?:\.\d+)?)\]/g,content=line.replace(re,'').trim();
 for(const match of line.matchAll(re))if(content)timed.push([Number(match[1])*60+Number(match[2]),content]);
 }
 lyricIndex=-2;
 return `<div class="panelSong">${art(s)}${textBlock(s)}${btn('editLyrics','edit','Edit lyrics',s.id)}</div>`+
 (timed.length?timed.sort((a,b)=>a[0]-b[0]).map(([t,l])=>`<button class="lyr" ${attr('line',t)}>${esc(l)}</button>`).join(''):txt?`<div class="lyr current">${esc(txt)}</div>`:empty('lyrics',s.demo?'Instrumental':'No lyrics yet','Add plain text or a timed LRC file.',pill('editLyrics','plus','Add Lyrics',s.id)))
}
const preset={Flat:[0,0,0,0,0],'Bass boost':[6,3,0,0,1],Vocal:[-2,1,4,2,-1],Bright:[0,-1,0,3,5],Rock:[4,2,-1,2,4]};
function eqHTML(){
 return `<div class="options">${Object.keys(preset).map(n=>pill('preset','',n,n,preset[n].join()===p.eq.join()?'accent':'')).join('')}</div>
 ${['80 Hz','250 Hz','1 kHz','4 kHz','12 kHz'].map((n,i)=>`<label class="band"><span>${n}</span>${range('band',p.eq[i],10,-10,1,n,'data-i="'+i+'"')}<output>${p.eq[i]} dB</output></label>`).join('')}
 <div class="label">Crossfade</div><label class="band fade">${range('fade',p.fade,10,0,1,'Crossfade seconds')}<output>${p.fade?p.fade+' s':'Off'}</output></label>
 <p>Overlap the end of one song with the start of the next.</p>`
}
function settingsHTML(){
 return `${owner?'<a class="setting accountLink" href="/admin">Manage music <span>Admin library</span></a>':''}${window.sonaAppearance?.accountLinks()||''}<button class="setting" data-act="rename">Display name<span>${esc(p.name)}${icon('edit',17)}</span></button>
 ${window.sonaAppearance?.canEdit()?`<button class="setting" data-act="appearance">Appearance<span>Theme & layout${icon("right",17)}</span></button>`:''}
 <button class="setting" data-act="demos">Show starter music<span class="switch ${p.show?'on':''}"></span></button>
 <button class="setting" data-act="eq">Equalizer & crossfade${icon('right')}</button>
 <div class="label">Sleep timer</div><div class="options">${[15,30,60,-1,0].map(m=>pill('timer','',m===0?'Off':m===-1?'End of song':m+' min',m)).join('')}</div><p id="timerText"></p>
 <div class="label">On this device</div>
 <b>${count(local.length)} imported · ${(local.reduce((n,s)=>n+s.file.size,0)/1048576).toFixed(1)} MB</b>
 <p>Imported music and playlists stay in this browser. Clearing site data removes these copies. Keep your original files.</p>
 ${importBtn()}<p>Starter music includes nine original instrumentals with artwork and fictional artist names. Hide it anytime.</p>
 <div class="label">Home screen</div>${installPrompt?pill('install','plus','Install Sona'):'<p>Open Sona in Chrome on Android or Safari on iPhone. Use the browser menu or Share menu and select Add to Home Screen if available.</p>'}
 <p class="keys">Space plays or pauses. Use the left and right keys to seek, and / to search.</p>`
}
function refreshTimer(){
 if($('#timerText'))$('#timerText').textContent=player.sleep===-1?'Stops after this track':player.sleep>0?'Stops at '+new Date(player.sleep).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Timer off'
}
function showPanel(which){
 panel=which;const el=$('#panel'),names={lyrics:'Lyrics',queue:'Queue',eq:'Equalizer',settings:'Settings'};
 el.innerHTML=`<header><h2>${names[which]}</h2>${btn('closepanel','x','Close')}</header><div class="panelBody">${({queue:queueHTML,lyrics:lyricsHTML,eq:eqHTML,settings:settingsHTML})[which]()}</div>`;
 el.hidden=$('#shade').hidden=false;el.setAttribute('aria-label',names[which]);el.focus({preventScroll:true});el.scrollTop=0;
 refreshTimer();sync();paintTime(player.audio.currentTime,player.duration());
 if(which==='queue')el.querySelector('.qrow.active')?.scrollIntoView({block:'center'})
}
function menuItem(a,i,t,v,cls=''){return `<button class="${cls}" ${attr(a,v)}>${icon(i,18)}${esc(t)}</button>`}
function pop(b,html){
 const el=$('#menu'),r=b.getBoundingClientRect();
 el.innerHTML=html;el.hidden=$('#shield').hidden=false;
 el.style.left=Math.max(12,Math.min(innerWidth-el.offsetWidth-12,r.right-el.offsetWidth))+'px';
 el.style.top=Math.max(12,Math.min(innerHeight-el.offsetHeight-12,r.bottom+4))+'px';
 el.querySelector('button')?.focus({preventScroll:true})
}
function songOptions(b,id){
 const s=get(id);if(!s)return;
 pop(b,menuItem('heart','favorites',fav(id)?'Remove from favorites':'Add to favorites',id)+menuItem('addto','plus','Add to playlist',id)+menuItem('soon','play','Play next',id)+menuItem('append','queue','Add to queue',id)+
 menuItem('editLyrics','lyrics','Add or edit lyrics',id)+(!s.demo&&!s.shared?menuItem('edit','edit','Edit song info',id):'')+
 (page==='playlist'&&!list(detail)?.mix&&list(detail)?.ids.includes(id)?menuItem('unlist','x','Remove from playlist',id):'')+
 (!s.demo&&!s.shared?menuItem('remove','trash','Remove from library',id,'danger'):menuItem('artist','artists','View artist',s.artist)))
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
function editLyrics(s){
 modal('Lyrics',`<label>${esc(s.name)}<textarea name="lyrics" placeholder="Paste lyrics or timed lines like [00:12.50] …" maxlength="100000">${esc(s.lyrics||p.lyrics[s.id]||'')}</textarea></label><label>Or choose an LRC or TXT file<input type="file" name="lyricFile" accept=".lrc,.txt"></label>`,'Save',async data=>{
 const f=data.get('lyricFile'),lyrics=f?.size?(await f.slice(0,150000).text()):data.get('lyrics').trim();
 if(s.demo||s.shared)p.lyrics[s.id]=lyrics;else await files.update(s,{lyrics});toast('Lyrics saved')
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
 if(lrc.length&&now()){editLyrics(now());$('#dialog textarea').value=await lrc[0].slice(0,150000).text();return}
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
 const switchQueue=!now()||(now().demo&&player.audio.paused&&!player.audio.currentTime);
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
 case 'spotify':window.sonaSpotify.open();break;
 case 'nav':go(v);break;
 case 'back':back();break;
 case 'artist':case 'album':case 'playlist':go(a,v);break;
 case 'import':choose();break;
 case 'expand':expand();break;
 case 'collapse':collapse();break;
 case 'slide':slide=i;$('#hero').outerHTML=hero();break;
 case 'mixplay':case 'mixshuffle':player.start(l?l.ids:ids(songs()),0,l?.name||'My Library',a==='mixshuffle');break;
 case 'song':{
 if(now()?.id===v){player.toggle();break}
 let arr=visible;
 if(page==='home'&&b.closest('.twocol'))arr=b.closest('.twocol').previousElementSibling.textContent.includes('Quick Picks')?picks():valid(p.history);
 if(page==='search'&&!searchText)arr=valid(p.history);
 const q=ids(arr);if(q.includes(v))player.start(q,q.indexOf(v),page==='home'?'Library':context);else player.start([v]);break
 }
 case 'all':case 'random':player.start(ids(visible),0,context,a==='random');break;
 case 'prev':player.prev();break;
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
 case 'settings':case 'lyrics':case 'queue':case 'eq':showPanel(a);break;
 case 'timer':player.timer(i);break;
 case 'appearance':closePanel();collapse();window.sonaAppearance.open();break;
 case 'demos':p.show=!p.show;save();rebuild();showPanel('settings');break;
 case 'preset':p.eq=[...preset[v]];player.fx();showPanel('eq');save();break;
 case 'install':if(installPrompt){installPrompt.prompt();installPrompt=null;closePanel()}break;
 case 'rename':modal('Display name',field('name','Your name',p.name,32),'Save',d=>{p.name=d.get('name').trim();showPanel('settings')});break;
 case 'closepanel':closePanel();break;
 case 'cancel':$('#dialog').close();break;
 case 'editLyrics':editLyrics(s);break;
 case 'edit':edit(s);break;
 case 'new':newList(v);break;
 case 'manage':manage(l);break;
 case 'listmore':pop(b,menuItem('copylist','add','Duplicate playlist',v)+(l.mix?'':menuItem('renameList','edit','Rename playlist',v)+menuItem('deleteList','trash','Delete playlist',v,'danger')));break;
 case 'renameList':modal('Rename playlist',field('name','Name',l.name,55),'Save',d=>l.name=d.get('name').trim());break;
 case 'copylist':{const copy={id:crypto.randomUUID(),ids:[...l.ids],name:l.name+' Copy'};p.lists.unshift(copy);save();go('playlist',copy.id);break}
 case 'deleteList':modal('Delete playlist?',`<p>Delete “${esc(l.name)}”? Songs will stay in your library.</p>`,'Delete',()=>{p.lists=p.lists.filter(x=>x!==l);go('playlists','',false)});break;
 case 'addto':modal('Add to Playlist',pill('new','plus','New Playlist',v)+lists().filter(x=>!x.mix).map(x=>`<button class="selectRow" ${attr('addsong',x.id)} data-id="${v}">${art(listArt(x))}${textBlock(x,count(valid(x.ids).length))}${icon(x.ids.includes(v)?'check':'plus')}</button>`).join(''));break;
 case 'addsong':if(!l.ids.includes(b.dataset.id))l.ids.push(b.dataset.id);save();$('#dialog').close();render();toast('Saved to '+l.name);break;
 case 'unlist':list(detail).ids=list(detail).ids.filter(x=>x!==v);save();render();break;
 case 'remove':modal('Remove from library?',`<p>This removes “${esc(s.name)}” from Sona and your playlists. Your original file stays on your device.</p>`,'Remove',async()=>{
 await files.remove(s);local=local.filter(x=>x!==s);p.fav=p.fav.filter(x=>x!==v);p.history=p.history.filter(x=>x!==v);p.lists.forEach(x=>x.ids=x.ids.filter(id=>id!==v));delete p.count[v];rebuild()
 });break
 }
}
function init(){
 all('.brand').forEach(b=>b.innerHTML=`<button data-act="nav" data-val="home">${icon('wave',32)}Sona</button>`);
 $('#heading button').innerHTML=icon('left',22);
 $('#searchBox').insertAdjacentHTML('afterbegin',icon('search',18));
 $('#import').innerHTML=icon('plus',19)+'<span>Import Music</span>';$('#import').title='Import Music';
 $('#mobset').innerHTML=icon('settings',22);
 $('#search').oninput=e=>{searchText=e.target.value;if(page!=='search')go('search');else render()};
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
 if($('#spotify')?.open||$('#dialog').open||$('#appearance').open)return;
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
 let start;
 document.addEventListener('touchstart',e=>{start=e.touches[0]}, {passive:true});
 document.addEventListener('touchend',e=>{
 if(!start)return;const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
 if(e.target.closest('#hero')&&Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)&&mixes().length){slide=(slide+(dx<0?1:-1)+mixes().length)%mixes().length;$('#hero').outerHTML=hero()}
 if(e.target.closest('.bigcover')){if(dy>80&&dy>Math.abs(dx))collapse();else if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy))dx<0?player.next():player.prev()}
 },{passive:true});
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
 addEventListener('resize',closeMenu);
 async function syncMusic(){
  try{
   const r=await fetch('/api/music',{cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error();
   const data=await r.json();
   const changed=owner!==data.admin||JSON.stringify(shared)!==JSON.stringify(data.songs);
   owner=data.admin;shared=data.songs;return changed
  }catch{if(page==='shared')toast('Cannot refresh Sona Music. Check your connection.');return false}
 }
 Promise.all([files.init().then(a=>{local=a}).catch(()=>toast('Local storage is unavailable. Imports will last for this session.')),syncMusic()]).finally(rebuild);
 const refreshMusic=async()=>{if(!document.hidden&&await syncMusic())rebuild()};
 document.addEventListener('visibilitychange',refreshMusic);
 window.addEventListener('pageshow',e=>{if(e.persisted)refreshMusic()});
 setInterval(refreshMusic,60000);
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
}
init();
