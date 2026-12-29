import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../worker/index.js';
import {local} from '../scripts/local.mjs';
const base={mode:'system',light:'cream',dark:'amoled',colors:{dark:{button:'#225577'},light:{}},size:18,font:'lora',radius:19,spacing:95,sidebar:'right',cards:'list',bar:'floating',image:'',blur:3,opacity:40};
function start(){
 const env=local();
 const visit=async(user='visitor',path='',value=null,extra={},image=null)=>{
  const headers=user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid'}:{};
  let body;
  if(value){
   headers['x-sona-edit']='1';body=new FormData;body.set('appearance',JSON.stringify(value));
   if(image)body.set('image-'+value.theme.image,image,'test.jpg');
  }
  return app.fetch(new Request('https://local.invalid/api/appearance'+path,{method:body?'PUT':'GET',body,headers:{...headers,...extra}}),env)
 };
 return visit;
}
const entry=(theme=base)=>({theme,saved:[{name:'My Look',theme}],revision:0});
test('only the authenticated owner can set defaults',async()=>{
 const call=start();
 assert.equal((await call(null,'/personal',entry())).status,401);
 assert.equal((await call(null,'/site',entry())).status,401);
 assert.equal((await call('visitor','/personal',{...entry(),admin:true})).status,403);
 assert.equal((await call('visitor','/site',{...entry(),admin:true,scope:'site'})).status,403);
 assert.equal((await call('owner','/site',entry(),{'sec-fetch-site':'cross-site'})).status,403);
 assert.equal((await call('owner','/site',entry())).status,200);
 const own=await(await call('owner')).json(),other=await(await call('visitor')).json();
 assert.equal(own.admin,true);assert.equal(other.admin,false);assert.equal(other.site.saved.length,0);assert.equal(own.site.saved.length,1);
 assert.deepEqual(other.site.theme,base);
});
test('personal scopes, saved themes, conflicts, and following defaults',async()=>{
 const call=start();const theme={...base,size:16};
 await call('owner','/site',entry());
 assert.equal((await call('owner','/personal',{...entry(theme),scope:'user:b'})).status,200);
 const mine=await(await call('owner')).json(),theirs=await(await call('b')).json();
 assert.equal(theirs.personal.theme,null);assert.deepEqual(mine.personal.theme,theme);
 assert.equal(theirs.personal.saved.length,0);assert.deepEqual(mine.personal.saved[0].theme,theme);
 assert.equal((await call('owner','/personal',entry())).status,409);
 assert.equal((await call('owner','/personal',{...mine.personal,theme:null})).status,200);
 const updated=await(await call('owner')).json();
 assert.equal(updated.personal.theme,null);assert.equal(updated.personal.saved.length,1);assert.deepEqual(updated.site.theme,base)
});
test('settings are bounded and colors cannot inject CSS',async()=>{
 const call=start();
 for(const change of [{size:100},{font:'other'},{mode:'invalid'},{colors:{dark:{bg:'url(unknown)'}}},{image:'../path'},{spacing:0}])
 assert.equal((await call('owner','/personal',entry({...base,...change}))).status,400);
 assert.equal((await call('owner','/personal',{...entry(),saved:Array(13).fill({name:'Test',theme:base})})).status,400);
});
test('local object store restricts background reads and clears removed images',async()=>{
 const call=start(),theme={...base,image:crypto.randomUUID()};
 const test=new Blob([Uint8Array.of(255,216,255,224,0,4,1,2,255,217)],{type:'image/jpeg'});
 const write=await call('owner','/personal',entry(theme),{},test);
 assert.equal(write.status,200);const saved=await write.json();
 const url='/personal/'+saved.theme.image;
 assert.equal(saved.saved[0].theme.image,saved.theme.image);
 assert.equal((await call('b',url)).status,404);
 assert.equal((await call('owner',url)).status,200);
 assert.equal((await call(null,url)).status,401);
 assert.equal((await call('owner','/personal',{revision:saved.revision,saved:[],theme:null})).status,200);
 assert.equal((await call('owner',url)).status,404)
});
test('a site background can be inherited and retained after defaults change',async()=>{
 const call=start(),image=crypto.randomUUID();
 const sample=new Blob([Uint8Array.of(255,216,255,224,0,4,3,4,255,217)],{type:'image/jpeg'});
 const site=await(await call('owner','/site',entry({...base,image}),{},sample)).json();
 const changed=await(await call('owner','/personal',entry({...site.theme,bar:'classic'}))).json();
 assert.ok(changed.theme.image);assert.notEqual(site.theme.image,changed.theme.image);
 assert.equal((await call('visitor','/site/'+site.theme.image)).status,200);
 await call('owner','/site',{...site,theme:null});
 assert.equal((await call('visitor','/site/'+site.theme.image)).status,404);
 assert.equal((await call('owner','/personal/'+changed.theme.image)).status,200)
});
test('new mobile settings persist without invalidating legacy themes',async()=>{
 const call=start(),theme={...base,mobileBars:'wide',mobileNav:'icons'};
 assert.equal((await call('owner','/site',entry({...theme,mobileBars:'invalid'}))).status,400);
 assert.equal((await call('owner','/site',entry(theme))).status,200);
 const visible=await (await call('visitor')).json();
 assert.deepEqual(visible.site.theme,theme);
});
