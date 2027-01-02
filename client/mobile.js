(()=>{
 const mobile=matchMedia('(max-width:760px)'),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const root=document.documentElement,main=$('#main'),tabs=$('#tabs');
 let mood='',timer,groups=[],mix=[],index=1,paused=false;
 const modes={'Feel good':/happy|feel good|pop|upbeat|sunshine|joy/i,Romance:/romanc|love|dil|ishq|pyaar|pyar|mohabbat/i,Relax:/acoustic|chill|lofi|soft|relax|aahista|sukoon/i,Party:/dance|party|club|disco|remix|edm/i,Punjabi:/punjab|aujl|diljit|ਬ/i,Bollywood:/bollywood|hindi|filmi/i};
 paths.trend='M3 10a9 9 0 1 1 3 9M2 17l7-7 4 4 6-7m-6 0h6v6';
 paths.radio='M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0';
 paths.shelf='M6 3h15v15H6ZM3 6v15h15M15 7v6a2 2 0 1 1-2-2h2m0-4h3';
 const header=document.createElement('div');header.className='fastLinks';
 header.innerHTML=btn('nav','recent','Recently played','recent')+btn('nav','trend','Quick picks','picks')+btn('nav','artists','Artists','artists');
 $('#mobset').before(header);
 const artFor=t=>t.art?'<img alt="" decoding="async" src="'+esc(t.art)+'">':'<span class="noArt">'+icon('songs',30)+'</span>';
 const profiles=[
  {key:'Romance',test:/romanc|love|dil|ishq|pyaar|pyar|mohabbat|romantic/i,eyebrow:'A little love in your queue',title:'Made for your romantic mood 💞'},
  {key:'Punjabi',test:/punjab|aujl|diljit|sidhu|karan|ਗਾਣਾ|ਪੰਜਾਬ/i,eyebrow:'Your Punjabi energy, on repeat',title:'Punjabi that feels like you 🔥'},
  {key:'Bollywood',test:/bollywood|hindi|filmi|arijit|lata|kishore/i,eyebrow:'Your comfort-film soundtrack',title:'Bollywood comfort zone 🎬'},
  {key:'Party',test:/dance|party|club|disco|remix|edm|bhangra/i,eyebrow:'Turn it up — this is your moment',title:'Your high-energy rotation ⚡'},
  {key:'Relax',test:/acoustic|chill|lofi|soft|relax|aahista|sukoon|slow/i,eyebrow:'A softer side of your library',title:'Your slow-down soundtrack 🌙'},
  {key:'Feel good',test:/happy|feel good|pop|upbeat|sunshine|joy|good vibes/i,eyebrow:'The songs that lift you up',title:'Your feel-good favourites ✨'}
 ];
 const describe=(base,selected)=>{
  const text=t=>[t.genre,t.name,t.album,t.artist,t.primaryArtist].filter(Boolean).join(' ');
  const chosen=selected?profiles.find(x=>x.key===selected):null;
  const counts={};base.forEach(t=>{const a=t.primaryArtist||credits(t.artist||'')[0];if(a)counts[a]=(counts[a]||0)+1});
  const top=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
  const profile=chosen||profiles.find(x=>base.filter(t=>x.test.test(text(t))).length>=2)||profiles[0];
  let tracks=base.filter(t=>profile.test.test(text(t)));
  if(top&&top[1]>=2&&!selected){tracks=base.filter(t=>(t.primaryArtist||credits(t.artist||'')[0])===top[0]);return {eyebrow:'Your personal rotation',title:top[0]+' on repeat 🎧',tracks,profile};}
  return {eyebrow:profile.eyebrow,title:profile.title,tracks:tracks.length>=2?tracks:base,profile};
 };
 function home(){
  const ranked=globalThis.sonaDiscovery?.ranked()||[],base=[...new Map([...ranked,...songs()].filter(t=>!p.hiddenSongs?.includes(t.id)).map(t=>[t.id,t])).values()];
  if(!base.length)return '';
  const match=(t,k)=>modes[k].test([t.genre,t.name,t.album,t.artist].join(' '));
  const pool=mood?base.filter(t=>match(t,mood)):base;
  mix=pool.length?pool:base;
  const personal=describe(mix,mood);
  const themed=personal.tracks.length?personal.tracks:mix;
  const covers=mix.filter(t=>t.art),slides=(covers.length>=3?covers:mix).slice(0,9);
  index=slides.length>2?1:0;
  const chips='<div class="moodStrip">'+btn('mixshuffle','shuffle','Shuffle library')+Object.keys(modes).map(k=>'<button data-mood="'+k+'" aria-pressed="'+(mood===k)+'">'+k+'</button>').join('')+'</div>';
  const hero='<section class="coverStage" aria-label="Music discoveries"><div class="coverStrip">'+slides.map(t=>'<button '+attr('song',t.id)+' aria-label="Play '+esc(t.name)+'">'+artFor(t)+textBlock(t,t.primaryArtist||t.artist)+'</button>').join('')+'</div><button class="rotateControl" aria-label="Pause automatic slides">'+icon('pause',13)+'</button></section>';
  groups=profiles.map(profile=>{const tracks=mix.filter(t=>profile.test.test([t.genre,t.name,t.album,t.artist,t.primaryArtist].filter(Boolean).join(' ')));return {artist:profile.title,t:tracks[0],tracks,profile};}).filter(g=>g.t).slice(0,6);
  if(!groups.length)groups=[{artist:personal.title,t:themed[0],tracks:themed,profile:personal.profile}];
  const feature=themed[0]||mix[0];
  return '<div class="mobileFeed">'+(showHome('moods')?chips:'')+(showHome('banner')?hero:'')+(showHome('personalized')?(
  '<div class="season">'+artFor(feature)+'<div><small>'+esc(personal.eyebrow)+'</small><h2>'+esc(personal.title)+'</h2></div></div>'+ 
  '<div class="artistMixes">'+groups.map(({artist,t},i)=>'<button data-mix="'+i+'">'+artFor(t)+'<b>'+esc(artist)+'</b><small>'+esc((t.primaryArtist||t.artist||'').split(',')[0])+'</small></button>').join('')+'</div>'+ 
  '<div class="sectionhead"><h2>'+esc(personal.title)+'</h2><button data-mix="all" aria-label="Play personalised mix">'+icon('play',16)+'</button></div>'+themed.slice(0,5).map((t,i)=>'<div class="mixRow"><button '+attr('song',t.id)+'>'+art(t)+textBlock(t,t.primaryArtist||t.artist)+'</button>'+btn('more','more','More options for '+t.name,t.id)+'</div>').join('')):'')+'</div>'
 }
 // The buttons are rebuilt on each render. Keep the lens on their stable parent.
 function alignLens(){
  const current=tabs.querySelector('.navitem.active');
  if(!mobile.matches||!current||!current.offsetWidth){
   tabs.removeAttribute('data-lens');
   return;
  }
  tabs.style.setProperty('--lens-x',current.offsetLeft+'px');
  tabs.style.setProperty('--lens-width',current.offsetWidth+'px');
  tabs.setAttribute('data-lens','');
 }
 const lensObserver=typeof ResizeObserver==='function'?new ResizeObserver(alignLens):null;
 if(!lensObserver)window.addEventListener('resize',alignLens);
 function watchLens(){
  lensObserver?.disconnect();
  const current=tabs.querySelector('.navitem.active');
  if(current)lensObserver?.observe(current);
  alignLens();
 }
 function mount(){
  clearInterval(timer);root.classList.toggle('mobileHome',page==='home');
  if(!mobile.matches)return;
  root.classList.remove('miniNav');
  main.scrollLeft=0;
  for(const b of tabs.children){
   const label=b.querySelector('span').textContent;
   b.setAttribute('aria-label',label);
   const glyph={shared:'radio',library:'shelf',playlists:'more'}[b.dataset.val];
   if(glyph)b.querySelector('svg').outerHTML=icon(glyph,20)
  }
  watchLens();
  const rail=$('.coverStrip');if(!rail)return;
  rail.querySelectorAll('img').forEach(img=>{img.onerror=()=>{img.hidden=true}});
  const cards=[...rail.children],control=$('.rotateControl');
  function show(n,smooth=true){
   index=(n+cards.length)%cards.length;const el=cards[index];
   const left=el.getBoundingClientRect().left-rail.getBoundingClientRect().left+rail.scrollLeft-(rail.clientWidth-el.offsetWidth)/2;
   rail.scrollTo({left,behavior:smooth&&!motion.matches?'smooth':'instant'});
  }
  show(index,false);
  let touching=false;
  rail.onscroll=()=>{const middle=rail.getBoundingClientRect().left+rail.clientWidth/2;let nearest=Infinity;cards.forEach((el,i)=>{const rect=el.getBoundingClientRect(),distance=Math.abs(rect.left+rect.width/2-middle);if(distance<nearest){nearest=distance;index=i}})};
  rail.onpointerdown=()=>touching=true;rail.onpointerup=rail.onpointercancel=()=>touching=false;
  function toggle(){control.innerHTML=icon(paused?'play':'pause',13);control.setAttribute('aria-label',paused?'Resume automatic slides':'Pause automatic slides')}
  toggle();control.hidden=studioHome.hero?.autoplay===false||motion.matches||cards.length<2;control.onclick=()=>{paused=!paused;toggle()};
  if(studioHome.hero?.autoplay!==false)timer=setInterval(()=>{if(!paused&&!motion.matches&&!touching&&!document.hidden&&main.scrollTop<rail.clientHeight&&!rail.matches(':focus-within')&&!panel&&$('#menu').hidden&&$('#expanded').hidden&&!$('dialog[open]'))show(index+1)},(studioHome.hero?.carouselSeconds||5.5)*1000);
 }
 // Only the main vertical scroller may move; local carousels have their own scroll containers.
 main.addEventListener('scroll',()=>{if(mobile.matches&&main.scrollLeft!==0)main.scrollLeft=0},{passive:true});
 window.addEventListener('scroll',()=>{if(mobile.matches&&(!window.visualViewport||Math.abs(window.visualViewport.scale-1)<.01)&&(window.scrollX||window.scrollY))window.scrollTo(0,0)},{passive:true});
 document.addEventListener('click',e=>{
  if(!mobile.matches)return;
  const b=e.target.closest('[data-mood],[data-mix]');
  if(!b)return;
  if(b.hasAttribute('data-mood')){
   const k=b.dataset.mood;mood=mood===k?'':k;const pos=$('.moodStrip').scrollLeft;render();$('.moodStrip').scrollLeft=pos;
   if(mood&&!mix.some(t=>modes[mood].test([t.genre,t.name,t.album,t.artist].join(' '))))toast('No matching tracks yet. Showing your library.');return
  }
  const g=groups[b.dataset.mix];player.start(ids(g?.tracks||mix),0,g?g.artist+' Mix':'Song mixes')
 },true);
 mobile.addEventListener('change',()=>{root.classList.remove('miniNav');render()});
 globalThis.mobileSona={home,mount,enabled:()=>mobile.matches};
 if(document.readyState!=='loading')render();
})();
