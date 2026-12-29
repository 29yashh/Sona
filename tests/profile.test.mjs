import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('profile renders followed artist releases, scoped videos and escaped biography',()=>{
 const src=readFileSync('client/credits.js','utf8')+readFileSync('client/app.js','utf8').split('function render()')[0];
 const track={id:'one',name:'First',artist:'Same',artistId:'aa',album:'Singles',portrait:'portrait.jpg',banner:'wide.jpg',bio:'<example>',video:'one.mp4',duration:75};
 const tracks=[track,{...track,id:'two',album:'Record',albumId:'bb',releaseType:'album',video:''},{...track,id:'three',artistId:'cc',video:'other.mp4'}];
 const html=vm.runInNewContext(src+";catalog=new Map(tracks.map(t=>[t.id,t]));page='artist';detail='aa';collection()",{tracks,p:{count:{},fav:[],followed:['aa']},icon:()=>'',brandMark:()=>''});
 for(const text of ['Following','portrait.jpg','wide.jpg','&lt;example&gt;','Albums','Singles','one.mp4'])assert.ok(html.includes(text),text);
 assert.ok(!html.includes('other.mp4'));
});
test('artist directory indexes primary artists and keeps original secondary credits intact',()=>{
 const src=readFileSync('client/credits.js','utf8')+readFileSync('client/app.js','utf8').split('function render()')[0];
 const tracks=['A.R. Rahman/Chinmayi/Murtuza','AR Rahman/Javed Ali/Chinmayi','A.R. Rahman','Javed Ali feat. A R Rahman','AC/DC','Chinmayi / Chinmayi'].map((artist,i)=>({id:String(i),artist,artistId:'id'+i,name:'Track '+i,album:'Singles',duration:100}));
 const ctx=vm.createContext({tracks,p:{count:{},fav:[],followed:['id0']},icon:()=>'',brandMark:()=>''});
 const run=code=>vm.runInContext(code,ctx);
 run(src+";catalog=new Map(tracks.map(t=>[t.id,t]));page='artists'");
 assert.equal(run("artistIndex().links.size"),4);
 assert.equal(run("artistIndex().links.get('id2').tracks.length"),3);
 assert.equal(run("artistIndex().links.get(artistIndex().resolve('credit:chinmayi')).tracks.length"),1);
 assert.equal(run("follows('id2')"),true);
 assert.equal(run("group('artist','rahman').match(/class=\"card artist\"/g).length"),1);
 assert.match(run("page='artist';detail='credit:javedali';collection()"),/<h2>Javed Ali<\/h2>/);
 assert.equal(run("visible.map(s=>s.id).join()"),'3');
 assert.equal(tracks[0].artist,'A.R. Rahman/Chinmayi/Murtuza');
});
test('home title, banner photo and owner shortcut respect saved visibility',()=>{
 const src=readFileSync('client/credits.js','utf8')+readFileSync('client/app.js','utf8').split('function render()')[0];
 const ctx=vm.createContext({window:{},p:{count:{},fav:[],history:[],lists:[]},icon:()=>'',brandMark:()=>''});
 const run=code=>vm.runInContext(code,ctx);
 run(src+";catalog=new Map([['a',{name:'Track',duration:90,id:'a'}]]);studioHome={hero:{title:'A & B',image:'photo',background:'custom',hidden:['shuffle','videos','featured','added','recent','picks','playlists']}}");
 const html=run('home()');assert.match(html,/homeGreeting/);assert.doesNotMatch(html,/id="hero"/);
 const banner=run('hero()');assert.match(banner,/A &amp; B/);assert.match(banner,/banner\?v=photo/);
 assert.doesNotMatch(html,/Edit homepage|Shuffle|Recently Added/);
 assert.match(run('canEditHome=true;home()'),/admin#homepage/);
 assert.doesNotMatch(run("studioHome.hero.hidden.push('banner');home()"),/A &amp; B/);
});
test('search prioritises Dhanda Nyoliwala profile above solo and collaboration songs',()=>{
 const src=readFileSync('client/credits.js','utf8')+readFileSync('client/app.js','utf8').split('function render()')[0];
 const tracks=['Dhanda Nyoliwala','Dhanda Nyoliwala/Shevvy','Jassi Prince/Sumit Mangali/Dhanda Nyoliwala'].map((artist,i)=>({artist,id:'s'+i,artistId:'a'+i,name:'Song '+i,album:'Singles',duration:60}));
 const ctx=vm.createContext({tracks,p:{count:{},history:[],lists:[],fav:[]},icon:()=>'',brandMark:()=>''});
 const html=vm.runInContext(src+";catalog=new Map(tracks.map(t=>[t.id,t]));page='search';searchText='Dhanda nyoliwala';collection()",ctx);
 assert.ok(html.includes('artistMatch'));assert.ok(html.indexOf('artistMatch')<html.indexOf('Song 0'));assert.match(html,/data-val="a0"/);
 assert.equal(vm.runInContext("page='artist';detail='a0';collection();visible.length",ctx),2)
});
test('admin directory shows primary people while retaining legacy record IDs and album songs',()=>{
 const src=readFileSync('client/credits.js','utf8');
 const records=['A.R. Rahman','AR Rahman','A.R. Rahman/Chinmayi','Javed Ali / A R Rahman'].map((name,i)=>({name,id:i+1,kind:'artist'}));
 records.push({kind:'album',parent:3,id:5},{kind:'song',parent:5,id:6},{kind:'song',parent:4,id:7});
 const index=vm.runInNewContext(src+';artistDirectory(records)',{records});
 assert.equal(index.size,2);assert.equal(index.get('arrahman').records.length,3);
 assert.equal(index.get('arrahman').tracks.length,1);assert.equal(index.get('javedali').tracks[0].id,7)
});
test('artist filtering supports aliases, accents, typos and excludes poster fallback',()=>{
 const src=readFileSync('client/credits.js','utf8')+readFileSync('client/app.js','utf8').split('function render()')[0];
 const run=code=>vm.runInNewContext(src+code,{p:{followed:[]},icon:()=>'',brandMark:()=>''});
 assert.ok(run("SonaIntelligence.matches('Måneskin','mane')"));
 assert.ok(run("SonaIntelligence.matches('Singer','गायक',['गायक'])"));
 assert.ok(run("SonaIntelligence.matches('Karan Aujla','Aujlaa')"));
 assert.doesNotMatch(run("catalog=new Map([['a',{id:'a',artist:'Singer',art:'poster.jpg'}]]);page='artists';artistResults()"),/poster.jpg/);
});
