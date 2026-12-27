import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../worker/index.js';
import {local} from '../scripts/local.mjs';
test('owner creates delegated login, permissions and revocation are enforced',async()=>{
 const env=local(),origin='https://sona.test';
 async function call(path,{owner=false,cookie='',body,originHeader=origin}={}){
  const headers={};
  if(owner)Object.assign(headers,{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.invalid'});
  if(cookie)headers.cookie=cookie;
  if(body)Object.assign(headers,{'origin':originHeader,'x-sona-edit':'1','content-type':'application/json'});
  return app.fetch(new Request(origin+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined}),env)
 }
 const credentials={username:'musicadmin',password:'a long private password',role:'admin'};
 assert.equal((await call('/api/admin/accounts',{body:credentials})).status,403);
 assert.equal((await call('/api/admin/accounts',{owner:true,body:credentials,originHeader:'https://evil.test'})).status,403);
 assert.equal((await call('/api/admin/accounts',{owner:true,body:credentials})).status,200);
 assert.equal((await call('/api/admin/login',{body:{...credentials,password:'wrong'}})).status,401);
 const login=await call('/api/admin/login',{body:credentials});
 assert.equal(login.status,200);
 const header=login.headers.get('set-cookie');
 assert.match(header,/HttpOnly; SameSite=Strict/);assert.match(header,/Secure/);
 const cookie=header.split(';')[0];
 assert.equal((await call('/admin',{cookie})).status,200);
 assert.equal((await call('/api/music/manage',{cookie})).status,200);
 assert.equal((await call('/admin/access',{cookie})).status,403);
 assert.equal((await call('/api/admin/accounts',{cookie,body:credentials})).status,403);
 assert.equal((await call('/api/admin/accounts/delete',{owner:true,body:{username:credentials.username}})).status,200);
 assert.equal((await call('/api/music/manage',{cookie})).status,401);
});
