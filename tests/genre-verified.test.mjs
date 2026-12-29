import test from 'node:test';
import assert from 'node:assert/strict';
import {verified} from '../worker/genre-verified.js';
import {step,progress,results} from '../worker/genre-job.js';
import {local} from '../scripts/local.mjs';
test('verified batch imports exactly matching recording IDs, never changes underlying tracks, resumes idempotently',async()=>{
 const {DB}=local(),tracks=verified.map(v=>{const [name,artist,primaryArtist,album,duration,genre,released]=JSON.parse(v.fingerprint);return {id:v.id,name,artist,primaryArtist,album,duration,genre,released}});
 const expected=tracks.length,original=JSON.stringify(tracks);
 const checkDate=Date.now;try{Date.now=()=>Math.max(...verified.map(x=>x.result.attempted))+1000;
 assert.equal((await step(DB,tracks,async()=>'',()=>{throw Error('no provider') })).seeded,expected);
 assert.equal((await progress(DB,tracks)).matched,expected);
 assert.equal(JSON.stringify(tracks),original);
 DB.prepare('UPDATE genre_job SET until_ms=0 WHERE id=1').bind().run();
 assert.equal((await step(DB,tracks,async()=>'',()=>{throw Error('no provider') })).status,'idle');
 assert.equal((await results(DB,[{...tracks[0],duration:999}])).get(tracks[0].id),null);
 }finally{Date.now=checkDate}
});
