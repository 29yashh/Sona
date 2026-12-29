(()=>{
 let state={items:[],preferences:{}},mounted,rotate,lastSync='',pending=false;
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const enabled=()=>state.preferences.enabled===true&&tracking();
 async function call(body){const r=await fetch('/api/discovery',body?{method:'POST',headers:{'content-type':'application/json','x-sona-edit':'1'},body:JSON.stringify(body)}:{cache:'no-store'});const x=await r.json();if(!r.ok)throw Error(x.error||'Discovery unavailable');return x}
 const ranked=()=>enabled()?state.items.map(x=>get(x.id)).filter(s=>s&&!p.hiddenSongs?.includes(s.id)):[];
 async function refresh(){
  if(pending||p.incognito)return;pending=true;
  try{state=await call();if(page==='home')render()}catch{}finally{pending=false}
 }
 async function syncPreferences(force=false){
  if(!enabled())return;
  const body={action:'preferences',...state.preferences,fav:p.fav,hidden:p.hiddenSongs||[],followed:p.followed||[]};
  const stamp=JSON.stringify(body);if(!force&&stamp===lastSync)return;
  await call(body);lastSync=stamp;await refresh()
 }
 function event(event,t,seconds){if(enabled()&&t?.shared)call({event,id:t.id,seconds}).catch(()=>{})}
 function home(){
  const a=ranked(),fallback=songs().filter(s=>!p.hiddenSongs?.includes(s.id)),slides=(a.length?a:fallback).slice(0,6);
  if(!slides.length)return '';
  const banner='<section class="discoveryHero" aria-label="Music discoveries"><div class="discoveryRail" tabindex="0" aria-label="Swipe to explore songs">'+slides.map((s,i)=>'<article class="discoverySlide">'+(s.art?'<img src="'+esc(s.art)+'" alt="" loading="'+(i?'lazy':'eager')+'">':'<span class="discoveryBlank">'+icon('songs',64)+'</span>')+'<div><small>'+(enabled()?'Selected for you':'Discover Sona')+'</small><h2>'+esc(s.name)+'</h2><p>'+esc(s.artist)+'</p>'+pill('song','play','Play',s.id,'accent')+'</div></article>').join('')+'</div><div class="discoveryControls"><button data-discovery="prev" aria-label="Previous suggestion">Previous</button><span aria-live="polite" id="discoveryPosition">1 / '+slides.length+'</span><button data-discovery="next" aria-label="Next suggestion">Next</button><button data-discovery="pause" aria-pressed="false">Pause rotation</button></div></section>';
  const cards=items=>'<div class="grid rail">'+items.map(s=>'<div>'+card(s)+'<small class="discoveryReason">'+esc(state.items.find(x=>x.id===s.id)?.reason||'From your catalogue')+'</small></div>').join('')+'</div>';
  const genres=[...new Set(a.map(t=>t.genre).filter(Boolean))].slice(0,2);
  return (showHome('banner')?banner:'')+(showHome('personalized')?(a.length?section('Made for You')+cards(a.slice(0,8))+genres.map(g=>{const tracks=a.filter(t=>t.genre===g).slice(0,6);return tracks.length>2?section(g+' · Your mix')+cards(tracks):''}).join(''):'<p class="discoveryIntro">'+(state.preferences.enabled===false?'Personalization is off.':"Build a home page around your listening.")+' <button data-discovery="settings" class="link">Discovery settings</button></p>'):'')
 }
 function mount(){
  clearInterval(rotate);mounted=document.querySelector('.discoveryRail');if(!mounted)return;
  let hold=false,paused=false,index=0,down;
  const slides=[...mounted.children],position=$('#discoveryPosition'),pause=document.querySelector('[data-discovery=pause]');
  function move(step){index=(index+step+slides.length)%slides.length;mounted.scrollTo({left:slides[index].offsetLeft-mounted.offsetLeft,behavior:reduced()?'instant':'smooth'})}
  mounted.addEventListener('scroll',()=>{index=Math.round(mounted.scrollLeft/Math.max(mounted.clientWidth,1));position.textContent=(index+1)+' / '+slides.length},{passive:true});
  mounted.onpointerdown=()=>{hold=true};mounted.onpointerup=()=>{hold=false};mounted.onpointercancel=()=>hold=false;
  mounted.onmouseenter=()=>hold=true;mounted.onmouseleave=()=>hold=false;
  mounted.onfocusin=()=>hold=true;mounted.onfocusout=()=>hold=false;
  mounted.onkeydown=e=>{if(e.key==='ArrowRight'){e.preventDefault();move(1)}if(e.key==='ArrowLeft'){e.preventDefault();move(-1)}};
  document.querySelector('[data-discovery=prev]').onclick=()=>move(-1);document.querySelector('[data-discovery=next]').onclick=()=>move(1);
  pause.onclick=()=>{paused=!paused;pause.setAttribute('aria-pressed',String(paused));pause.textContent=paused?'Resume rotation':'Pause rotation'};
  mounted.querySelectorAll('img').forEach(img=>img.onerror=()=>{img.hidden=true});
  pause.hidden=studioHome.hero?.autoplay===false;
  if(studioHome.hero?.autoplay!==false&&!reduced())rotate=setInterval(()=>{if(!document.hidden&&!hold&&!paused&&page==='home'&&!document.querySelector('dialog[open]'))move(1)},(studioHome.hero?.carouselSeconds||6.5)*1000);
  if(enabled())slides.forEach((_,i)=>event('impression',ranked()[i]));
 }
 async function settings(){
  try{
   const x=await call();state=x;
   const genres=[...new Set(songs().map(t=>t.genre).filter(Boolean))].sort();
   modal('Discovery preferences','<p>Enable account-based recommendations using plays, skips, completion time, favourites and followed artists. Only your account can read this profile. Turning it off deletes the discovery listening history. Your library stays saved.</p><label><input type="checkbox" name="discoveryEnabled" '+(x.preferences.enabled?'checked':'')+'> Personalize my home page</label><fieldset><legend>Favourite genres (optional)</legend>'+genres.slice(0,30).map(g=>'<label><input type="checkbox" name="discoveryGenre" value="'+esc(g)+'" '+(x.preferences.genres?.includes(g)?'checked':'')+'> '+esc(g)+'</label>').join('')+'</fieldset><p>Updated '+esc(x.generated?new Date(x.generated).toLocaleString():'after you enable personalization')+'</p><button class="pill accent" type="button" data-discovery="save">Save preferences</button> <button class="pill" type="button" data-discovery="refresh">Refresh now</button>');
  }catch(e){toast(e.message)}
 }
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-discovery]');if(!b)return;const action=b.dataset.discovery;
  try{
   if(action==='settings')return settings();
   if(action==='save'){
    b.disabled=true;
    const body={action:'preferences',enabled:!!document.querySelector('[name=discoveryEnabled]:checked'),genres:[...document.querySelectorAll('[name=discoveryGenre]:checked')].map(x=>x.value),fav:p.fav,hidden:p.hiddenSongs||[],followed:p.followed||[]};
    await call(body);$('#dialog').close();await refresh();toast('Discovery preferences saved')
   }
   if(action==='refresh'){await call({action:'refresh'});await refresh();toast('Recommendations refreshed')}
  }catch(e){toast(e.message)}finally{b.disabled=false}
 });
 globalThis.sonaDiscovery={ranked,home,mount,event,refresh};
 window.addEventListener('load',refresh);window.addEventListener('online',refresh);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 setInterval(()=>{if(!document.hidden)refresh()},900000);
 setInterval(()=>{if(!document.hidden)syncPreferences().catch(()=>{})},30000);
})();
