'use strict';
const p={name:'Listener',theme:'dark',fav:[],history:[],count:{},show:true,lyrics:{},volume:.8,shuffle:false,repeat:0,eq:[0,0,0,0,0],fade:0,sort:'recent',queue:[],pos:0,elapsed:0,context:'Songs',lists:[
 {id:'night',name:'Night Drive',genre:'Electronic',ids:['1','5','7','4','6','9'],mix:true},
 {id:'dawn',name:'Slow Mornings',genre:'Lo-fi',ids:['3','8','2','9','6'],mix:true},
 {id:'deep',name:'Deep Focus',genre:'Ambient',ids:['6','2','9','4','8'],mix:true}
]};
try{Object.assign(p,JSON.parse(localStorage.getItem('sona-v1')||'{}'))}catch{}
let warned=false;
function save(){try{localStorage.setItem('sona-v1',JSON.stringify(p))}catch{if(!warned){warned=true;toast('Storage is full or disabled. Changes may be temporary.')}}}
const shuffle=ls=>{for(let i=ls.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[ls[i],ls[j]]=[ls[j],ls[i]]}return ls};
const now=()=>get(p.queue[p.pos]);
const player=(()=>{
 const decks=[new Audio(),new Audio()],ms=navigator.mediaSession;
 let a=decks[0],ctx,bands,bus,overlap,sleepTimer,until=0,marked=false,version=0,last=-1;
 const other=()=>decks[1-decks.indexOf(a)];
 const duration=()=>Number.isFinite(a.duration)?a.duration:now()?.duration||0;
 function adjust(){
 if(!bus){decks.forEach(d=>d.volume=p.volume);return}
 bands.forEach((f,i)=>f.gain.setTargetAtTime(p.eq[i],ctx.currentTime,.02));
 bus.gain.setTargetAtTime(p.volume*Math.pow(10,-Math.max(0,...p.eq)/25),ctx.currentTime,.02);
 }
 function fx(){
 const AC=window.AudioContext||window.webkitAudioContext;
 if(!ctx&&AC&&(p.eq.some(Boolean)||p.fade)){
 try{
 ctx=new AC();bus=ctx.createGain();let node=bus;
 bands=[80,250,1000,4000,12000].map((hz,i)=>{
 const f=ctx.createBiquadFilter();f.type=i===0?'lowshelf':i===4?'highshelf':'peaking';f.frequency.value=hz;f.Q.value=.8;node.connect(f);node=f;return f});
 node.connect(ctx.destination);
 for(const d of decks){d.srcNode=ctx.createMediaElementSource(d);d.gain=ctx.createGain();d.srcNode.connect(d.gain);d.gain.connect(bus);d.volume=1}
 }catch{toast('Audio effects are unavailable in this browser.')}
 }
 if(ctx&&ctx.state==='suspended')ctx.resume().catch(()=>{});adjust()
 }
 function stopMix(){
 clearTimeout(overlap);other().pause();
 for(const d of decks)if(d.gain){d.gain.gain.cancelScheduledValues(ctx.currentTime);d.gain.gain.setValueAtTime(1,ctx.currentTime)}
 }
 function info(){
 const s=now();
 if(ms)try{
 ms.metadata=s?new MediaMetadata({title:s.name,artist:s.artist,album:s.album,artwork:s.art?[{src:new URL(s.art,location.href).href}]:[]}):null;
 ms.playbackState=!s?'none':a.paused?'paused':'playing'
 }catch{}
 }
 function tick(){
 const t=a.currentTime,d=duration();p.elapsed=t;
 if(Math.floor(t/5)!==last){last=Math.floor(t/5);save()}
 if(ms&&ms.setPositionState&&d&&t<=d)try{ms.setPositionState({duration:d,playbackRate:1,position:t})}catch{}
 paintTime(t,d);
 if(p.fade&&ctx&&d>p.fade*2&&t>1&&d-t>.08&&d-t<=p.fade&&p.repeat!==2&&!a.paused&&until!==-1&&(p.pos+1<p.queue.length||p.repeat===1))next(true,d-t)
 }
 async function play(){
 if(!now()){if(songs().length)start(songs().map(s=>s.id));else choose();return}
 fx();const token=version;
 try{await a.play()}catch(e){if(token===version&&e.name!=='AbortError'){toast('Could not play this track. Check the file or connection.');sync()}}
 }
 function pause(){stopMix();a.pause();p.elapsed=a.currentTime;save();sync()}
 function seek(t){if(!now())return;stopMix();a.currentTime=Math.min(duration()||t,Math.max(0,t));tick()}
 function load(auto=true,from=0,fade=0){
 version++;marked=false;stopMix();
 const old=a;
 if(fade&&a.gain&&other().gain)a=other();else{fade=0;a.pause()}
 const s=now();p.elapsed=from;
 if(!s){a.removeAttribute('src');a.load();info();redrawTrack();save();return}
 a.preload='metadata';a.src=s.source;
 if(from>0)a.currentTime=from;
 if(fade){
 const t=ctx.currentTime;
 a.gain.gain.setValueAtTime(0,t);a.gain.gain.linearRampToValueAtTime(1,t+fade);
 old.gain.gain.setValueAtTime(1,t);old.gain.gain.linearRampToValueAtTime(0,t+fade);
 overlap=setTimeout(stopMix,fade*1000+50)
 }
 if(auto)play();info();redrawTrack();save()
 }
 function start(ids,pos=0,context='Songs',random=false){
 ids=ids.filter(id=>get(id));if(!ids.length)return toast('Add songs to listen.');
 p.context=context;p.natural=[...ids];p.shuffle=random;
 p.queue=random?shuffle([...ids]):ids;p.pos=random?0:Math.min(pos,ids.length-1);load()
 }
 function next(auto=false,fade=0){
 if(!now())return;
 if(auto&&until===-1){until=0;pause();seek(0);toast('Sleep timer finished');return}
 if(auto&&p.repeat===2){seek(0);play();return}
 if(auto&&p.pos+1===p.queue.length&&!p.repeat){pause();seek(0);return}
 p.pos=(p.pos+1)%p.queue.length;load(true,0,fade)
 }
 function prev(){if(!now())return;if(a.currentTime>3)return seek(0);p.pos=(p.pos-1+p.queue.length)%p.queue.length;load()}
 function random(){
 if(!now())return;
 const id=now().id;p.shuffle=!p.shuffle;
 if(p.shuffle){p.natural=[...p.queue];const rest=[...p.queue];rest.splice(p.pos,1);p.queue=[id,...shuffle(rest)];p.pos=0}
 else{p.queue=[...(p.natural||p.queue)];p.pos=Math.max(0,p.queue.indexOf(id))}
 save();sync();refreshQueue()
 }
 function restore(){
 const s=now(),wasPlaying=!a.paused,before=p.queue.slice(0,p.pos);
 p.queue=p.queue.filter(id=>get(id));p.natural=(p.natural||p.queue).filter(id=>get(id));p.pos=before.filter(id=>get(id)).length;
 if(!s){
 if(!p.queue.length){p.queue=songs().map(s=>s.id);p.natural=[...p.queue];p.context='Songs'}
 p.pos=Math.min(Math.max(0,p.queue.length-1),p.pos);p.elapsed=0
 }
 if(!s||!a.getAttribute('src'))load(wasPlaying,p.elapsed||0);
 else{save();redrawTrack()}
 }
 function timer(minutes){
 clearTimeout(sleepTimer);until=minutes>0?Date.now()+minutes*60000:minutes;
 if(minutes>0)sleepTimer=setTimeout(()=>{until=0;pause();toast('Sleep timer finished');refreshTimer()},minutes*60000);refreshTimer()
 }
 for(const d of decks){
 d.onplaying=()=>{if(d!==a||!now())return;window.sonaSpotify?.pause();
 const id=now().id;
 if(!marked){marked=true;p.history=[id,...p.history.filter(x=>x!==id)].slice(0,300);p.count[id]=(p.count[id]||0)+1;save()}
 info();sync()};
 d.onpause=()=>{if(d===a){info();sync()}};
 d.ontimeupdate=()=>{if(d===a)tick()};
 d.onloadedmetadata=()=>{if(d===a){if(now()&&isFinite(a.duration))now().duration=a.duration;tick()}};
 d.onended=()=>{if(d===a&&d.ended)next(true)}
 }
 if(ms)for(const [k,f] of Object.entries({play,pause,nexttrack:()=>next(),previoustrack:prev,seekto:e=>seek(e.seekTime),seekbackward:e=>seek(a.currentTime-(e.seekOffset||10)),seekforward:e=>seek(a.currentTime+(e.seekOffset||10)),stop:pause}))try{ms.setActionHandler(k,f)}catch{}
 addEventListener('pagehide',()=>{p.elapsed=a.currentTime;save()});
 return {play,pause,toggle:()=>a.paused?play():pause(),seek,start,next,prev,random,load,restore,info,get audio(){return a},duration,timer,get sleep(){return until},adjust,fx}
})();
