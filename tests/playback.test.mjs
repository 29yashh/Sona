import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('media controls survive background transitions and broken artwork',()=>{
 const events={},handlers={},noop=()=>{};
 const bind=(key,fn)=>events[key]=fn;
 const ms={setActionHandler:bindAction,setPositionState(p){this.position=p?.position}};
 function bindAction(k,f){handlers[k]=f}
 let saved;
 const context={URL,window:{},navigator:{mediaSession:ms},location:{href:'https://example.org/'},
 document:{addEventListener:bind},addEventListener:bind,clearTimeout,localStorage:{setItem(k,v){saved=JSON.parse(v)}},
 MediaMetadata:class{constructor(data){Object.assign(this,data)}},
 Audio:class{currentTime=0;duration=90;paused=true;play(){this.paused=false;this.onplaying()}pause(){this.paused=true}},
 get:id=>id&&{id,name:id,art:'http://[',source:id},redrawTrack:noop,sync:noop,paintTime:noop};
 const player=vm.runInNewContext(readFileSync('client/player.js','utf8')+'\nplayer',context);
 player.start(['first','second']);
 assert.equal(ms.metadata.title,'first');
 handlers.seekto({seekTime:42});
 context.document.hidden=true;events.visibilitychange();
 assert.equal(saved.elapsed,42);
 assert.equal(ms.position,42);
 assert.equal(player.audio.paused,false);
 handlers.pause();context.document.hidden=false;events.visibilitychange();
 assert.equal(player.audio.paused,true);
 assert.equal(ms.playbackState,'paused');
 handlers.play();handlers.nexttrack();
 assert.equal(ms.metadata.title,'second');
 assert.equal(ms.playbackState,'playing');
});
