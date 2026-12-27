(()=>{
 const guid=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
 const button=(a,t,v='')=>pill('plus2',null,t,a+'|'+v);
 const buttons=()=>'<div class="plusBar">'+button('hub','Sona 2.0')+button('cloud','Cloud library')+button('offline','Downloads')+button('dj','Sona DJ')+'</div>';
 async function api(body,id=''){
  const r=await fetch('/api/plus'+(id?'?link='+encodeURIComponent(id):''),body?{method:'POST',headers:{'content-type':'application/json','x-sona-edit':'1'},keepalive:JSON.stringify(body).length<50000,body:JSON.stringify(body)}:{cache:'no-store'});
  const x=await r.json();if(!r.ok)throw Error(x.error);return x
 }
 const report=e=>toast(e.message);
 const personal=l=>!l.admin&&!l.readonly&&guid(l.id);
 const snapshot=()=>({name:p.name,fav:p.fav.filter(guid),history:p.history.filter(guid),followed:p.followed||[],lists:p.lists.filter(personal).map(({id,name,ids})=>({id,name,ids:ids.filter(guid)})),resume:!p.incognito&&now()?.shared?now().id:'',at:Math.floor((player.audio.currentTime||0)/15)*15});
 let cloud,last='',saving=false;
 const remember=()=>{try{if(cloud)localStorage.setItem('sonaSync2',JSON.stringify({uid:cloud.uid,rev:cloud.rev,last}));else localStorage.removeItem('sonaSync2')}catch{toast('Could not remember sync on this device.')}};
 async function reconnect(){
  if(cloud||saving||p.incognito)return;
  const saved=JSON.parse(localStorage.getItem('sonaSync2')||'null');if(!saved)return;
  const x=await api();
  if(x.uid!==saved.uid||cloud||saving)return;
  const stable=s=>{const {at,resume,...rest}=JSON.parse(s);return JSON.stringify(rest)};
  if(x.rev!==saved.rev){
   if(stable(saved.last)!==stable(JSON.stringify(snapshot()))||!x.data)throw Error('Both libraries changed. Open Cloud library to choose which to keep.');
   apply(x.data);last=JSON.stringify(snapshot())
  }else last=saved.last;
  cloud=x;remember();await sync()
 }
 window.addEventListener('load',()=>reconnect().catch(report));
 window.addEventListener('online',()=>reconnect().catch(report));
 document.addEventListener('visibilitychange',()=>{if(cloud)sync().catch(report)});
 function apply(data){
  for(const k of ['fav','history'])p[k]=[...data[k],...p[k].filter(x=>!guid(x))];
  if(typeof data.name==='string'&&data.name.trim())p.name=data.name.trim().slice(0,55);
  p.followed=data.followed;
  const locals=p.lists.filter(l=>!personal(l)||l.ids.some(x=>!guid(x)));
  p.lists=[...locals,...data.lists.filter(l=>!locals.some(x=>x.id===l.id)).map(l=>({...l,...(p.lists.find(x=>x.id===l.id&&x.link)?{public:true,link:p.lists.find(x=>x.id===l.id).link}:{})}))];
  save();render()
 }
 async function sync(force=false){
  if(!cloud||saving||p.incognito)return;
  saving=true;
  try{
   const data=snapshot(),value=JSON.stringify(data);
   if(force||value!==last){
    const x=await api({action:'sync',uid:cloud.uid,rev:cloud.rev,data});cloud.rev=x.rev;last=value
   }else{
    const x=await api();if(x.uid!==cloud.uid)throw Error('Account changed.');
    if(x.rev!==cloud.rev&&JSON.stringify(snapshot())===last){apply(x.data);cloud=x;last=JSON.stringify(snapshot())}
   }
   remember();
  }catch(e){cloud=null;throw e}finally{saving=false}
 }
 setInterval(()=>{if(cloud&&!document.hidden&&!$('#dialog').open)sync().catch(report)},20000);
 function backup(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot())],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='Sona-library.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),4000)
 }
 async function connect(){
  if(p.incognito)throw Error('Turn off private listening before syncing.');
  if(saving)throw Error('Sync in progress. Try again shortly.');
  const x=await api();
  const d=x.data;
  modal('Cloud library','<p>Sync display name, published favourites, history, follows and personal playlists every 20 seconds while this tab is active. Local audio stays here. Sync resumes when you reopen Sona on this device.</p>'+button('backup','Save device backup')+(d?'<p>'+d.fav.length+' favourites · '+d.lists.length+' playlists in cloud</p>'+button('merge','Merge both libraries')+button('pull','Use cloud library')+(get(d.resume)?button('resume','Resume '+get(d.resume).name):''):'')+button('push',d?'Replace cloud with this library':'Enable sync'));
  pending=x
 }
 let pending;
 async function share(l,remove=false){
  if(l.admin||l.remote){
   const url=location.origin+'/?'+(l.admin?'official=':'list=')+encodeURIComponent(l.remote||l.id);
   return send(url)
  }
  if(!remove&&!l.link&&!confirm('Create a link that anyone can use to listen to this playlist?'))return;
  const x=await api({action:remove?'private':'share',local:l.id,name:l.name,ids:l.ids});
  l.public=!remove;l.link=x.id;save();render();
  if(remove)return toast('Link revoked. Existing saved copies remain.');
  modal('Share playlist','<p>Anyone with this link can listen. Share again to update the saved track list.</p>'+button('link','Share or copy link',x.id))
 }
 async function send(url){
  if(navigator.share)return navigator.share({url});
  await navigator.clipboard.writeText(url);toast('Link copied')
 }
 let remote;
 async function openLink(){
  const query=new URLSearchParams(location.search),id=query.get('list'),official=query.get('official');
  if(!id&&!official)return;
  if(official){if(!list(official)?.admin)throw Error('Playlist unavailable.');go('playlist',official);return}
  const x=await api(null,id);
  remote={...x,readonly:true,public:true,remote:id,id:'remote:'+id};go('playlist',remote.id)
 }
 function pool(){return songs().filter(s=>!p.hiddenSongs?.includes(s.id))}
 function mixes(){
  const a=pool(),ranked=a.slice().sort((x,y)=>(p.count[y.id]||0)-(p.count[x.id]||0));
  const seeds=valid([...p.fav,...p.history]).slice(0,40);
  const score=t=>seeds.reduce((v,s)=>v+(s.artist===t.artist?4:0)+(s.genre&&s.genre===t.genre?1:0),0);
  const fresh=a.filter(s=>!p.count[s.id]).map(t=>[t,score(t)]).sort((x,y)=>y[1]-x[1]).map(x=>x[0]);
  const groups={'On repeat':ranked.filter(t=>p.count[t.id]),'Discover':fresh,'Forgotten favourites':valid(p.fav).filter(t=>!p.history.slice(0,30).includes(t.id)&&a.includes(t)),'Fresh finds':a,'Followed artists':a.filter(t=>artistIndex().bySong.get(t.id)?.some(follows))};
  for(const name of [...new Set(seeds.map(s=>s.artist))].slice(0,3))groups['Mix · '+name]=a.filter(t=>t.artist===name);
  return Object.entries(groups).filter(([,v])=>v.length).map(([name,tracks])=>({name,tracks:tracks.slice(0,30)}))
 }
 let rails=[];
 function homePlus(){
  rails=mixes();
  const hour=new Date().getHours();
  return section('Good '+(hour<12?'morning':hour<17?'afternoon':'evening')+', '+p.name)+buttons()+(rails.length?section('Made for you')+'<div class="grid rail">'+rails.map((m,i)=>card({...m.tracks[0],name:m.name},'plus2','mix|'+i,count(m.tracks.length))).join('')+'</div>':'')
 }
 async function copyTrack(t,remove=false){
  if(!t||pendingCopies.has(t.id))return;
  pendingCopies.add(t.id);
  const update=()=>{
   for(const el of document.querySelectorAll('.copyButton'))if(el.dataset.val===t.id)el.outerHTML=downloadButton(t)
  };
  update();
  try{
   if(remove)await sonaLyrics.remove(t);else await sonaLyrics.download(t);
   offlineTracks=offlineTracks.filter(x=>x.id!==t.id);
   if(remove)offlineIds.delete(t.id);
   else {offlineIds.add(t.id);offlineTracks.push(t)}
  }finally{
   pendingCopies.delete(t.id);update();
   if(page==='downloads')render()
  }
 }
 let stop=false,downloading=false;
 async function download(a){
  if(downloading)return toast('Download already running');
  if(p.wifi&&navigator.connection?.type!=='wifi')throw Error('Wi-Fi cannot be confirmed. Check Downloads settings.');
  downloading=true;stop=false;if(page==='downloads')render();
  try{
   const batch=a.filter(s=>s.shared&&!offlineIds.has(s.id));let failed=0;
   for(const [i,t] of batch.entries()){
    if(stop)break;
    toast('Downloading '+(i+1)+' / '+batch.length);
    try{await copyTrack(t)}catch{failed++}
   }
   offlineTracks=await sonaLyrics.offlineList();toast((stop?'Stopped':'Finished')+' · '+failed+' failed. Retry to resume.')
  }finally{downloading=false;if(page==='downloads')render()}
 }
 async function action(value){
  const [a,v]=value.split('|'),l=list(v),s=get(v);
  switch(a){
   case 'links':{
    const x=await api();
    return modal('Shared playlist links',x.links.map(t=>'<p>'+esc(t.name)+'</p>'+button('link','Copy or share',t.id)+button('revoke','Revoke',t.local)).join('')||'<p>No active links.</p>')
   }
   case 'revoke':if(confirm('Revoke this link for everyone?')){await api({action:'private',local:v});if(l&&personal(l)){l.public=false;delete l.link;save()}render();return action('links')}return;
   case 'hub':return modal('Sona 2.0',button('links','Manage shared links')+button('stats','Listening recap')+button('saved','Saved lyrics')+button('speed','Playback speed')+button('private','Private listening · '+(p.incognito?'On':'Off'))+button('auto','Continue with radio · '+(p.auto?'On':'Off'))+button('hidden','Hidden songs')+button('backup','Export library')+button('restore','Restore library')+(cloud?button('disconnect','Stop cloud sync'):''));
   case 'cloud':return connect();
   case 'disconnect':cloud=null;remember();toast('Sync stopped');break;
   case 'backup':return backup();
   case 'restore':return modal('Restore library','<p>Replace published song lists, favourites, history and follows on this device. Cloud sync will stop.</p><input type="file" accept=".json" name="file" required>','Restore',async f=>{
    const d=JSON.parse(await f.get('file').text());
    if(![d.fav,d.history].every(x=>Array.isArray(x)&&x.every(guid))||!Array.isArray(d.followed)||!d.followed.every(x=>typeof x==='string')||!Array.isArray(d.lists)||!d.lists.every(x=>guid(x.id)&&typeof x.name==='string'&&Array.isArray(x.ids)&&x.ids.every(guid)))return toast('Invalid library')||false;
    cloud=null;remember();backup();apply({...d,lists:d.lists.map(({id,name,ids})=>({id,name,ids}))})
   });
   case 'merge':{
    if(saving||p.incognito)throw Error('Wait for sync or turn off private listening.');
    const fresh=await api();
    if(fresh.uid!==pending.uid||fresh.rev!==pending.rev||!fresh.data)throw Error('Cloud changed. Reopen Cloud library.');
    if(!confirm('Combine both libraries and save to this account? Different versions of a playlist will be kept separately.'))return;
    const local=snapshot(),d=fresh.data;
    const merged={...local,name:d.name&&d.name!=='Listener'?d.name:local.name};
    for(const k of ['fav','history','followed'])merged[k]=[...new Set([...local[k],...d[k]])];
    for(const l of d.lists){
     const existing=merged.lists.find(t=>t.id===l.id);
     if(!existing)merged.lists.push(l);
     else if(JSON.stringify(existing.ids)!==JSON.stringify(l.ids)||existing.name!==l.name)merged.lists.push({...l,id:crypto.randomUUID(),name:l.name+' (cloud)'})
    }
    saving=true;
    try{
     const x=await api({action:'sync',uid:fresh.uid,rev:fresh.rev,data:merged});
     apply(merged);cloud={uid:fresh.uid,rev:x.rev};last=JSON.stringify(snapshot());remember();toast('Libraries merged · Sync active')
    }finally{saving=false}
    break
   }
   case 'push':case 'pull':
    if(p.incognito)throw Error('Turn off private listening first.');
    if(!confirm(a==='push'?'Replace cloud favourites, follows, name, history and playlists with this device’s copy?':'Replace this device’s published library with the cloud copy?'))return;
    if(a==='pull'){const fresh=await api();if(fresh.uid!==pending.uid||fresh.rev!==pending.rev)throw Error('Cloud changed. Reopen Cloud library.');backup();apply(pending.data)}
    cloud=pending;last=JSON.stringify(snapshot());await sync(a==='push');toast('Cloud sync active');break;
   case 'resume':player.start([pending.data.resume]);player.seek(pending.data.at);break;
   case 'link':return send(location.origin+'/?list='+v);
   case 'mix':{const m=rails[+v];player.start(ids(m.tracks),0,m.name);break}
   case 'dj':return modal('Sona DJ',field('query','Search your library by artist, title or genre')+'<p>Try “Karan Aujla”, “Punjabi” or “recent”.</p>','Play mix',f=>{
    const q=f.get('query').trim().toLowerCase(),a=q==='recent'?valid(p.history):pool().filter(t=>[t.artist,t.name,t.genre,t.album].join(' ').toLowerCase().includes(q));
    if(!a.length){toast('No matching songs');return false}player.start(ids(a),0,'Sona DJ',true)
   });
   case 'radio':player.start([v,...ids(shuffle(pool().filter(t=>t!==s&&(t.artist===s.artist||t.genre&&t.genre===s.genre))))],0,'Song radio');break;
   case 'hide':p.hiddenSongs=[...new Set([...(p.hiddenSongs||[]),v])];toast('Hidden from mixes');break;
   case 'hidden':return modal('Hidden songs',valid(p.hiddenSongs||[]).map(t=>button('show','Restore '+t.name,t.id)).join('')||'No hidden songs');
   case 'show':p.hiddenSongs=p.hiddenSongs.filter(x=>x!==v);break;
   case 'speed':return modal('Playback speed',[.75,1,1.25,1.5,1.75,2].map(x=>button('rate',x+'×',x)).join(''));
   case 'rate':p.rate=+v;player.audio.playbackRate=p.rate;break;
   case 'private':p.incognito=!p.incognito;break;
   case 'auto':p.auto=!p.auto;break;
   case 'blend':{
    const other=list(v),mine=valid(p.fav).map(t=>t.id);
    if(!mine.length)return toast('Like songs first to make a Blend.');
    const overlap=mine.filter(id=>other.ids.includes(id)).length;
    const copy={name:'Blend · '+other.name,id:crypto.randomUUID(),ids:[...new Set(Array.from({length:Math.max(mine.length,other.ids.length)},(_,i)=>[mine[i],other.ids[i]]).flat().filter(Boolean))]};
    p.lists.unshift(copy);save();go('playlist',copy.id);return toast(overlap+' shared favourites · Blend saved')
   }
   case 'font':p.lyricScale=({24:30,30:36,36:20,20:24})[p.lyricScale]||24;document.documentElement.style.setProperty('--lineSize',p.lyricScale+'px');save();return;
   case 'line':{
    const line=$('#panel .lyr.current')?.textContent;
    if(!line||line.length>600)return toast('Choose a timed lyric first.');
    p.savedLines=[{name:now().name,line},...(p.savedLines||[]).filter(x=>x.line!==line)].slice(0,100);save();return toast('Saved on this device')
   }
   case 'saved':return modal('Saved lyrics',(p.savedLines||[]).map(x=>'<p>'+esc(x.line)+'<br><small>'+esc(x.name)+'</small></p>').join('')||'Save a timed line from Lyrics.');
   case 'stats':case 'recap':{
    const days=a==='stats'?7:Number(v),from=new Date();from.setDate(from.getDate()-days+1);
    const log=Object.entries(p.days||{}).filter(([day])=>day>=from.toLocaleDateString('sv-SE'));
    const times={},artists={},genres={};
    for(const [,tracks] of log)for(const [id,n] of Object.entries(tracks)){
     const t=get(id);if(!t)continue;
     times[id]=(times[id]||0)+n;
     for(const [out,key] of [[artists,t.artist],[genres,t.genre]])if(key&&!Object.hasOwn(Object.prototype,key))out[key]=(out[key]||0)+n
    }
    const top=o=>Object.keys(o).sort((x,y)=>o[y]-o[x]).slice(0,5);
    const summary=Math.round(Object.values(times).reduce((a,b)=>a+b,0)/60)+' min · '+log.length+' listening days';
    const text='My Sona recap · '+days+' days — '+summary+' — '+top(artists).join(', ');
    modal('Your last '+days+' days',button('recap','Week',7)+button('recap','30 days',30)+button('recap','Year',365)+'<p>'+summary+'</p><p>'+esc(top(artists).join(' · '))+'</p><p>'+esc(top(genres).join(' · '))+'</p>'+top(times).map(id=>'<p>'+esc(get(id).name)+' · '+Math.round(times[id]/60)+' min</p>').join('')+'<p>Device listening since Sona 2.0, in 15-second intervals.</p>'+button('alltime','All time')+'<button type="button" class="pill" id="shareRecap">Share recap</button>');
    $('#shareRecap').onclick=async()=>{if(navigator.share)await navigator.share({text});else{await navigator.clipboard.writeText(text);toast('Copied')}};
    return
   }
   case 'alltime':return modal('Listening recap','<p>Top tracks on this device · all time</p>'+pool().filter(x=>p.count[x.id]).sort((a,b)=>p.count[b.id]-p.count[a.id]).slice(0,10).map(x=>'<p>'+esc(x.name)+' · '+p.count[x.id]+' plays</p>').join(''));
   case 'offline':$('#dialog').close();return go('downloads');
   case 'single':
    if(!s||pendingCopies.has(v)||offlineIds.has(v))return;
    if(p.wifi&&navigator.connection?.type!=='wifi')throw Error('Wi-Fi cannot be confirmed. Check Downloads settings.');
    toast('Downloading '+s.name+'…');await copyTrack(s);return toast('Saved to Downloads');
   case 'play':player.start([v]);break;
   case 'remove':await copyTrack(offlineTracks.find(t=>t.id===v)||s,true);return toast('Download removed');
   case 'stop':stop=true;break;
   case 'wifi':p.wifi=!p.wifi;save();return render();
   case 'batch':$('#dialog').close();return download(v==='fav'?valid(p.fav):visible.slice());
  }
  $('#dialog').close();save();render()
 }
 if(p.lyricScale)document.documentElement.style.setProperty('--lineSize',p.lyricScale+'px');
 window.plus={busy:()=>downloading,buttons,homePlus,action:v=>action(v).catch(report),share:(l,r)=>share(l,r).catch(report),open:()=>openLink().catch(report),remote:()=>remote?[remote]:[],radio:()=>ids(shuffle(pool().filter(x=>!p.queue.includes(x.id)))).slice(0,20)}
})();
