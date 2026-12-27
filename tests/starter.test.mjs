import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('starter cleanup keeps personal playlists and shared track data',()=>{
 const init=readFileSync('client/player.js','utf8').split('const player=')[0];
 const load=data=>JSON.parse(vm.runInNewContext(init+'JSON.stringify(p)',{localStorage:{getItem:()=>JSON.stringify(data)}}));
 assert.deepEqual(load({}).lists,[]);
 const p=load({show:true,lists:[{mix:true,ids:['1']},{name:'Mine',ids:['2','local','shared']}],fav:['3','shared'],history:['4','local'],lyrics:{shared:'text'}});
 assert.deepEqual(p.lists,[{name:'Mine',ids:['local','shared']}]);
 assert.deepEqual(p.fav,['shared']);
 assert.deepEqual(p.history,['local']);
 assert.equal(p.lyrics.shared,'text');
});
