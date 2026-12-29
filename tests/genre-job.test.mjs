import test from 'node:test';
import assert from 'node:assert/strict';
import {appleMatch,labels,step,progress,results,control,classify} from '../worker/genre-job.js';
import app from '../worker/index.js';
import {verified} from '../worker/genre-verified.js';
import {local} from '../scripts/local.mjs';
const song={id:'a',name:'Example',artist:'Singer/Producer',primaryArtist:'Singer',album:'Record',duration:175,genre:''};
const row={id:123,title:'Example',artist:'Singer & Producer',album:'Record - EP',duration:175500,genre:'Hip-Hop/Rap'};
test('provider genre only when recording and album agree, no generic or disputed labels',()=>{
 assert.deepEqual(appleMatch(song,[row]).labels,['Hip-Hop']);
 assert.deepEqual(appleMatch(song,[{...row,artist:'Singer'}]).labels,['Hip-Hop']);
 for(const r of [{...row,title:'Example (Remix)'},{...row,artist:'Other'},{...row,album:'Other'},{...row,duration:184000},{...row,genre:'New Age'},{...row,genre:'Regional Indian'}])assert.equal(appleMatch(song,[r]).labels,undefined);
 assert.equal(appleMatch(song,[row,{...row,genre:'Pop'}]).status,'conflict');
 assert.deepEqual(labels('Bollywood'),['Bollywood']);
 assert.deepEqual(labels('Punjabi'),[])
});
test('central result survives a new caller; edited metadata invalidates, new upload joins, retry and pause work',async()=>{
 const {DB}=local(),hash=async()=>'',run=async()=>({status:'matched',labels:['Hip-Hop'],source:'test'});
 const unlock=()=>DB.prepare('UPDATE genre_job SET until_ms=0 WHERE id=1').bind().run();
 await step(DB,[song],hash,run);
 assert.equal((await progress(DB,[song])).matched,1);
 assert.equal((await results(DB,[song])).get('a').labels[0],'Hip-Hop');
 assert.equal((await results(DB,[{...song,name:'Changed'}])).get('a'),null);
 assert.equal((await step(DB,[song],hash,run)).status,'busy or paused');unlock();
 const fresh={...song,id:'b'};
 await step(DB,[song,fresh],hash,async()=>({status:'retry',wait:5000}));
 assert.equal((await progress(DB,[song,fresh])).retry,1);
 await control(DB,'retry');await control(DB,'pause');unlock();
 assert.equal((await step(DB,[song,fresh],hash,run)).status,'busy or paused');
 await control(DB,'resume');await step(DB,[song,fresh],hash,run);
 assert.equal((await progress(DB,[song,fresh])).matched,2)
});
test('provider failure falls through to independent provider, unresolved retained without guessing',async()=>{
 const broken=async()=>{throw Object.assign(Error(),{status:503,wait:60000})};
 const out=await classify(song,null,null,{apple:broken,mb:async()=>({status:'matched',labels:['Pop']})});
 assert.deepEqual(out.labels,['Pop']);
 const retry=await classify(song,null,null,{apple:broken,mb:async()=>({status:'no match'})});
 assert.equal(retry.status,'retry');assert.equal(retry.labels,undefined)
});
test('job controls are admin only and cross origin requests rejected',async()=>{
 const env=local(),call=(action,owner=false,origin='https://sona.test')=>app.fetch(new Request('https://sona.test/api/genre/job',{method:'POST',headers:{origin,'x-sona-edit':'1',...(owner?{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.invalid'}:{})},body:JSON.stringify({action})}),env);
 assert.equal((await call('pause')).status,403);
 assert.equal((await call('retry',true,'https://other.test')).status,403);
 assert.equal((await call('pause',true)).status,200);
 assert.equal((await call('step')).status,200);
 assert.equal((await call('resume',true)).status,200)
});
