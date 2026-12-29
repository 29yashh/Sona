import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../worker/index.js';
import {local} from '../scripts/local.mjs';
test('cache survives repeat requests and limits distinct searches across clients',async t=>{
 const env=local();
 const call=title=>app.fetch(new Request('https://sona.test/api/genre',{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1'},body:JSON.stringify({kind:'search',title,artist:'Artist'})}),env);
 const stub=t.mock.method(globalThis,'fetch',async()=>Response.json({count:0,recordings:[]}));
 assert.equal((await call('One')).status,200);assert.equal((await call('One')).status,200);
 assert.equal((await call('Two')).status,429);assert.equal(stub.mock.callCount(),1)
});
test('provider outage honors retry after',async t=>{
 const env=local();
 t.mock.method(globalThis,'fetch',async()=>new Response('',{status:503,headers:{'retry-after':'180'}}));
 const res=await app.fetch(new Request('https://sona.test/api/genre',{method:'POST',headers:{origin:'https://sona.test','x-sona-edit':'1'},body:JSON.stringify({kind:'search',title:'One',artist:'Artist'})}),env);
 assert.equal(res.status,503);assert.equal((await res.json()).wait,180000)
})
