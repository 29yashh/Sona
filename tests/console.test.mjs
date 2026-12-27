import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync('client/console.js','utf8');
test('guided upload handles local details, rights, duplicate prevention and draft vs publish',async()=>{
 for(const mode of ['draft','publish','duplicate']){
  const nodes={},noop=()=>{},$=k=>nodes[k]??={value:'',addEventListener:noop,replaceChildren:noop,parentElement:{querySelector:noop},reportValidity:()=>true,querySelectorAll:()=>[],pause:noop,removeAttribute:noop};
  const steps=Array.from({length:4},()=>({firstChild:{},setAttribute:noop,removeAttribute:noop}));
  $('#guide').querySelectorAll=()=>steps;
  const saved=[],items=[{id:'a',name:'Artist',kind:'artist'},{id:'b',kind:'album',name:'Album',parent:'a'}];
  const file=new File(['ID3song'],'example.mp3');
  if(mode==='duplicate')items.push({audioDigest:Buffer.from(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())).toString('hex'),name:'Existing'});
  const ctx={$,crypto,URL,FormData,run:f=>f(),msg:noop,files:{parse:async()=>({name:'Title',artist:'Artist',album:'Album'})},esc:String,artists:()=>[],actor:noop,artistKey:s=>s.toLowerCase(),duration:async()=>130,fields:()=>new FormData(),compressArt:noop,refresh:noop,api:async f=>{if(!f)return {items};saved.push(f);return {id:'new'}}};
  vm.runInNewContext(src.slice(src.lastIndexOf('\n(()=>{')),ctx);
  $('#oneFile').files=[file];await $('#oneFile').onchange();
  assert.equal($('#oneName').value,'Title');assert.equal(steps[1].className,'active');
  if(mode==='duplicate'){await assert.rejects($('#oneDraft').onclick(),/Duplicate/);assert.equal(saved.length,0);continue}
  if(mode==='draft')await $('#oneDraft').onclick();
  else{
   $('#nextStep').onclick();$('#nextStep').onclick();
   await assert.rejects($('#nextStep').onclick(),/rights/);
   $('#rightsCheck').checked=true;await $('#nextStep').onclick()
  }
  assert.equal(saved.length,1);assert.equal(saved[0].get('parent'),'b');
  assert.equal(saved[0].get('publishNow'),mode==='publish'?'yes':null);
  assert.equal(steps[0].className,'active')
 }
});
test('pagination retains all matching songs for bulk edit and resets on filter changes',()=>{
 const nodes={},$=k=>nodes[k]??={querySelectorAll:()=>[]};
 const ui=vm.runInNewContext(src.slice(0,src.indexOf('\n(()=>{'))+';layout',{$,kind:'song',document:{addEventListener(){}}});
 const songs=Array.from({length:24},(_,id)=>({id}));
 assert.equal(ui.paginate(songs).length,10);assert.equal(ui.filtered().length,24);
 assert.equal(ui.paginate(songs.slice(-3)).length,3);assert.equal(ui.filtered()[0].id,21)
});
