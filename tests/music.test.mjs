import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import app from '../worker/index.js';
import {local} from '../scripts/local.mjs';
const audio=readFileSync('client/music/1.mp3');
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
 return {call,send,list,add}
}
test('guest and non-owner denied admin reads and edits',async()=>{
 const {call,send}=setup();
 for(const u of ['','other']){
  assert.equal((await call('/admin',u)).status,u?403:302);
  assert.equal((await call('/api/music/manage',u)).status,u?403:401);
  assert.equal((await send({kind:'artist',name:'Fake'},u)).status,u?403:401)
 }
});
test('draft to public stream, artwork, seeking, unpublish and delete',async()=>{
 const {call,send,add,list}=setup();
 const artist=await add({kind:'artist',name:'Artist'});
 const album=await add({kind:'album',name:'Album',parent:artist,cover:new File([Uint8Array.of(255,216,255,217)],'x.jpg'),featured:'yes'});
 const meta={kind:'song',name:'Track',parent:album,duration:123};
 assert.equal((await send({...meta,audio:new File(['invalid'],'x.mp3')})).status,400);
 const id=await add({...meta,audio:new File([audio],'x.mp3')});
 const file='/api/music/audio/'+id;
 const patch=async action=>send({action,id,revision:(await list()).find(x=>x.id===id).revision,rights:'yes'});
 assert.equal((await call(file)).status,404);
 assert.equal((await call(file,'owner')).status,200);
 assert.equal((await (await call('/api/music')).json()).songs.length,0);
 assert.equal((await patch('publish')).status,200);
 for(const u of ['','visitor']){
  const {songs}=await (await call('/api/music',u)).json();
  assert.equal(songs.length,1);const [song]=songs;
  assert.equal(song.artist,'Artist');assert.equal(song.album,'Album');assert.equal(song.featured,true);
  assert.equal((await call(song.art,u)).status,200);
  const res=await call(song.source,u,null,{Range:'bytes=100-299'});
  assert.equal(res.status,206);assert.equal(res.headers.get('Content-Range'),'bytes 100-299/'+audio.length);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),audio.subarray(100,300));
  assert.equal((await call(file,u,null,{Range:'bytes=999999999-'})).status,416)
 }
 assert.equal((await patch('hide')).status,200);
 assert.equal((await call(file,'visitor')).status,404);
 assert.equal((await patch('delete')).status,200);
 assert.equal((await call(file,'owner')).status,404)
});
