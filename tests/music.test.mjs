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
test('music videos follow song permissions and support range reads, replacement and removal',async()=>{
 const {call,add,send,list,env}=setup();
 const parent=await add({kind:'artist',name:'A'});
 const id=await add({name:'Track',kind:'song',parent,duration:120,audio:new File([audio],'a.mp3')});
 const path='/api/music/video/'+id;
 const rev=async()=>(await list()).find(x=>x.id===id).revision;
 const video=async(method='PUT',user='owner',data='0000ftypisom0000')=>app.fetch(new Request('https://sona.test'+path,{method,headers:{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid','x-sona-edit':'1','x-revision':await rev(),'x-rights':'yes','content-type':'video/mp4','content-length':String(data.length)},body:method==='PUT'?data:undefined}),env);
 assert.equal((await video('PUT','other')).status,403);
 assert.equal((await video('PUT','owner','not a valid clip')).status,400);
 assert.equal((await video()).status,200);
 assert.equal((await call(path)).status,404);
 assert.equal((await call(path,'owner')).status,200);
 const change=async action=>send({action,id,revision:await rev(),rights:'yes'});
 await change('publish');
 const song=(await (await call('/api/music')).json()).songs[0];
 assert.ok(song.video.startsWith(path));
 const r=await call(song.video,'',null,{Range:'bytes=4-7'});
 assert.equal(r.status,206);assert.equal(await r.text(),'ftyp');
 await video('PUT','owner','0000ftypisom2222');
 assert.equal(await (await call(path)).text(),'0000ftypisom2222');
 await change('hide');assert.equal((await call(path)).status,404);
 assert.equal((await video('DELETE')).status,200);
 assert.equal((await call(path,'owner')).status,404);
 assert.equal((await call('/api/music/audio/'+id,'owner')).status,200)
});
test('admin synced lyrics follow publication across guest sessions and protect concurrent edits',async()=>{
 const {env,call,send,add,list}=setup();
 const parent=await add({kind:'artist',name:'Test'});
 const id=await add({parent,kind:'song',name:'Test',duration:123,audio:new File([audio],'test.mp3')});
 const path='/api/music/lyrics/'+id;
 const update=async(lyrics,version='',user='owner',origin='https://sona.test')=>app.fetch(new Request('https://sona.test'+path,{method:'PUT',headers:{origin,'x-sona-edit':'1',...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid'}:{})},body:JSON.stringify({lyrics,version})}),env);
 const action=async action=>send({action,id,revision:(await list()).find(t=>t.id===id).revision,rights:'yes'});
 const text='[00:01.50] ਸੰਗੀਤ\n[00:05.25] Second line';
 assert.equal((await update(text,'','owner','https://elsewhere.invalid')).status,403);
 const saved=await (await update(text)).json();
 assert.equal(saved.lyrics,text);
 assert.equal((await call(path)).status,404);
 assert.equal((await action('publish')).status,200);
 for(const user of ['','reader']){
  assert.deepEqual(await (await call(path,user)).json(),saved);
  assert.equal((await update('unauthorized',saved.version,user)).status,user?403:401);
 }
 assert.equal((await (await call('/api/music')).json()).songs[0].lyricVersion,saved.version);
 assert.equal((await update('stale')).status,409);
 const changed=await (await update('New',saved.version)).json();
 assert.equal((await (await call(path)).json()).lyrics,'New');
 assert.equal((await update('old',saved.version)).status,409);
 await action('hide');assert.equal((await call(path)).status,404);
 await update('',changed.version);await action('publish');
 assert.equal((await (await call(path)).json()).lyrics,'');
 assert.equal((await action('delete')).status,200);
 assert.equal((await call(path,'owner')).status,404)
});
test('artist profiles follow published albums and singles, with independent photo updates',async()=>{
 const {call,send,list,add}=setup();
 const jpg=n=>new File([Uint8Array.of(255,216,n,255,217)],'art.jpg');
 const artist=await add({kind:'artist',name:'A',bio:'My bio',cover:jpg(1),banner:jpg(2)});
 const album=await add({kind:'album',name:'Record',parent:artist});
 const patch=async(id,data)=>send({id,revision:(await list()).find(x=>x.id===id).revision,...data});
 const songs=async()=> (await (await call('/api/music')).json()).songs;
 for(const parent of [artist,album]){
  const id=await add({kind:'song',name:'Example',parent,duration:60,audio:new File([audio,parent],'track.mp3')});
  assert.equal((await call('/api/music/portrait/'+id)).status,404);
  assert.equal((await patch(id,{action:'publish',rights:'yes'})).status,200);
  const track=(await songs()).find(t=>t.id===id);
  assert.equal(track.artistId,artist);
  assert.equal(track.albumId,parent===artist?'':album);
  assert.equal(track.bio,'My bio');
  assert.equal(new Uint8Array(await (await call(track.portrait)).arrayBuffer())[2],1);
  assert.equal(new Uint8Array(await (await call(track.banner)).arrayBuffer())[2],2);
 }
 assert.equal((await patch(artist,{name:'A',bio:'Updated',cover:jpg(3)})).status,200);
 for(const s of await songs()){
  assert.equal(s.bio,'Updated');
  assert.equal(new Uint8Array(await (await call(s.portrait)).arrayBuffer())[2],3);
  assert.equal(new Uint8Array(await (await call(s.banner)).arrayBuffer())[2],2);
 }
});
test('album moves retain audio and publication and reject stale or cross-artist edits',async()=>{
 const {add,send,list,call}=setup();
 const parent=await add({kind:'artist',name:'Singer'});
 const other=await add({kind:'artist',name:'Other'});
 const album=await add({kind:'album',parent,name:'Record'});
 const wrong=await add({kind:'album',parent:other,name:'Other record'});
 const song=await add({kind:'song',parent,name:'Single',duration:120,audio:new File([audio],'track.mp3')});
 const rev=async id=>(await list()).find(x=>x.id===id).revision;
 const move=async id=>({action:'moveTrack',id:song,revision:await rev(song),parent:id,albumRevision:await rev(id)});
 assert.equal((await send(await move(wrong))).status,400);
 await send({action:'publish',rights:'yes',id:song,revision:await rev(song)});
 const data=await move(album);
 assert.equal((await send(data,'other')).status,403);
 assert.equal((await send(data)).status,200);
 assert.equal((await send(data)).status,409);
 const [track]=(await (await call('/api/music')).json()).songs;
 assert.equal(track.albumId,album);
 assert.equal(track.id,song);
 assert.equal((await call(track.source)).status,200);
});
test('mixed releases publish only confirmed tracks under the correct artists',async()=>{
 const {add,call,send}=setup();
 const a=await add({kind:'artist',name:'A'}),b=await add({kind:'artist',name:'B'});
 const album=await add({kind:'album',name:'Record',parent:a});
 const song={kind:'song',name:'One',parent:album,duration:100,audio:new File([audio],'a.mp3'),publishNow:'yes'};
 assert.equal((await send(song)).status,400);
 await add({...song,rights:'yes'});
 await add({...song,audio:new File([audio,'2'],'two.mp3'),name:'Two',parent:b,rights:'yes'});
 await add({...song,audio:new File([audio,'3'],'three.mp3'),name:'Private',publishNow:''});
 const {songs}=await (await call('/api/music')).json();
 assert.deepEqual(songs.map(s=>[s.name,s.artist,s.album]).sort(),[['One','A','Record'],['Two','B','Singles']])
});
test('duplicate detection includes renamed files, older library, simultaneous requests and drafts',async()=>{
 const {send,add,list,env}=setup();
 const parent=await add({kind:'artist',name:'Artist'});
 const meta={kind:'song',name:'Original',parent,duration:120,audio:new File([audio],'a.mp3')};
 const responses=await Promise.all([send(meta),send(meta)]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const track=(await list()).find(t=>t.kind==='song');
 await env.DB.prepare('UPDATE music SET audioDigest=NULL WHERE id=?').bind(track.id).run();
 const dup=await send({...meta,name:'Changed',audio:new File([audio],'renamed.mp3')});
 assert.equal(dup.status,409);assert.match((await dup.json()).error,/Original/);
 const other=Buffer.from(audio);other[100]=1;
 await add({...meta,audio:new File([other],'a.mp3')});
 assert.equal((await list()).filter(t=>t.kind==='song').length,2)
});
test('organisation preserves playback, publication and lyrics and supports revision-safe undo',async()=>{
 const {add,send,call,list}=setup();
 const a=await add({kind:'artist',name:'A'}),b=await add({kind:'artist',name:'B'});
 const album=await add({kind:'album',name:'Record',parent:b});
 const id=await add({kind:'song',name:'Before',parent:a,duration:99,publishNow:'yes',rights:'yes',audio:new File([audio],'a.mp3')});
 const before=(await list()).find(t=>t.id===id);
 const patch={id,revision:before.revision,name:'After',parent:album,trackNo:3,cover:new File([Uint8Array.of(255,216,255,217)],'c.jpg')};
 const saved=await (await send(patch)).json();
 const track=(await (await call('/api/music')).json()).songs[0];
 assert.equal(track.trackNo,3);assert.equal(track.artist,'B');assert.equal(track.album,'Record');
 assert.equal((await send(patch)).status,409);
 assert.equal((await send({id,revision:saved.revision,action:'removeEmptyGroup'})).status,400);
 assert.equal((await send({id,revision:saved.revision,name:before.name,parent:a,trackNo:0,removeAddedCover:'yes'})).status,200);
 const restored=(await list()).find(t=>t.id===id);
 for(const k of ['name','parent','published','audio','audioDigest','trackNo','cover'])assert.equal(restored[k],before[k])
});
test('Studio scheduling, listening, replacement, recycling, settings and backup',async()=>{
 const {call,send,list,add,env}=setup();
 const post=(path,data,user='owner')=>app.fetch(new Request('https://sona.test/api/studio/'+path,{method:'POST',headers:{'x-sona-edit':'1',origin:'https://sona.test','oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid','content-type':'application/json'},body:JSON.stringify(data)}),env);
 const parent=await add({kind:'artist',name:'Test'});
 const id=await add({kind:'song',name:'Demo',parent,duration:100,audio:new File([audio],'x.mp3')});
 const act=async(action,extra={})=>{const r=await send({action,id,revision:(await list()).find(t=>t.id===id).revision,rights:'yes',...extra});assert.equal(r.status,200,await r.clone().text())};
 const publicList=async()=> (await (await call('/api/music')).json()).songs;
 await act('schedule',{scheduled:Math.floor(Date.now()/1000)+5000});
 assert.equal((await publicList()).length,0);
 await act('publish');
 await act('save',{parent,name:'Demo',duration:150,audio:new File([audio,'new'],'y.mp3')});
 assert.equal((await publicList())[0].duration,150);
 const listener=crypto.randomUUID();
 for(const event of ['play','tick','skip'])assert.equal((await post('listen',{event,id,listener,seconds:15})).status,200);
 const stats=await (await call('/api/studio','owner')).json();
 assert.equal(stats.stats.daily,1);assert.equal(stats.stats.seconds,15);assert.equal(stats.songs[0].skips,1);
 await act('delete');assert.equal((await publicList()).length,0);
 const t=(await (await call('/api/music/manage','owner')).json()).trash[0];
 assert.equal((await send({action:'restore',id,revision:t.revision})).status,200);
 assert.equal((await publicList())[0].id,id);
 const cfg={maintenance:true,announcement:'Soon',sections:[{type:'songs',title:'Test',ids:[id]}]};
 assert.equal((await post('settings',cfg,'other')).status,403);
 assert.equal((await post('settings',cfg)).status,200);
 assert.equal((await publicList()).length,0);
 assert.equal((await call('/api/studio/backup','owner')).status,200);
});
test('owner edits home banner, listener sees saved settings, stale edits cannot overwrite it',async()=>{
 const {call}=setup();
 const image=new File([Uint8Array.of(255,216,255,217)],'banner.jpg');
 const data={settings:JSON.stringify({sections:[],hero:{title:'Night drive',label:'New',hidden:['shuffle','featured','invalid']}}),image};
 const headers={origin:'https://sona.test'};
 assert.equal((await call('/api/studio/settings','other',data,headers)).status,403);
 const res=await call('/api/studio/settings','owner',data,headers);
 assert.equal(res.status,200,await res.clone().text());
 const {hero}=await res.json();
 assert.deepEqual(hero.hidden,['shuffle','featured']);
 assert.equal(hero.background,'custom');
 const read=async user=>(await call('/api/music',user)).json();
 assert.equal((await read('owner')).canEditHome,true);
 const listener=await read('other');assert.equal(listener.canEditHome,false);
 assert.equal(listener.studio.hero.title,'Night drive');
 assert.equal((await call('/api/studio/settings','owner',data,headers)).status,409);
 const r=await call('/api/studio/banner?v='+hero.image);
 assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,4);
});
test('requests isolate users, deduplicate, retain positions and resolve after publication',async()=>{
 const {call,add,env}=setup();
 const send=(body,user='one',board=false)=>app.fetch(new Request('https://sona.test/api/requests'+(board?'?admin=1':''),{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1','oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid'},body:JSON.stringify(body)}),env);
 const read=async(user='one',board=false)=>(await call('/api/requests'+(board?'?admin=1':''),user)).json();
 const t={title:'Sound',artist:'Singer'},batch={src:'playlist:test',label:'Test',items:[t,t],start:0};
 assert.equal((await call('/api/requests')).status,401);
 assert.equal((await send({},'one',true)).status,403);
 assert.equal((await send(batch)).status,200);
 assert.equal((await (await send(batch)).json()).saved,0);
 assert.equal((await read('two')).items.length,0);
 await send({items:[t]},'two');
 const [x]=(await read('owner',true)).items;assert.equal(x.users,2);
 await send({cancel:true,k:x.k},'two');
 assert.equal((await read('owner',true)).items[0].users,1);
 const parent=await add({kind:'artist',name:'Singer'});
 const id=await add({kind:'song',name:'Sound',parent,duration:130,audio:new File([audio],'a.mp3'),rights:'yes',publishNow:'yes'});
 assert.deepEqual((await read()).lists[0].ids,[id,id]);
 assert.equal((await read()).items[0].status,'Added');
});
test('review overlay preserves original credits and refuses stale edits',async()=>{
 const {call,add,env}=setup();
 const parent=await add({kind:'artist',name:'Singer'});
 await env.DB.prepare('UPDATE music SET name=? WHERE id=?').bind('Singer/Cast',parent).run();
 const albumId=await add({kind:'album',parent,name:'Album'});
 const song=await add({kind:'song',parent,name:'Track',duration:123,rights:'yes',publishNow:'yes',audio:new File([audio],'a.mp3')});
 const post=(version,user='owner')=>app.fetch(new Request('https://sona.test/api/studio/intelligence',{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1','oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid'},body:JSON.stringify({song,albumId,artist:'Singer',aliases:'Singer A',version,reset:version===1})}),env);
 const read=async()=> (await (await call('/api/music')).json()).songs[0];
 assert.equal((await post(0,'other')).status,403);
 assert.equal((await post(0)).status,200);
 assert.equal((await post(0)).status,409);
 assert.equal((await read()).artist,'Singer');
 assert.equal((await read()).albumId,albumId);
 assert.equal((await post(1)).status,200);
 assert.equal((await read()).artist,'Singer/Cast');
 assert.equal((await read()).id,song)
});
test('cross-device library revisions, isolated users, private links and revocation',async()=>{
 const {env,call,add}=setup();
 const send=(data,user='one')=>app.fetch(new Request('https://sona.test/api/plus',{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1','oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid'},body:JSON.stringify(data)}),env);
 const read=async(user='one')=>(await call('/api/plus',user)).json();
 const parent=await add({kind:'artist',name:'Singer'});
 const song=await add({kind:'song',parent,name:'Track',duration:123,rights:'yes',publishNow:'yes',audio:new File([audio],'a.mp3')});
 const b={action:'sync',uid:(await read()).uid,rev:0,data:{fav:[song],history:[],followed:[],lists:[]}};
 assert.equal((await send(b)).status,200);
 assert.equal((await send(b)).status,409);
 assert.equal((await send(b,'two')).status,403);
 assert.equal((await read('two')).data,null);
 assert.deepEqual((await read()).data.fav,[song]);
 const local=crypto.randomUUID(),link=await (await send({action:'share',local,name:'Friends',ids:[song]})).json();
 const path='/api/plus?link='+link.id;
 await send({action:'private',local},'two');
 assert.deepEqual((await (await call(path)).json()).ids,[song]);
 await send({action:'private',local});
 assert.equal((await call(path)).status,404);
});
test('Chrome to WebView linking is single-use, scoped, persistent and revocable',async()=>{
 const {env,call}=setup();
 const post=(action,user='',code='',cookie='')=>app.fetch(new Request('https://sona.test/api/device',{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1',cookie,...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid'}:{})},body:JSON.stringify({action,code})}),env);
 assert.equal((await post('issue')).status,401);
 for(const user of ['owner','visitor']){
  const {code}=await (await post('issue',user)).json();
  const r=await post('redeem','',code);assert.equal(r.status,200);
  const cookie=r.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('redeem','',code)).status,403);
  assert.equal((await post('issue','','',cookie)).status,401);
  const read=()=>call('/api/plus','',null,{cookie});
  const account=await (await read()).json();
  assert.equal(account.uid,(await (await call('/api/plus',user)).json()).uid);
  assert.equal((await call('/admin','',null,{cookie})).status,user==='owner'?200:403);
  const save=await app.fetch(new Request('https://sona.test/api/plus',{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1',cookie},body:JSON.stringify({action:'sync',uid:account.uid,rev:0,data:{name:'Yash',fav:[],history:[],lists:[],followed:[]}})}),env);
  assert.equal(save.status,200);
  assert.equal((await (await call('/api/plus',user)).json()).data.name,'Yash');
  if(user==='owner')await post('revoke',user);else await post('logout','','',cookie);
  assert.equal((await read()).status,401)
 }
});
test('server-rendered browser link page verifies identity and never shows a code to anonymous visitors',async()=>{
 const {call,env}=setup();
 const visitor=await call('/link-app?returned=1');
 assert.equal(visitor.status,200);assert.match(await visitor.text(),/could not verify your browser session/);
 const status=await (await call('/api/device')).json();assert.equal(status.signedIn,false);assert.equal(status.canIssue,false);
 const header={'oai-authenticated-user-id':'stable-user'};
 const signed=await call('/link-app','',null,header);
 const html=await signed.text();assert.match(html,/Account verified/);assert.match(html,/Generate one-time code/);
 assert.equal(signed.headers.get('cache-control'),'no-store');
 const session=await (await call('/api/device','',null,header)).json();
 assert.equal(session.signedIn,true);assert.equal(session.canIssue,true);
 const post=(action,h={},code='',cookie='')=>app.fetch(new Request('https://sona.test/api/device',{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1',cookie,...h},body:JSON.stringify({action,code})}),env);
 assert.equal((await post('issue')).status,401);
 const issued=await post('issue',header);assert.equal(issued.status,200);const {code}=await issued.json();assert.match(code,/^[a-f0-9]{24}$/);
 const redeemed=await post('redeem',{},code);assert.equal(redeemed.status,200);
 const cookie=redeemed.headers.get('set-cookie').split(';')[0];assert.match(redeemed.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict/);
 assert.equal((await post('redeem',{},code)).status,403);
 assert.equal((await call('/admin','',null,{cookie})).status,403);
 const direct=await (await call('/api/plus','',null,header)).json();
 const linked=await (await call('/api/plus','',null,{cookie})).json();assert.equal(direct.uid,linked.uid);
});
