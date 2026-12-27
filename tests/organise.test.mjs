import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=name=>readFileSync('client/'+name+'.js','utf8');
test('embedded ID3 fields, suggested singles, track order and review rules',async()=>{
 const ctx={window:{},TextDecoder,Blob,artists:()=>[],find:()=>null,$:()=>({})};
 vm.runInNewContext(read('lyrics'),ctx);
 const files=vm.runInNewContext(read('files')+';files',ctx);
 const frames=Object.entries({TIT2:'Track',TRCK:'03/12',TALB:'Record',TPE1:'Artist'}).map(([tag,value])=>Buffer.concat([Buffer.from(tag),Buffer.from([0,0,0,value.length+1,0,0,3]),Buffer.from(value)]));
 const data=Buffer.concat(frames);
 const tags=await files.parse(new Blob(['ID3',Buffer.from([3,0,0,0,0,0,data.length]),data]),true);
 assert.equal(tags.track,'03/12');
 const suggest=vm.runInNewContext(read('organise').split(' async function onlineCover')[0]+'return suggest})()',ctx);
 const result=suggest({name:'Unknown'},tags,false);
 assert.equal(result.safe,true);assert.equal(result.trackNo,3);assert.equal(result.album,'Record');
 assert.equal(suggest({name:'Unknown'},{...tags,album:'Track - Single'},false).album,'');
 const raw=suggest({name:'02. Artist - Song (Official Video)'},{},false);
 assert.equal(raw.safe,false);assert.equal(raw.name,'Song');assert.equal(raw.artist,'Artist');assert.equal(raw.trackNo,2);
 assert.equal(suggest({name:'7.7 Magnitude'},{},false).trackNo,0)
});
