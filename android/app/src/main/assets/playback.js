(()=>{
 if(window.top!==window||!window.SonaPlayback||window.sonaBridgeReady)return;
 window.sonaBridgeReady=true;
 let last='',key='',cover='',started=false,native=false,waiting=false;
 const watched=new WeakSet();
 function ready(){return typeof player!=='undefined'&&typeof now==='function'&&typeof p!=='undefined'&&typeof get==='function'}
 function post(value){try{SonaPlayback.postMessage(JSON.stringify(value))}catch(e){console.warn('Sona media bridge',e)}}
 function update(force=false){
  if(!ready()||native)return;
  const a=player.audio,s=now();
  if(!a)return;
  if(!watched.has(a)){
   watched.add(a);
   for(const event of ['play','playing','pause','seeked','durationchange','ended','emptied','ratechange','timeupdate','loadedmetadata'])
    a.addEventListener(event,()=>{if(a===player.audio)update(event!=='timeupdate')});
  }
  if(!s){if(started)post({});started=false;key=last=cover='';return}
  if(!a.paused)started=true;
  if(!started)return;
  const k=JSON.stringify([s.id,s.art]);
  if(k!==key){
   key=k;cover='';
   if(s.art){const img=new Image();img.crossOrigin='anonymous';
    img.onload=()=>{if(k!==key)return;try{const c=document.createElement('canvas');c.width=c.height=288;c.getContext('2d').drawImage(img,0,0,288,288);cover=c.toDataURL('image/jpeg',.8).split(',')[1];update(true)}catch{}};
    img.src=s.art}
  }
  const sig=JSON.stringify([s.id,s.name,s.artist,a.paused,Math.floor(a.currentTime/5),cover.length,a.playbackRate]);
  if(!force&&last===sig)return;
  last=sig;
  post({id:String(s.id),title:s.name,artist:s.artist,album:s.album,playing:!a.paused&&!a.ended,
   position:Math.round((a.currentTime||0)*1000),duration:Math.round((player.duration()||0)*1000),rate:a.playbackRate,cover})
 }
 function cloud(t){
  if(!t)return '';
  try{const u=new URL(t.source,location.href);return u.origin===location.origin&&u.pathname.startsWith('/api/music/audio/')?u.href:''}catch{return ''}
 }
 window.sonaControls=(action,ms)=>{
  if(!ready()||native||!now())return;
  switch(action){case 'play':player.play();break;case 'pause':player.pause();break;case 'next':player.next();break;case 'prev':player.prev();break;case 'seek':player.seek(ms/1000);break}
  update(true)
 };
 // The native service takes over only published, same-origin audio. Do not
 // hand off blob URLs or alter local-only tracks, or a paused session.
 window.sonaBackground=()=>{
  if(!ready()||native||waiting||!now()||player.audio.paused||player.audio.ended||!cloud(now()))return;
  if(navigator.onLine===false)return;
  // Keep the existing queue and only extend it when the listener has enabled radio.
  if(p.auto&&!p.repeat&&p.queue.length<2000&&window.plus?.radio){
   const extra=window.plus.radio().filter(id=>cloud(get(id)));
   if(extra.length){p.queue.push(...extra.slice(0,2000-p.queue.length));save()}
  }
  const s=now(),a=player.audio,queue=p.queue.slice(0,2000).map((id,index)=>{
   const t=get(id);return {id:String(id),index,title:String(t?.name||'Sona').slice(0,240),artist:String(t?.artist||'').slice(0,240),
    album:String(t?.album||'').slice(0,240),url:t?cloud(t):'',duration:Math.round((t?.duration||0)*1000)}
  });
  if(!queue[p.pos]?.url)return;
  waiting=true;native=true;
  post({type:'background',id:String(s.id),index:p.pos,queue,repeat:p.repeat||0,sleep:player.sleep||0,
   position:Math.round((a.currentTime||0)*1000),duration:Math.round((player.duration()||0)*1000),rate:a.playbackRate||1,volume:p.volume,cover});
  player.pause();waiting=false;
 };
 window.sonaForeground=s=>{
  if(!ready()||!native)return;
  native=false;waiting=false;last='';
  const i=Number(s.index),id=String(s.id||'');
  if(Number.isInteger(i)&&String(p.queue[i])===id)p.pos=i;
  else{const match=p.queue.findIndex(x=>String(x)===id);if(match>=0)p.pos=match}
  if(Array.isArray(s.played)&&!p.incognito){for(const id of s.played){if(!get(id)||(s.playing&&String(id)===String(now()?.id)))continue;p.history=[id,...p.history.filter(x=>x!==id)].slice(0,300);p.count[id]=(p.count[id]||0)+1}save()}
  if(s.sleep===0&&player.sleep)player.timer(0);
  player.load(!!s.playing,Math.max(0,Number(s.position)||0)/1000);
  update(true);
 };
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...args){const result=play.apply(this,args);if(ready()&&this===player.audio){update(true);Promise.resolve(result).then(()=>update(true),()=>update(true))}return result};
 function connect(){if(!ready()){setTimeout(connect,250);return}update(true)}
 connect();
 addEventListener('pageshow',()=>update(true));
 document.addEventListener('visibilitychange',()=>update(true));
})();
