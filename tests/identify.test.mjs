import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync('client/identify.js','utf8');
function load(fetch){
 const window={};vm.runInNewContext(code,{window,fetch,URLSearchParams,AbortSignal,Date,setTimeout});return window.sonaIdentify
}
test('missing artist search sends title only and compares duration locally',async()=>{
 const api=load(async url=>{
  assert.equal(new URL(url).searchParams.get('term'),'Aaoge Tum Kabhi');
  return Response.json({results:[{trackName:'Aaoge Tum Kabhi',trackTimeMillis:201000,artistName:'A',collectionName:'Album'},{trackName:'Aaoge Tum Kabhi',trackTimeMillis:270000,artistName:'B'}]})
 });
 const r=await api.search('Aaoge Tum Kabhi',200);
 assert.equal(r.confident,true);assert.equal(r.matches.length,1);assert.equal(r.matches[0].artist,'A');
});
test('ambiguous recordings require review and title mismatches are excluded',()=>{
 const api=load();
 const rows=['A','B'].map(artistName=>({trackName:'Dooron Dooron',duration:201,artistName}));
 assert.equal(api.rank(rows,'Dooron Dooron',200).confident,false);
 assert.equal(api.rank(rows,'Other',200).matches.length,0)
});
test('fallback gives artist when first service unavailable',async()=>{
 const api=load(async url=>{if(url.includes('itunes'))throw Error();return Response.json([{artistName:'A',trackName:'Kehne Lagaa',duration:166}])});
 assert.equal((await api.search('Kehne Lagaa',166)).matches[0].artist,'A')
});
test('artist release detection prioritizes tags and checks artist conflicts',async()=>{
 const api=load(),duration=()=>assert.fail('should not need online lookup');
 for(const [album,expected] of [['P-Pop Culture','P-Pop Culture'],['Example - Single',''],['Singles','']]){
  const r=await api.releaseFor('Karan Aujla','Example',{artist:'Karan Aujla / Ikky',album},duration);
  assert.equal(r.album,expected);assert.equal(r.safe,true)
 }
 assert.equal((await api.releaseFor('Artist','Test',{artist:'Other',album:'Album'},duration)).safe,false)
});
test('artist search filters same title, detects singles and flags ambiguous releases',async()=>{
 const track={trackName:'Example',artistName:'Artist',trackTimeMillis:205000,trackNumber:3};
 for(const [names,safe,album] of [[['First'],true,'First'],[['Example - Single'],true,''],[['First','Other'],false,'First']]){
  const api=load(async url=>{
   assert.equal(new URL(url).searchParams.get('term'),'Example Artist');
   return Response.json({results:[{...track,artistName:'Other',collectionName:'Wrong'},...names.map(collectionName=>({...track,collectionName}))]})
  });
  const r=await api.releaseFor('Artist','Example',{},async()=>205);
  assert.equal(r.safe,safe);assert.equal(r.album,album);assert.equal(r.trackNo,3)
 }
});
