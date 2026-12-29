import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync('client/library.js','utf8');
const window={addEventListener(){}};
vm.runInNewContext(source,{window,document:{addEventListener(){}}});
const {recent,filtered}=window.sonaLibrary;
test('recently listened uses ordered history only, removes duplicates and missing tracks',()=>{
 const map=new Map([['a',{id:'a'}],['b',{id:'b'}],['c',{id:'c'}]]);
 assert.deepEqual(Array.from(recent(['b','bad','a','b'],x=>map.get(x)),x=>x.id),['b','a']);
 assert.equal(recent([],x=>map.get(x)).length,0);
 assert.equal(recent(['a','b'],x=>map.get(x),1).length,1);
});
test('playlist filtering and sorting never mutate the underlying lists',()=>{
 const items=[{name:'Zebra'},{name:'Aujla Mix'},{name:'Aujla Live'}];
 assert.deepEqual(Array.from(filtered(items,'AUJLA','name'),x=>x.name),['Aujla Live','Aujla Mix']);
 assert.equal(items[0].name,'Zebra');
 assert.equal(filtered(items,'missing','default').length,0);
});
