import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync('client/genres.js','utf8');
function device(db=new Map()){
 const jobs=[],ctx={esc:String,setTimeout:f=>jobs.push(f),localStorage:{getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)},attr:(a,k)=>a+'='+k,count:n=>n+' songs'};
 vm.runInNewContext(source,ctx);
 return {...ctx.sonaGenres,jobs,flush(){while(jobs.length)jobs.shift()()}}
}
test('explicit tags, version isolation and abstentions',()=>{
 const d=device();
 for(const [raw,expected] of [['Punjabi',''],['Hindi',''],['party',''],['Live',''],['Remix',''],['',''],['Punjabi Pop','Pop'],['Desi Hip-Hop/Rap','Hip-Hop'],['Bhangra; Punjabi Folk','Bhangra,Folk'],['R&B, Soul','R&B,Soul'],['(13)','Pop'],['Ghazals','Ghazal'],['Qawwali','Qawwali'],['Rock;Rock','Rock']])assert.equal(d.classify(raw).join(),expected)
});
test('interrupt, restart offline, duplicate ID, new imports and revised tags',()=>{
 const db=new Map(),a=Array.from({length:77},(_,id)=>({id,genre:'Rock;Pop'})),before=JSON.stringify(a);
 let d=device(db);d.scan(a);d.jobs.shift()();d.jobs.shift()();assert.equal(db.size,24);
 d=device(db);d.scan(a);d.flush();assert.equal(db.size,77);assert.equal(JSON.stringify(a),before);
 const map=d.groups([...a,a[0],{id:78,name:'Rock remix'}]);d.flush();
 assert.equal(map.get('Rock').length,77);assert.equal(map.get('All Songs').length,78);assert.equal(map.get('Uncategorized').length,1);
 assert.match(d.grid(map),/genre=Pop.*77 songs/);
 d.scan([{id:78,genre:'Bhangra'}]);d.flush();assert.equal(db.size,78);assert.match(db.get('sona.genre.1.78'),/Bhangra/)
});
test('storage failure retains playable rows and retries',()=>{
 const db=new Map(),d=device(db),a=[{id:1,genre:'Pop'}];
 db.set=()=>{throw Error()};assert.equal(d.groups(a).get('Pop')[0],a[0]);d.flush();
 delete db.set;d.scan(a);d.flush();assert.equal(db.size,1)
});
