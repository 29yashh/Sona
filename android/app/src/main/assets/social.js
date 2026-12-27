(()=>{
 if(window.top!==window||!window.SonaNative||window.sonaSocialReady)return;
 window.sonaSocialReady=true;
 let busy=false,timer;
 const finish=(message='')=>{
  clearTimeout(timer);busy=false;
  const note=document.querySelector('#nativeStatus');
  if(note)note.textContent=message;
 };
 SonaNative.onmessage=e=>finish(e.data);
 function mount(){
  const dialog=document.querySelector('#shareCard[open]');
  const row=dialog?.querySelector('.cardActions'),save=row?.querySelector('#saveCard');
  if(!save||row.querySelector('.nativeRow'))return;
  const strip=document.createElement('div');
  strip.className='nativeRow';
  strip.style.cssText='display:flex;width:100%;justify-content:center;gap:10px;flex-wrap:wrap';
  row.prepend(strip);
  const note=document.createElement('small');note.id='nativeStatus';note.setAttribute('role','status');
  row.before(note);
  const helper=dialog.querySelector('small:not(#nativeStatus)');
  function sync(){
   for(const b of strip.children)b.disabled=save.disabled;
   if(helper?.textContent.includes('gallery'))helper.hidden=true;
   else if(helper)helper.hidden=false;
  }
  function dispatch(target){
   const canvas=dialog.querySelector('canvas');
   if(!canvas||save.disabled||busy)return;
   busy=true;note.textContent='Preparing card…';
   timer=setTimeout(()=>finish('Try sharing again.'),15000);
   try{
    canvas.toBlob(blob=>{
     if(!blob||!dialog.open||!canvas.isConnected){finish();return}
     const reader=new FileReader();
     reader.onload=()=>SonaNative.postMessage(target+'|'+reader.result.split(',')[1]);
     reader.onerror=()=>finish('Could not read the card.');
     reader.readAsDataURL(blob)
    },'image/png')
   }catch{finish('Unable to export this image.')}
  }
  for(const [target,label,bg,fg] of [
   ['instagram','Instagram Stories','linear-gradient(125deg,#bf372d,#bd106b,#632dc7)','white'],
   ['snapchat','Snapchat','#fffc00','#171717'],
   ['share','More apps','#39393e','white']]){
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.style.cssText='min-height:46px;background:'+bg+';color:'+fg;
    b.onclick=()=>dispatch(target);strip.appendChild(b);
  }
  row.querySelector('#sendCard').style.display='none';
  save.addEventListener('click',e=>{e.stopImmediatePropagation();e.preventDefault();dispatch('save')},true);
  new MutationObserver(sync).observe(save,{attributes:true,attributeFilter:['disabled']});sync();
 }
 const dialog=document.querySelector('#shareCard');
 if(dialog){new MutationObserver(mount).observe(dialog,{childList:true,attributes:true,attributeFilter:['open']});mount()}
})();

// Check for new published web builds without interrupting a track or upload.
(()=>{
 if(window.top!==window||location.pathname!=='/'||!navigator.serviceWorker||window.sonaCheckInstalled)return;
 window.sonaCheckInstalled=true;
 const sw=navigator.serviceWorker;
 let last=0,controlled=!!sw.controller;
 function offer(){
  if(document.querySelector('#sonaRefresh'))return;
  const button=document.createElement('button');
  button.id='sonaRefresh';
  button.textContent='Sona update available · Reload';
  button.style.cssText='position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:99999;border-radius:24px;padding:12px 18px;color:white;background:#36303f;white-space:nowrap;box-shadow:0 4px 16px #0006';
  button.onclick=()=>location.reload();
  document.body.append(button)
 }
 sw.addEventListener('controllerchange',()=>{if(controlled)offer();controlled=true});
 async function check(){
  if(document.hidden||!navigator.onLine||Date.now()-last<60000)return;
  last=Date.now();
  try{
   const r=await sw.getRegistration();
   if(r)await r.update()
  }catch{}
 }
 document.addEventListener('visibilitychange',check);
 setInterval(check,300000);check()
})();
