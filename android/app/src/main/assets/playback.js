(()=>{
 if(!window.SonaPlayback||window.sonaControls||typeof player==='undefined')return;
 let last='',key='',cover='',started=false;
 const watched=new WeakSet();
 function update(force=false){
  const a=player.audio,s=now();
  if(!watched.has(a)){
   watched.add(a);
   for(const event of ['playing','pause','seeked','durationchange','ended','emptied','ratechange','timeupdate'])
    a.addEventListener(event,()=>{if(a===player.audio)update(event!=='timeupdate')});
  }
  if(!s){
   if(started)SonaPlayback.postMessage('{}');
   started=false;key=last=cover='';return
  }
  if(!a.paused)started=true;
  if(!started)return;
  const k=JSON.stringify([s.id,s.art]);
  if(k!==key){
   key=k;cover='';
   if(s.art){
    const img=new Image();img.crossOrigin='anonymous';
    img.onload=()=>{
     if(k!==key)return;
     try{
      const c=document.createElement('canvas');c.width=c.height=288;
      c.getContext('2d').drawImage(img,0,0,288,288);
      cover=c.toDataURL('image/jpeg',.8).split(',')[1];update(true)
     }catch{}
    };
    img.src=s.art
   }
  }
  const sig=JSON.stringify([s.id,s.name,s.artist,a.paused,Math.floor(a.currentTime/10),cover.length]);
  if(!force&&last===sig)return;
  const changed=last!==sig;last=sig;
  SonaPlayback.postMessage(JSON.stringify({id:String(s.id),title:s.name,artist:s.artist,album:s.album,
   playing:!a.paused,position:Math.round(a.currentTime*1000),duration:Math.round(player.duration()*1000),
   rate:a.playbackRate,cover:changed||force?cover:''}))
 }
 window.sonaControls=(action,ms)=>{
  if(!now())return;
  switch(action){
   case 'play':player.play();break;
   case 'pause':player.pause();break;
   case 'next':player.next();break;
   case 'prev':player.prev();break;
   case 'seek':player.seek(ms/1000);break;
  }
  update(true)
 };
 update();
 // Crossfades alternate between two detached audio elements.
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...args){
  const result=play.apply(this,args);
  if(this===player.audio)update(true);
  return result
 };
 addEventListener('pageshow',()=>update(true));
})();
