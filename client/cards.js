'use strict';
function cardLines(text){
 const lines=[];
 for(const raw of text.split(/\r?\n/)){
  const body=raw.replace(/\[[^\]]*\]/g,'').trim();
  if(!body)continue;
  const stamps=[...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
  if(!stamps.length)lines.push({body,time:null});
  for(const m of stamps)lines.push({body,time:60*Number(m[1])+Number(m[2])});
 }
 return lines.sort((a,b)=>(a.time??Infinity)-(b.time??Infinity))
}
function activeLine(lines,t){
 let lo=0,hi=lines.length;
 while(lo<hi){const mid=(hi+lo)>>1;if((lines[mid].time??Infinity)<=t)lo=mid+1;else hi=mid}
 return Math.max(0,lo-1)
}
function availableText(s){
 return publicText.get(s.id)?.lyrics||p.lyrics[s.id]||s.lyrics||fetchedLyrics.get(s.id)||''
}
async function loadCardLines(s){
 if(s.shared&&s.lyricVersion&&publicText.get(s.id)?.version!==s.lyricVersion){
  try{const data=await window.sharedLyrics.read(s.id);if(get(s.id)===s)publicText.set(s.id,data)}catch{}
 }
 return cardLines(availableText(s)||await window.sonaLyrics.cached(s))
}
let peekLines=[],peekIndex=-1,peekToken=0;
async function updatePeek(s){
 const el=$('#peekText');if(!el||!s)return;
 const token=++peekToken;
 const lines=await loadCardLines(s);
 if(token!==peekToken||!el.isConnected)return;
 peekLines=lines;peekIndex=-1;
 if(!lines.length)el.textContent='Open lyrics to find or add words';
 else paintPeek(player.audio.currentTime)
}
function paintPeek(t){
 if(!peekLines.length)return;
 const n=activeLine(peekLines,t);
 if(n===peekIndex)return;
 const el=$('#peekText');if(!el)return;
 peekIndex=n;
 el.innerHTML=peekLines.slice(n,n+4).map(line=>'<span class="'+(line===peekLines[n]?'lit':'')+'">'+esc(line.body)+'</span>').join('')
}
function wrapCard(ctx,text,width){
 const result=[];
 for(const paragraph of text.split('\n')){
  let line='';
  for(const word of paragraph.split(/\s+/)){
   const next=line?line+' '+word:word;
   if(ctx.measureText(next).width<=width){line=next;continue}
   if(line)result.push(line);
   line=word;
   if(ctx.measureText(word).width>width){
    line='';
    const units=Intl.Segmenter?new Intl.Segmenter().segment(word):Array.from(word);
    for(const unit of units){
     const ch=unit.segment||unit;
     if(ctx.measureText(line+ch).width>width){result.push(line);line=''}
     line+=ch
    }
   }
  }
  if(line)result.push(line)
 }
 return result
}
function paintCard(canvas,s,img,quote,tone,style,mark=null){
 const c=canvas.getContext('2d'),w=720,h=1280;
 c.imageSmoothingQuality='high';
 const gradient=(x,y,a,b,stops)=>{
  const g=c.createLinearGradient(x,y,a,b);
  for(const [p,color] of stops)g.addColorStop(p,color);
  return g
 };
 function rect(x,y,width,height,r,fill){
  c.beginPath();c.roundRect(x,y,width,height,r);c.fillStyle=fill;c.fill()
 }
 const midnight=style===2,photo=!style&&img;
 c.fillStyle=midnight?gradient(0,0,w,h,[[0,'#3b3559'],[.56,'#17152c'],[1,'#0d0c18']]):tone;
 c.fillRect(0,0,w,h);
 if(photo){
  // Fill the story without stretching the square cover.
  const scale=Math.max((w+48)/img.naturalWidth,(h+48)/img.naturalHeight);
  const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
  c.save();c.filter=quote?'blur(7px)':'blur(2px)';c.drawImage(img,(w-iw)/2,(h-ih)/2,iw,ih);c.restore()
 }
 c.fillStyle=photo?gradient(0,0,0,h,[[0,'#08051030'],[.36,'#08051008'],[.8,'#08051024'],[1,'#08051068']]):
  gradient(0,0,w*.7,h,[[0,'#00000026'],[.62,'#ffffff18'],[1,'#00000038']]);
 c.fillRect(0,0,w,h);
 function cover(x,y,size,r){
  c.save();c.beginPath();c.roundRect(x,y,size,size,r);c.clip();
  if(img){
   const d=Math.min(img.naturalWidth,img.naturalHeight);
   c.drawImage(img,(img.naturalWidth-d)/2,(img.naturalHeight-d)/2,d,d,x,y,size,size)
  }else{
   c.fillStyle=gradient(x,y,x+size,y+size,[[0,tone],[1,'#ffffff30']]);c.fillRect(x,y,size,size);
   c.fillStyle='white';c.font='bold '+size*.44+'px sans-serif';c.textAlign='center';c.fillText('♫',x+size/2,y+size*.64)
  }
  c.restore()
 }
 function font(size,weight=700){c.font=weight+' '+size+'px Inter, system-ui, sans-serif'}
 function label(text,x,y,size,width,alpha=1,weight=700){
  let str=String(text||'').trim();font(size,weight);
  while(size>17&&c.measureText(str).width>width)font(--size,weight);
  if(c.measureText(str).width>width){
   const units=Intl.Segmenter?Array.from(new Intl.Segmenter().segment(str),v=>v.segment):Array.from(str);
   while(units.length&&c.measureText(units.join('')+'…').width>width)units.pop();
   str=units.join('').trimEnd()+'…'
  }
  c.fillStyle='rgba(255,255,255,'+alpha+')';c.fillText(str,x,y)
 }
 function brand(x,y){
  if(mark)c.drawImage(mark,x,y-15,30,30);
  label('Sona',x+33,y+7,21,112)
 }
 function panel(x,y,width,height){
  c.save();c.shadowColor='#00000038';c.shadowBlur=38;c.shadowOffsetY=14;
  const fill=gradient(x,y,x+width*.35,y+height,photo?
   [[0,quote?'#090710b0':'#09071087'],[.62,'#060409a3'],[1,'#050407d1']]:
   [[0,'#07050e68'],[1,'#07050e52']]);
  rect(x,y,width,height,24,fill);c.restore()
 }
 if(!quote){
  panel(120,315,480,650);
  cover(142,337,436,12);
  label(s.name,142,827,33,436);
  label(s.artist,142,872,29,436,.79,400);
  brand(143,929)
 }else{
  const x=90,y=370,pad=26,width=540;
  panel(x,y,width,width);
  cover(x+pad,y+pad,52,10);
  label(s.name,x+92,y+47,20,420);
  label(s.artist,x+92,y+72,18,420,.84,400);
  const indic=/[\u0900-\u0dff]/.test(quote),spacing=indic?1.49:1.21;
  let size=68,rows;
  for(;size>=20;size--){
   font(size);rows=wrapCard(c,quote,width-2*pad);
   if(rows.length*size*spacing<=346)break
  }
  if(size<20)return false;
  const step=size*spacing,top=y+104+(346-rows.length*step)/2;
  c.fillStyle='white';
  rows.forEach((line,i)=>c.fillText(line,x+pad,top+i*step+size*(indic?1.04:.95)));
  brand(x+pad,y+width-39)
 }
 return true
}
async function shareCard(s,lyrics=false){
 if(!s)return;
 const dlg=$('#shareCard');
 dlg.innerHTML=`<header><h2>Share card</h2><button aria-label="Close" id="dismissCard">×</button></header>
 <div class="cardTabs"><button>Song</button><button>Lyrics</button></div>
 <div class="cardBody"><canvas width="720" height="1280" aria-label="Card preview"></canvas>
 <div id="chooseLines" hidden><strong>Choose up to 6 lines</strong><div id="choices"></div></div></div>
 <div class="cardStyles"><button>Artwork</button><button>Colour</button><button>Midnight</button></div>
 <small role="status">Preparing preview…</small>
 <div class="cardActions"><button id="sendCard">Share</button><button id="saveCard">Save PNG</button>${s.shared?'<button id="linkCard">Copy link</button>':''}</div>`;
 dlg.showModal();dlg.onclose=()=>{if(!dlg.open)dlg.replaceChildren()};
 const canvas=dlg.querySelector('canvas'),status=dlg.querySelector('small'),send=$('#sendCard'),saveBtn=$('#saveCard'),choices=$('#choices');
 const tabs=all('.cardTabs button'),styles=all('.cardStyles button');
 let style=lyrics?1:0,mode=lyrics,lines=[],selected=new Set(),file,revision=0,img=null,mark=null;
 const live=()=>canvas.isConnected&&dlg.open;
 let tone=getComputedStyle(document.documentElement).getPropertyValue('--song-tone').trim()||'#473475';
 $('#dismissCard').onclick=()=>dlg.close();
 function draw(){
  const rev=++revision;file=null;send.disabled=saveBtn.disabled=true;
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(mode))));
  styles.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===style)));
  $('#chooseLines').hidden=!mode;
  const quote=mode?[...selected].sort((a,b)=>a-b).map(i=>lines[i].body).join('\n'):'';
  if(mode&&lines.length&&!quote){status.textContent='Select at least one line.';canvas.getContext('2d').clearRect(0,0,720,1280);return}
  const fits=paintCard(canvas,s,img,quote,tone,style,mark);
  if(mode&&!quote){status.textContent=lines.length?'Select at least one line.':'No lyrics available yet. Open Lyrics to add or fetch them.';return}
  if(!fits){status.textContent='Choose fewer lines to fit the card.';return}
  status.textContent='Preparing image…';
  try{canvas.toBlob(blob=>{
   if(!live()||rev!==revision)return;
   if(!blob){status.textContent='Could not create image.';return}
   file=new File([blob],mode?'Sona-lyrics.png':'Sona-song.png',{type:'image/png'});
   saveBtn.disabled=false;send.hidden=!(navigator.share&&navigator.canShare?.({files:[file]}));send.disabled=false;
   status.textContent=send.hidden?'Save the image to share from your gallery.':''
  },'image/png')}catch{status.textContent='Could not export this artwork.'}
 }
 function changeMode(next){
  if(mode===next)return;
  mode=next;if(style!==2)style=mode?1:0;draw();
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   canvas.animate([{transform:'translateX('+(mode?25:-25)+'px)',opacity:.5},{transform:'translateX(0)',opacity:1}],{duration:210,easing:'ease-out'});
  const first=choices.querySelector('[aria-pressed=true]');
  if(mode&&first)choices.scrollTop=first.offsetTop
 }
 tabs.forEach((b,i)=>b.onclick=()=>changeMode(!!i));
 styles.forEach((b,i)=>b.onclick=()=>{style=i;draw()});
 saveBtn.onclick=()=>{
  if(!file)return;
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 };
 send.onclick=async()=>{try{await navigator.share({files:[file],title:s.name})}catch(e){if(e.name!=='AbortError')status.textContent='Use Save PNG to share from your gallery.'}};
 if(s.shared)$('#linkCard').onclick=async()=>{
  const url=location.origin+'/?track='+encodeURIComponent(s.id);
  try{await navigator.clipboard.writeText(url);status.textContent='Song link copied.'}catch{status.textContent=url}
 };
 let x,y;
 canvas.ontouchstart=e=>{x=e.touches[0].clientX;y=e.touches[0].clientY};
 canvas.ontouchend=e=>{const dx=e.changedTouches[0].clientX-x;if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-y)){changeMode(dx<0)}};
 draw();
 document.fonts?.ready.then(()=>{if(live())draw()});
 const badge=new Image();badge.onload=()=>{if(live()){mark=badge;draw()}};badge.src="/art/sona-mark.png?v=54";
 if(s.art){
  const cover=new Image();cover.crossOrigin='anonymous';cover.onload=()=>{if(live()){img=cover;
    try{
     const tmp=document.createElement('canvas');tmp.width=tmp.height=32;
     const ctx=tmp.getContext('2d');ctx.drawImage(img,0,0,32,32);
     const [h,sat]=songTone(s.id,ctx.getImageData(0,0,32,32).data);
     tone='hsl('+h+' '+sat+'% 34%)'
    }catch{}
    draw()}};cover.src=s.art
 }
 lines=await loadCardLines(s);if(!live())return;
 const index=activeLine(lines,now()?.id===s.id?player.audio.currentTime:0);
 for(let i=index;i<Math.min(index+3,lines.length);i++)selected.add(i);
 choices.innerHTML=lines.map((l,i)=>`<button data-index="${i}" aria-pressed="${selected.has(i)}">${esc(l.body)}</button>`).join('');
 choices.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const i=Number(b.dataset.index);
  if(selected.has(i))selected.delete(i);
  else if(selected.size<6)selected.add(i);
  else{status.textContent='Unselect a line first.';return}
  b.setAttribute('aria-pressed',String(selected.has(i)));draw()
 };
 if(mode)draw();
 if(mode&&index)choices.scrollTop=choices.children[index].offsetTop
}
