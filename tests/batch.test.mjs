import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('batch continues after errors, skips renamed copies and retries only pending files',async()=>{
 const code=readFileSync('client/manage.js','utf8');
 const file=new File(['ID3song'],'one.mp3');
 const pending=['one','two','three'].map((name,i)=>({name,filename:name+'.mp3',artist:i?'artist':'',file,size:file.size,state:{}}));
 const calls=[],noop=()=>{};
 const ctx={pending,all:[],window:{crypto},crypto,FormData,Error,artists:()=>[{id:'artist'}],fields:()=>new FormData(),
 duration:async()=>12,api:async f=>calls.push(f.get('name')),refresh:noop,drawBatch:noop,$:()=>({}),statusText:{},uploading:false,stopRequested:false};
 const upload=vm.runInNewContext(code.slice(code.indexOf('async function uploadBatch'),code.indexOf("$('#drafts').onclick"))+';uploadBatch',ctx);
 await upload(false);
 assert.deepEqual(calls,['two']);assert.match(ctx.statusText.textContent,/1 saved · 1 duplicates skipped · 1 failed/);
 pending[0].artist='artist';pending[0].file=new File(['ID3other'],'other.mp3');
 await upload(false);assert.deepEqual(calls,['two','one'])
});
test('creating an album after picking files assigns its ID and protects custom singles',async()=>{
 const code=readFileSync('client/manage.js','utf8');
 const nodes={},$=key=>nodes[key]??={value:'',files:[],setAttribute(){}};
 const pending=[{artist:'A',album:''},{artist:'B',album:'',custom:true}];
 const artist=$('#artist'),release=$('#release'),calls=[],all=[{id:'A',name:'Artist',kind:'artist'}];
 artist.value='A';$('#albumName').value='Record';
 const noop=()=>{};
 const context={pending,artist,release,$,all,find:id=>all.find(t=>t.id===id),albums:id=>all.filter(t=>t.parent===id),
 run:fn=>fn(),fields:()=>new FormData(),api:async f=>{calls.push(Object.fromEntries(f));all.push({...calls[0],id:'LP'});return {id:'LP'}},
 refresh:noop,drawBatch:noop,msg:noop,chooseRelease:(sel,id,value)=>sel.value=value};
 vm.runInNewContext(code.slice(code.indexOf('function applyDestination'),code.indexOf("$('#tracks').onchange")),context);
 await $('#createAlbum').onclick();
 assert.equal(calls[0].parent,'A');assert.equal(calls[0].kind,'album');
 assert.equal(pending[0].album,'LP');assert.equal(pending[1].album,'');
 $('#apply').onclick();assert.equal(pending[1].album,'LP');assert.equal(pending[1].artist,'A');
 assert.equal($('#albumFields').hidden,true)
});
test('release review reuses artist albums, creates one album per new title and preserves manual choices',async()=>{
 const src=readFileSync('client/organise.js','utf8');
 const records=[{name:'Artist',kind:'artist',id:'A'},{kind:'album',parent:'A',id:'old',name:'Existing'},{kind:'album',parent:'B',id:'other',name:'Next'}];
 const pending=['Existing','Next','NEXT','','Skip'].map((album,i)=>({album:i===4?'old':'',custom:i===4,artist:'A'}));
 const proposals=pending.map((t,i)=>({t,focusId:'A',el:{remove(){}},pick:{checked:true},label:{},inputs:{artist:{value:'Artist'},album:{value:['existing','Next','NEXT','','Skip'][i]},name:{value:'Name'},genre:{value:''},trackNo:{value:'1',checkValidity:()=>true}}}));
 let created=0;
 const noop=()=>{};
 const ctx={pending,proposals,confirm:()=>true,tell:noop,api:async f=>f?{id:'new'+(++created)}:{items:records},localStorage:{setItem:noop},key:'k',fields:()=>new FormData(),number:Number,$:()=>({}),refresh:noop,close:noop,batchUndo:[],same:(a,b)=>a.toLowerCase()===b.toLowerCase()};
 await vm.runInNewContext(src.slice(src.indexOf('async function approve('),src.indexOf('async function undoLast'))+';approve(false)',ctx);
 assert.equal(created,1);assert.deepEqual(pending.map(t=>t.album),['old','new1','new1','','old']);
 assert.equal(ctx.proposals.length,1)
});
