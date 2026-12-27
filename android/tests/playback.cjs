const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const events=[],track={id:'one',name:'One'};
class Audio extends EventTarget{paused=true;currentTime=0;play(){this.paused=false;this.dispatchEvent(new Event('playing'))}}
const player={audio:new Audio(),duration:()=>200,play(){this.audio.play()},pause(){this.audio.paused=true},next(){track.id='two';this.audio=new Audio;this.play()},prev(){track.id='one'},seek(t){this.audio.currentTime=t}};
const context={player,now:()=>track,HTMLMediaElement:Audio,addEventListener(){},SonaPlayback:{postMessage:v=>events.push(JSON.parse(v))}};
context.window=context;
vm.runInNewContext(fs.readFileSync('app/src/main/assets/playback.js','utf8'),context);
assert.equal(events.length,0);
for(const [action,k,v] of [['play','playing',true],['seek','position',32000],['pause','playing',false],['next','id','two'],['prev','id','one']]){
 context.sonaControls(action,32000);assert.equal(events.at(-1)[k],v)
}
console.log('Playback commands passed')
