'use strict';
// Group neighbouring hues, favouring colourful regions over borders and text.
function songTone(id,pixels=[]){
 let hash=0;
 for(const c of String(id))hash=(Math.imul(hash,31)+c.codePointAt(0))>>>0;
 const bins=Array.from({length:24},()=>({weight:0,hue:0,chroma:0}));
 for(let i=0;i<pixels.length;i+=4){
  const [r,g,b,a]=pixels.subarray(i,i+4);
  const high=Math.max(r,g,b),low=Math.min(r,g,b),d=high-low;
  if(a<128||d<18||high<38)continue;
  const h=60*(high===r?(g-b)/d:high===g?2+(b-r)/d:4+(r-g)/d);
  const bin=bins[(Math.round(h/15)+24)%24],weight=d*d;
  bin.weight+=weight;
  bin.hue+=h*weight;
  bin.chroma+=d*weight;
 }
 const top=bins.reduce((a,b)=>a.weight>b.weight?a:b);
 if(!top.weight)return [hash%360,46];
 return [Math.round(top.hue/top.weight+360)%360,Math.min(90,Math.round(30+top.chroma/top.weight*.32))];
}
const tintPlayer=(()=>{
 const cache=new Map();
 let revision=0;
 return song=>{
  const token=++revision,root=document.documentElement;
  root.toggleAttribute('data-toned',!!song);
  if(!song)return;
  const apply=([h,s])=>{
   root.style.setProperty('--song-tone','hsl('+h+' '+s+'% 20%)');
   root.style.setProperty('--song-ink','hsl('+h+' 76% 88%)');
  };
  const img=document.querySelector('#dock img.cover');
  if(!img)return apply(songTone(song.id));
  const key=img.src+':'+song.id;
  if(cache.has(key))return apply(cache.get(key));
  function sample(){
   if(token!==revision)return;
   try{
    if(!img.naturalWidth)throw Error();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=32;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0,32,32);
    const pixels=ctx.getImageData(0,0,32,32).data;
    const tone=songTone(song.id,pixels);
    if(cache.size>=64)cache.delete(cache.keys().next().value);
    cache.set(key,tone);
    apply(tone);
   }catch{apply(songTone(song.id))}
  }
  if(img.complete)return sample();
  apply(songTone(song.id));
  img.onload=img.onerror=sample;
 };
})();
