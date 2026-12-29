import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=['genres','genre-match'].map(x=>readFileSync('client/'+x+'.js','utf8')).join('\n');
function device(){
 const jobs=[],db=new Map(),ctx=vm.createContext({navigator:{onLine:true},document:{hidden:false},setTimeout:f=>jobs.push(f),clearTimeout:()=>{},localStorage:{getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)},AbortSignal});
 vm.runInContext(src,ctx);return {ctx,...ctx,jobs,db}
}
const song={id:'a',name:'सफ़र',artist:'One / Two',album:'Record',duration:201};
const row={title:song.name,id:'r',artists:[{name:'Two'},{name:'One'}],albums:[{name:'Record',group:'g'}],length:202000};
const mock=(rows=[row])=>async p=>p.kind==='search'?{rows}:{genres:['desi hip hop','pop'],isrcs:[]};
test('unique multilingual recording, multiple genres and reordered credits',async()=>{
 const m=await device().genreMatch.match(song,mock());assert.equal(m.labels.join(),'Hip-Hop,Pop');assert.equal(m.delta,1)
});
test('ambiguous, cover, remix, live, duration, album and ISRC conflicts abstain',async()=>{
 const {match}=device().genreMatch;
 for(const rows of [[row,row],[{...row,title:'सफ़र (Remix)'}],[{...row,note:'live'}],[{...row,artists:[{name:'Other'}]}],[{...row,length:300000}],[{...row,albums:[]}]])assert.ok(!(await match(song,mock(rows))).labels);
 assert.equal((await match({...song,isrc:'IN123'},mock())).status,'unverified identifier');
 assert.equal((await match({...song,artist:''})).status,'incomplete')
});
test('artist evidence requires release group corroboration',async()=>{
 const m=await device().genreMatch.match({...song,artist:'One'},async p=>p.kind==='search'?{rows:[{...row,artists:[{name:'One',id:'x'}]}]}:{genres:({recording:[],artist:['pop','rock'],'release-group':['rock']})[p.kind],isrcs:[]});
 assert.equal(m.status,'lower confidence');assert.equal(m.labels.join(),'Rock')
});
test('offline pause, provider throttle, checkpoint, new import and tag precedence',async()=>{
 const d=device();
 d.navigator.onLine=false;
 vm.runInContext("globalThis.fetch=async()=>({ok:false,status:429,json:async()=>({wait:70000})})",d.ctx);
 d.genreMatch.scan([song]);await d.jobs.shift()();assert.equal(d.db.size,0);
 d.navigator.onLine=true;await d.jobs.shift()();assert.equal(d.genreMatch.get(song).status,'retry');
 assert.ok(d.genreMatch.get(song).retry>=Date.now()+68000);
 const fresh={...song,id:'b'};d.genreMatch.scan([song,fresh]);assert.equal(d.genreMatch.get(fresh),undefined);
 assert.equal(d.sonaGenres.groups([{...song,genre:'Rock'}]).get('Rock').length,1)
});
