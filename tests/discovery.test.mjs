import test from 'node:test';
import assert from 'node:assert/strict';
import {recommend,recordingCredits,releaseType} from '../worker/discovery.js';
import {commonsPortrait} from '../worker/artwork.js';
import app from '../worker/index.js';
import {local} from '../scripts/local.mjs';
const tracks=Array.from({length:24},(_,i)=>({id:'t'+i,artist:'artist'+i%4,genre:i%2?'Punjabi':'Hindi',duration:180}));
test('daily ranking is stable, diverse, private, and suppresses repeated skips and hidden songs',()=>{
 const history=[{song:'t1',plays:10,seconds:1800,skips:0},{song:'t4',plays:1,seconds:0,skips:6}];
 const a=recommend(tracks,history,{hidden:['t7']},'account/day');
 assert.deepEqual(a,recommend(tracks,history,{hidden:['t7']},'account/day'));
 assert.equal(new Set(a.map(x=>x.id)).size,a.length);assert.ok(!a.some(x=>['t4','t7'].includes(x.id)));
 assert.ok(a.slice(0,8).every(x=>a.slice(0,8).filter(y=>y.artist===x.artist).length<=2));
 assert.notDeepEqual(a,recommend(tracks,[],{},'other-account/day'));
 assert.equal(recommend([],history).length,0);
 assert.ok(recommend(tracks,[],{genres:['Hindi']},'new').length);
});
test('release classification never guesses album from track count and credits preserve collaborators',()=>{
 assert.equal(releaseType('Song - Single'),'single');assert.equal(releaseType('Collection - EP'),'ep');assert.equal(releaseType('Song title'),'unknown');assert.equal(releaseType('Deluxe','album'),'album');
 const x=recordingCredits('Singer / Collaborator feat. Guest');assert.equal(x.primary,'Singer');assert.deepEqual(x.credits,[{name:'Collaborator',role:'collaborator'},{name:'Guest',role:'featured'}]);assert.equal(x.review,true);
 assert.equal(recordingCredits('AC/DC').primary,'AC/DC');
});
function setup(){const env=local();const headers=user=>user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid'}:{};
 const call=(path,user,body)=>app.fetch(new Request('https://sona.test'+path,{method:body?'POST':'GET',headers:{...headers(user),origin:'https://sona.test','content-type':'application/json','x-sona-edit':'1'},body:body?JSON.stringify(body):undefined}),env);
 const save=async data=>{const form=new FormData();for(const [k,v] of Object.entries({action:'save',...data}))form.set(k,v);const r=await app.fetch(new Request('https://sona.test/api/music/manage',{method:'POST',headers:{...headers('owner'),'x-sona-edit':'1'},body:form}),env);assert.equal(r.status,200,await r.clone().text());return r.json()};
 return {env,call,save}}
test('authenticated discovery preferences cannot be read or overwritten by another user',async()=>{
 const {call}=setup();assert.equal((await call('/api/discovery','')).status,401);
 assert.equal((await call('/api/discovery','alice',{action:'preferences',enabled:true,genres:['Hindi']})).status,200);
 assert.deepEqual((await (await call('/api/discovery','alice')).json()).preferences.genres,['Hindi']);
 const bob=await (await call('/api/discovery','bob')).json();assert.deepEqual(bob.preferences,{});assert.deepEqual(bob.items,[]);
 assert.equal((await call('/api/studio/catalogue','bob')).status,403);
 assert.equal((await call('/api/studio/artwork','bob',{action:'sync',id:'anything'})).status,403);
});
test('relationship edits snapshot first, rollback safely, and reject rollback over later edits',async()=>{
 const {save,call,env}=setup();const artist=await save({kind:'artist',name:'Performer'});const album=await save({kind:'album',name:'A release',parent:artist.id,releaseType:'album'});
 const before=await env.DB.prepare('SELECT * FROM music WHERE id=?').bind(album.id).first();
 const edit=await save({id:album.id,revision:album.revision,kind:'album',name:'A single',parent:artist.id,releaseType:'single'});
 const report=await (await call('/api/studio/catalogue','owner')).json();assert.equal(report.snapshots.length,1);
 const snapshot=report.snapshots[0];assert.equal((await call('/api/studio/catalogue','owner',{action:'rollback',id:snapshot.id})).status,200);
 const restored=await env.DB.prepare('SELECT * FROM music WHERE id=?').bind(album.id).first();assert.equal(restored.name,before.name);assert.equal(restored.releaseType,'album');
 const second=await save({id:album.id,revision:restored.revision,kind:'album',name:'Later',parent:artist.id});
 const report2=await (await call('/api/studio/catalogue','owner')).json(),snap=report2.snapshots.find(x=>!x.restored);
 await save({id:album.id,revision:second.revision,kind:'album',name:'Newest',parent:artist.id});
 assert.equal((await call('/api/studio/catalogue','owner',{action:'rollback',id:snap.id})).status,409);
});
test('artwork adapter rejects unlicensed images and non-Wikimedia URLs',async()=>{
 let calls=0;const mock=async()=>Response.json(++calls===1?{entities:{Q123:{claims:{P18:[{rank:'normal',mainsnak:{datavalue:{value:'Artist.jpg'}}}]}}}}:{query:{pages:{1:{imageinfo:[{url:'https://evil.invalid/image',descriptionurl:'https://commons.wikimedia.org/wiki/File:Artist.jpg',extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'}}}]}}}});
 await assert.rejects(commonsPortrait('Q123',mock),/Invalid artwork URL/);
 await assert.rejects(commonsPortrait('https://localhost'),/Wikidata/);
});
