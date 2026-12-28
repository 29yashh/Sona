const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,process.env.SONA_BRIDGE_PATH||'../app/src/main/assets/playback.js'),'utf8');
function init(source='https://sona-room-lllqjjx.violetcoil129.chatgpt.site/api/music/audio/a'){
 const reports=[],listeners={},calls=[],origin='https://sona-room-lllqjjx.violetcoil129.chatgpt.site';
 class Audio { constructor(){this.paused=false;this.ended=false;this.currentTime=42;this.playbackRate=1;this.handlers={}} addEventListener(e,f){this.handlers[e]=f} play(){this.paused=false;return Promise.resolve()} }
 const audio=new Audio(), tracks={a:{id:'a',name:'First',source,duration:120},b:{id:'b',name:'Second',source:origin+'/api/music/audio/b',duration:110}};
 const p={queue:['a','b'],pos:0,history:[],count:{},repeat:0,volume:.8};
 const window={SonaPlayback:{postMessage:s=>reports.push(JSON.parse(s))}};window.top=window;
 const player={audio,duration:()=>120,pause(){audio.paused=true;calls.push('pause')},play(){calls.push('play')},next(){calls.push('next')},seek(){},load(play,at){calls.push(['load',play,at]);audio.paused=!play},sleep:0};
 const ctx={window,p,player,now:()=>tracks[p.queue[p.pos]],get:id=>tracks[id],save(){},location:{href:origin+'/',origin},navigator:{onLine:true},SonaPlayback:window.SonaPlayback,URL,HTMLMediaElement:Audio,Image:class{},document:{addEventListener(e,f){listeners[e]=f}},addEventListener(){},setTimeout,console};
 vm.runInNewContext(code,ctx);return {window,p,player,reports,calls,ctx};
}
test('foreground reports media, background hands off a cloud queue once, resume restores current track and progress',()=>{
 const r=init();assert.equal(r.reports[0].playing,true);assert.equal(r.reports[0].title,'First');
 r.window.sonaBackground();r.window.sonaBackground();
 const handoffs=r.reports.filter(x=>x.type==='background');assert.equal(handoffs.length,1);assert.equal(handoffs[0].position,42000);assert.equal(handoffs[0].queue[1].title,'Second');
 assert.deepEqual(r.calls,['pause']);r.window.sonaForeground({index:1,id:'b',playing:true,position:25000,played:['b'],sleep:0});
 assert.equal(r.p.pos,1);assert.deepEqual(r.calls[1],['load',true,25]);assert.equal(r.reports.at(-1).title,'Second');
});
test('local or unmatched origins and offline/paused tracks remain in WebView',()=>{
 for(const url of ['blob:local','https://other.example/api/music/audio/a']){const r=init(url);r.window.sonaBackground();assert.equal(r.calls.length,0);}
 const r=init();r.ctx.navigator.onLine=false;r.window.sonaBackground();assert.equal(r.calls.length,0);
 r.ctx.navigator.onLine=true;r.player.audio.paused=true;r.window.sonaBackground();assert.equal(r.calls.length,0);
});
test('native media commands route to existing web player, not a second player during handoff',()=>{
 const r=init();r.window.sonaControls('next',0);assert.deepEqual(r.calls,['next']);r.window.sonaBackground();r.window.sonaControls('play',0);assert.deepEqual(r.calls,['next','pause']);
});
