'use strict';
(()=>{
 const client_id='84f119fa66514247a818b03c4a167005';
 const origin='https://sona-room-lllqjjx.violetcoil129.chatgpt.site';
 const redirect_uri=origin+'/api/spotify/callback';
 const scope='user-library-read playlist-read-private playlist-read-collaborative streaming user-read-playback-state user-modify-playback-state';
 const dialog=$('#spotify'), key='sona.spotify', pending=key+'.login';
 const read=k=>{try{return JSON.parse(sessionStorage.getItem(k))}catch{return null}};
 const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
 const random=()=>encode(crypto.getRandomValues(new Uint8Array(48)));
 let session=read(key),refreshing,epoch=0,seq=0,rows=[],sdk,device='',sdkLoading,active=false,playing=false,state=null,timer,remote=false;
 const find=s=>dialog.querySelector(s);
 const status=m=>{find('[role=status]').textContent=m};
 const fail=m=>{throw new Error(m)};
 const report=e=>status(e instanceof TypeError?'Cannot reach Spotify. Check your network and retry.':e.message);
 const button=(id,title,cl='',label=title)=>`<button type="button" class="pill ${cl}" data-sp="${id}" aria-label="${esc(label)}" title="${esc(label)}">${title}</button>`;
 async function login(){
  if(location.origin!==origin)fail('Open the live Sona site to connect Spotify.');
  const code_verifier=random(),state=random();
  const code_challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code_verifier))));
  sessionStorage.setItem(pending,JSON.stringify({code_verifier,state,at:Date.now()}));
  location.assign('https://accounts.spotify.com/authorize?'+new URLSearchParams({client_id,redirect_uri,scope,response_type:'code',state,code_challenge,code_challenge_method:'S256',show_dialog:'true'}));
 }
 async function token(args){
  const version=epoch;
  const res=await fetch('https://accounts.spotify.com/api/token',{method:'POST',body:new URLSearchParams({client_id,...args}),cache:'no-store'});
  if(version!==epoch)fail('Disconnected.');
  if(!res.ok){
   if(res.status===400||res.status===401){disconnect();fail('Spotify authorization expired or was rejected. Connect again.')}
   fail('Spotify could not sign you in. Try again later.');
  }
  const data=await res.json();
  if(version!==epoch||!data.access_token)fail('Sign-in interrupted.');
  session={access:data.access_token,refresh:data.refresh_token||session?.refresh,expires:Date.now()+data.expires_in*1000};
  sessionStorage.setItem(key,JSON.stringify(session));
  return session.access;
 }
 async function access(force=false){
  if(!session)fail('Connect Spotify first.');
  if(!force&&session.expires>Date.now()+60000)return session.access;
  if(!refreshing)refreshing=token({grant_type:'refresh_token',refresh_token:session.refresh}).finally(()=>refreshing=null);
  return refreshing;
 }
 async function api(path,method='GET',body,retry=true){
  const url=new URL(path,'https://api.spotify.com/v1/');
  if(url.origin!=='https://api.spotify.com'||!url.pathname.startsWith('/v1/'))fail('Invalid Spotify link.');
  const version=epoch,auth=await access();
  if(version!==epoch)fail('Disconnected.');
  const res=await fetch(url,{method,cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+auth,...(body?{'Content-Type':'application/json'}:{})},body:JSON.stringify(body)});
  if(version!==epoch)fail('Disconnected.');
  if(res.status===401&&!retry){disconnect();fail('Spotify session ended. Connect again.')}
  if(res.status===401&&retry){await access(true);return api(path,method,body,false)}
  if(res.status===429)fail('Spotify request limit reached. Retry in '+(res.headers.get('Retry-After')||60)+' seconds.');
  if(res.status===403)fail('Spotify denied access. Check the account, Premium status and app permissions. Some content is restricted.');
  if(res.status===404)fail(path.includes('me/player')?'No device found. Start a song in Spotify, then choose Active device.':'This Spotify item is unavailable.');
  if(!res.ok)fail('Spotify could not complete this request ('+res.status+'). Try again.');
  const raw=await res.text();if(version!==epoch)fail('Disconnected.');return raw?JSON.parse(raw):null;
 }
 function disconnect(){
  epoch++;seq++;clearInterval(timer);sdk?.disconnect();sdk=sdkLoading=session=state=null;device='';playing=active=remote=false;rows=[];
  sessionStorage.removeItem(key);sessionStorage.removeItem(pending);layout();window.dispatchEvent?.(new Event('sona-spotify-session'));
 }
 const artists=x=>x.artists?.map(a=>a.name).join(', ')||'';
 const cover=x=>{
  const src=(x.images||x.album?.images||[])[0]?.url;
  return /^https:\/\/[\w.-]+\.scdn\.co\//.test(src)?`<img loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(src)}">`:icon('wave',25)
 };
 const link=x=>`<a href="https://open.spotify.com/${x.type}/${encodeURIComponent(x.id)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(x.name)} on Spotify">Spotify ↗</a>`;
 const valid=x=>x&&['track','album','artist','playlist'].includes(x.type)&&/^[a-zA-Z0-9]+$/.test(x.id);
 function row(x,i){
  const track=x.type==='track',disabled=track&&(x.is_local||x.is_playable===false);
  const subtitle=disabled?'Unavailable':artists(x)||x.owner?.display_name||x.type;
  return `<div class="spRow"><button data-sp="pick" data-i="${i}" ${disabled?'disabled':''} aria-label="${track?'Play':'View'} ${esc(x.name)}">${cover(x)}<span><b>${esc(x.name)}</b><small>${esc(subtitle)}</small></span>${icon(track?'play':'right',18)}</button>${track&&!disabled?`<button class="icon" data-sp="add" data-i="${i}" title="Add to Spotify queue" aria-label="Queue ${esc(x.name)}">${icon('plus',18)}</button>`:''}${link(x)}</div>`
 }
 async function browse(kind='playlists',x=null){
  const id=++seq,box=find('.spList');rows=[];box.replaceChildren();box.scrollTop=0;status('Loading…');
  try{
   let title='Your playlists',items=[],next='me/playlists?limit=50';
   if(kind==='search'){
    const q=find('input').value.trim();if(!q)return browse();
    title='Search results';next=null;
    const r=await api('search?'+new URLSearchParams({q,type:'track,artist,album',limit:'10'}));
    items=['tracks','artists','albums'].flatMap(k=>r[k]?.items||[]);
   }else if(kind==='queue'){
    title='Up next';next=null;items=(await api('me/player/queue'))?.queue||[];
   }else if(x){
    title=x.name;
    next=({album:'albums/'+x.id+'/tracks',artist:'artists/'+x.id+'/albums',playlist:'playlists/'+x.id+'/items'})[kind]+'?limit=50';
   }
   while(next&&id===seq){
    const r=await api(next);if(id!==seq)return;
    for(const entry of r.items||[]){
     const t=kind==='playlist'?entry?.item||entry?.track:entry;
     if(t)items.push(kind==='album'?{...t,album:x}:t)
    }
    next=r.next;
   }
   if(id!==seq)return;
   rows=items.filter(valid);
   box.innerHTML='<h3>'+esc(title)+'</h3>'+rows.map(row).join('');
   if(kind==='playlists'||kind==='playlist'||kind==='album'){
    const tools=document.createElement('div');
    const action=(name,fn)=>{const b=document.createElement('button');b.type='button';b.className='pill';b.textContent=name;b.onclick=()=>fn().catch(report);tools.append(b)};
    const run=async sources=>{
     if(!confirm('Import into your signed-in Sona account? Missing tracks will automatically be requested from the admin. Keep this window open.'))return;
     await songDesk.api();
     const job=++seq;let total=0,matched=0,saved=0,skipped=0;
     tools.replaceChildren();action('Stop import',async()=>{seq++;status('Stopped. Reopen and import again to resume.')});
     for(const src of sources){
      if(job!==seq)return;
      const kind=src.type,base=kind==='liked'?'me/tracks':kind==='playlist'?'playlists/'+src.id+'/items':'albums/'+src.id+'/tracks';
      let next=base+'?limit=50',start=0;
      while(next&&job===seq){
       const page=await api(next);if(job!==seq)return;
       const items=page.items.map(e=>e?.item||e?.track||e).filter(t=>t?.type==='track'&&t.name&&t.artists?.length&&!t.is_local).map(t=>({title:t.name,artist:t.artists.map(a=>a.name).join('/'),album:t.album?.name||(kind==='album'?src.name:''),url:t.external_urls?.spotify||'',duration:Math.round(t.duration_ms/1000),isrc:t.external_ids?.isrc||''}));
       skipped+=page.items.length-items.length;
       if(items.length){
        const v=await songDesk.api({src:kind+':'+src.id,label:src.name,start,items});
        total+=items.length;matched+=v.matched;saved+=v.saved;start+=items.length;
        status(src.name+' · '+start+' of '+page.total)
       }
       next=page.next
      }
     }
     await songDesk.refresh();if(job!==seq)return;
     tools.replaceChildren();action('Open Sona playlists',async()=>{dialog.close();go('playlists')});
     status(total+' processed · '+matched+' matched · '+(total-matched)+' unmatched / sent for review · '+(total-saved)+' already saved · '+skipped+' skipped')
    };
    if(kind==='playlists'){
     const selected=[];
     for(const x of rows){const label=document.createElement('label'),c=document.createElement('input');c.type='checkbox';label.append(c,document.createTextNode(' '+x.name+' · '+(x.items?.total??x.tracks?.total??'–')));label.style.display='block';tools.append(label);selected.push([x,c])}
     action('Import selected',async()=>{const picks=selected.filter(p=>p[1].checked).map(p=>p[0]);if(picks.length)await run(picks);else status('Select playlists first.')});
     action('Import all playlists',()=>run([...rows]));
     action('Liked songs',()=>run([{type:'liked',id:'songs',name:'Liked songs'}]));
     action('Saved albums',async()=>{let next='me/albums?limit=50',albums=[];while(next){const page=await api(next);albums.push(...page.items.map(e=>e.album).filter(Boolean));next=page.next}if(albums.length)await run(albums);else status('No saved albums.')});
     action('Playlist URL',async()=>{const link=prompt('Paste Spotify playlist URL');if(!link)return;const m=link.match(/^https:\/\/open\.spotify\.com\/playlist\/([a-zA-Z0-9]+)/);if(!m)throw Error('Invalid playlist URL');await run([await api('playlists/'+m[1])])})
    }else action('Import to Sona',()=>run([x]));
    box.prepend(tools)
   }
   status(rows.length?'':'No available items here.');
  }catch(e){if(id===seq)report(e)}
 }
 function layout(){
  clearInterval(timer);
  dialog.innerHTML=`<header><h2 id="spot-title">Spotify</h2>${session?button('disconnect','Disconnect'):''}${button('close',icon('x',19),'','Close Spotify')}</header>
   ${session?`<form class="spSearch"><input type="search" maxlength="180" aria-label="Search Spotify" placeholder="Songs, artists, albums">${button('search',icon('search',20),'accent','Search Spotify')}</form>
   <div class="spTools">${button('lists','Playlists')}${button('queue','Queue')}<select aria-label="Spotify playback device"><option>This browser</option><option>Active device</option></select></div>`:
   '<p>Browse your playlists and stream through Spotify Premium. Sona can read your playlists and control playback. Your connection stays in this tab.</p>'+button('login','Connect Spotify','accent')}
   <div role="status"></div>${session?'<div class="spList"></div><div class="spNow"></div>':''}`;
  if(session){
   find('form').onsubmit=e=>{e.preventDefault();browse('search')};
   find('select').selectedIndex=remote?1:0;
   find('select').onchange=()=>{remote=!!find('select').selectedIndex;status(remote?'Start playback in the Spotify app first.':'Select a track to play in this browser.')};
   controls();browse();watch();
  }
 }
 function controls(){
  const el=find('.spNow');if(!el)return;
  const t=state?.item;
  el.innerHTML=(valid(t)?`<div class="spCurrent">${cover(t)}<span><b>${esc(t.name)}</b><small>${esc(artists(t))}</small></span>${link(t)}</div>`:'')+
    '<div class="spButtons">'+button('shuffle',icon('shuffle',19),state?.shuffle_state?'accent':'','Shuffle')+button('previous',icon('next',20),'spPrev','Previous')+button('toggle',icon(playing?'pause':'play',22),'accent',playing?'Pause':'Play')+button('next',icon('next',20),'','Next')+button('repeat',icon('repeat',19)+(state?.repeat_state==='track'?'1':''),state?.repeat_state&&state.repeat_state!=='off'?'accent':'','Repeat '+(state?.repeat_state||'off'))+'</div>';
 }
 async function poll(){
  const v=epoch;
  const s=await api('me/player');
  if(!session||v!==epoch)return;
  const prev=find('.spNow button:focus')?.dataset.sp;
  state=s;playing=!!s?.is_playing;active=!!device&&s?.device?.id===device;controls();
  if(prev)find('[data-sp="'+prev+'"]')?.focus({preventScroll:true})
 }
 function watch(){
  clearInterval(timer);if(!dialog.open||!session)return;
  poll().catch(report);
  timer=setInterval(()=>{if(!document.hidden)poll().catch(e=>{clearInterval(timer);report(e)})},15000);
 }
 function browserDevice(){
  if(device){sdk.activateElement?.().catch(()=>{});return Promise.resolve(device)}
  if(sdkLoading)return sdkLoading;
  const v=epoch;
  sdkLoading=new Promise((resolve,reject)=>{
   const failed=()=>{if(v!==epoch)return;clearTimeout(timeout);sdk?.disconnect();sdk=null;device='';sdkLoading=null;const m='Browser playback unavailable. Start Spotify on your phone and select Active device.';status(m);reject(new Error(m))};
   const timeout=setTimeout(failed,16000);
   function start(){
    if(v!==epoch||!sdkLoading)return;
    try{
     const instance=new Spotify.Player({name:'Sona',getOAuthToken:cb=>access().then(cb).catch(report),volume:0.75});
     sdk=instance;
     instance.addListener('ready',({device_id})=>{if(sdk!==instance)return;clearTimeout(timeout);device=device_id;sdkLoading=null;resolve(device)});
     instance.addListener('not_ready',()=>{if(sdk===instance){device='';active=false;sdkLoading=null}});
     for(const k of ['initialization_error','authentication_error','account_error'])instance.addListener(k,()=>{if(sdk===instance)failed()});
     instance.addListener('autoplay_failed',()=>status('Tap Play again to enable browser audio.'));
     instance.addListener('playback_error',()=>status('Playback failed. Try another track or Active device.'));
     instance.addListener('player_state_changed',s=>{if(sdk!==instance||!s)return;active=true;playing=!s.paused;if(playing&&!player.audio.paused)player.pause();controls()});
     instance.connect().then(ok=>{if(!ok)failed()}).catch(failed);
    }catch{failed()}
   }
   if(window.Spotify)queueMicrotask(start);
   else{window.onSpotifyWebPlaybackSDKReady=start;const tag=document.createElement('script');tag.src='https://sdk.scdn.co/spotify-player.js';tag.onerror=failed;document.head.append(tag)}
  });
  return sdkLoading;
 }
 async function command(action,x){
  let path=action,method='PUT',body,params=new URLSearchParams();
  if(action==='pick'||action==='toggle'&&!playing){
   if(!remote){
    status('Connecting to this browser…');
    const id=await browserDevice();
    if(!session||id!==device)return;
    params.set('device_id',id);
   }
   player.pause();path='play';
   if(x){
    const tracks=rows.slice(rows.indexOf(x)).filter(t=>t.type==='track'&&!t.is_local&&t.is_playable!==false).slice(0,100);
    body={uris:tracks.map(t=>'spotify:track:'+t.id)};
   }
  }else if(action==='toggle')path='pause';
  else if(action==='add'){method='POST';path='queue';params.set('uri','spotify:track:'+x.id)}
  else if(action==='shuffle')params.set('state',String(!state?.shuffle_state));
  else if(action==='repeat')params.set('state',({off:'context',context:'track',track:'off'})[state?.repeat_state]||'context');
  else method='POST';
  if(!remote&&device&&!params.has('device_id'))params.set('device_id',device);
  await api('me/player/'+path+(params.size?'?'+params:''),method,body);
  status(action==='add'?'Added to Spotify queue.':'');
  if(path==='play'){playing=true;active=!remote;controls()}
  setTimeout(()=>{if(session&&dialog.open)poll().catch(report)},650)
 }
 async function handle(b){
  const a=b.dataset.sp,x=rows[Number(b.dataset.i)];
  if(a==='close')return dialog.close();
  if(a==='disconnect')return disconnect();
  if(a==='login')return login();
  if(a==='lists'){find('input').value='';return browse()}
  if(a==='queue'||a==='search')return browse(a);
  if(a==='pick'&&x.type!=='track')return browse(x.type,x);
  return command(a,x);
 }
 dialog.onclick=e=>{const b=e.target.closest('[data-sp]');if(b)handle(b).catch(report)};
 dialog.onclose=()=>{seq++;clearInterval(timer)};
 function open(){if(!dialog.open)dialog.showModal();if(!dialog.children.length)layout();else watch();if(location.hash==='#spotify')history.replaceState(null,'','/')}
 async function libraryPlaylists(){
  const version=epoch,items=new Map();let next='me/playlists?limit=50',visited=new Set();
  while(next&&!visited.has(next)){
   visited.add(next);const r=await api(next);if(version!==epoch)fail('Disconnected.');
   for(const x of r.items||[]){if(!valid(x)||x.type!=='playlist'||!x.name)continue;
    const src=x.images?.[0]?.url;
    items.set(x.id,{id:x.id,name:x.name,art:/^https:\/\/[\w.-]+\.scdn\.co\//.test(src)?src:'',count:x.items?.total??x.tracks?.total??null,type:'playlist'});
   }
   next=r.next;
  }
  return [...items.values()];
 }
 function openPlaylist(x){open();browse('playlist',x)}
 window.sonaSpotify={open,connected:()=>!!session,libraryPlaylists,openPlaylist,pause(){if(active&&playing)sdk?.pause().catch(()=>{})}};
 async function callback(){
  const query=new URLSearchParams(location.hash.slice(9));
  history.replaceState(null,'','/');
  const data=read(pending);sessionStorage.removeItem(pending);
  open();
  if(!data||query.get('state')!==data.state||Date.now()-data.at>600000)fail('Sign-in expired. Connect again in this tab.');
  if(query.has('error')||!query.get('code'))fail('Spotify did not authorize access. Tap Connect Spotify to retry.');
  status('Connecting…');
  await token({grant_type:'authorization_code',code:query.get('code'),redirect_uri,code_verifier:data.code_verifier});
  layout();window.dispatchEvent?.(new Event('sona-spotify-session'));
 }
 if(location.hash.startsWith('#spotify?'))callback().catch(report);
 else if(location.hash==='#spotify')open();
 addEventListener('hashchange',()=>{if(location.hash==='#spotify')open()});
})();
