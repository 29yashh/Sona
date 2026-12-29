import test from 'node:test';
import assert from 'node:assert/strict';

import app from '../worker/index.js';
import {local} from '../scripts/local.mjs';
const audio=Buffer.alloc(4096);
audio.write('ID3');
function setup(){
 const env=local();
 async function call(path,user='',data,headers={}){
  if(user)Object.assign(headers,{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid'});
  let body;
  if(data){body=new FormData();for(const [k,v] of Object.entries(data))body.set(k,v);headers['x-sona-edit']='1'}
  return app.fetch(new Request('https://sona.test'+path,{method:data?'POST':'GET',headers,body}),env)
 }
 const manage='/api/music/manage';
 const send=(o,u='owner')=>call(manage,u,{action:'save',...o});
 const list=async()=> (await (await call(manage,'owner')).json()).items;
 const add=async o=>{const r=await send(o);assert.equal(r.status,200,await r.clone().text());return (await r.json()).id};
 return {call,send,list,add,env}
}
import {rank,variants,delay} from '../worker/lyrics.js'
test('credit splitting, variants, negative matches and backoff',()=>{
 const s={name:'Kallo (Official Video)',artist:'Komal Chaudhary/Harjeet Deewana',duration:200}
 assert.equal(variants(s).length,3)
 for(const name of ['Kallo','ਪੰਜਾਬੀ','हिन्दी','Hello']){
 const t={...s,name},r={trackName:name,artistName:'Komal Chaudhary',duration:200}
 assert.equal(rank(t,r),95)
 assert.equal(rank(t,{...r,artistName:'Different'}),0)
 assert.equal(rank(t,{...r,trackName:name+' Remix'}),0)
 assert.equal(rank(t,{...r,duration:220}),0)
 }
 assert.ok(delay('180',1)>=180)
})
test('studio queue, checkpoints, rights, permissions, history and requests',async()=>{
 const {env,add,send,list,call}=setup()
 const parent=await add({kind:'artist',name:'Artist'})
 const id=await add({parent,kind:'song',name:'Title',duration:123,audio:new File([audio],'test.mp3')})
 const run=async(op,opt={},owner=true)=>app.fetch(new Request('https://sona.test/api/music/lyric-studio',{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1',...(owner?{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.invalid'}:{})},body:JSON.stringify({op,id,...opt})}),env)
 assert.equal((await run('list',{},false)).status,403)
 assert.equal((await (await run('list')).json()).items[0].state,'queued')
 await send({action:'publish',id,revision:(await list()).find(t=>t.id===id).revision,rights:'yes'})
 for(let i=0;i<2;i++)assert.equal((await run('request',{},false)).status,200)
 await run('pause',{pause:true})
 assert.ok((await (await run('step')).json()).idle)
 await run('cancel',{ids:[id]})
 await run('queue',{ids:[id]})
 assert.equal((await (await run('read')).json()).job.state,'queued')
 const body='[00:00.00] Test'
 await run('draft',{body})
 await run('queue',{ids:[id]})
 assert.equal((await (await run('read')).json()).job.draft,body)
 assert.equal((await run('publish',{body})).status,400)
 assert.equal((await run('publish',{body,rights:true})).status,200)
 assert.equal((await run('publish',{body,rights:true})).status,409)
 assert.equal((await (await call('/api/music/lyrics/'+id)).json()).lyrics,body)
 assert.equal((await (await run('list')).json()).items[0].resolved,1)
 assert.equal((await (await run('read')).json()).history.length,1)
})
test('rate limit persists, retry with provider failure leaves published lyrics intact',async()=>{
 const {env,add}=setup(),parent=await add({kind:'artist',name:'Artist'})
 const id=await add({parent,kind:'song',name:'Title',duration:123,audio:new File([audio],'test.mp3')})
 const run=async(op,opt={})=>(await app.fetch(new Request('https://sona.test/api/music/lyric-studio',{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1','oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.invalid'},body:JSON.stringify({op,id,...opt})}),env)).json()
 await run('publish',{body:'test',rights:true})
 await run('queue',{ids:[id]})
 const orig=global.fetch
 try{
 global.fetch=async()=>new Response(null,{status:429,headers:{'Retry-After':'300'}})
 assert.equal((await run('step')).state,'retry')
 assert.equal((await run('step')).idle,true)
 const j=(await run('read')).job
 assert.ok(j.due-j.updated>=300)
 env.DB.prepare('UPDATE lyric_config SET next=0').bind().run()
 env.DB.prepare('UPDATE lyric_jobs SET due=0').bind().run()
 global.fetch=async()=>new Response(null,{status:403})
 assert.equal((await run('step')).state,'failed')
 assert.equal((await run('read')).body,'test')
 }finally{global.fetch=orig}
})
