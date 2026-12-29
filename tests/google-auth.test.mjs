import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../worker/index.js';
import {googleAuth,verifyGoogleToken} from '../worker/google-auth.js';
import {local} from '../scripts/local.mjs';
const origin='https://sona.test',client='test.apps.googleusercontent.com';
const env=()=>({...local(),SONA_GOOGLE_CLIENT_ID:client,SONA_GOOGLE_CLIENT_SECRET:'test-only',SONA_GOOGLE_REDIRECT_URI:origin+'/auth/google/callback'});
const req=(p,h={},body)=>new Request(origin+p,{headers:h,...(body?{method:'POST',body:JSON.stringify(body)}:{})});
const call=(e,p,h={},body)=>app.fetch(req(p,h,body),e);
const post=(e,p,body,cookie='')=>call(e,p,{origin,'x-sona-edit':'1',cookie,'Content-Type':'application/json'},body);
const readCookie=(r,name)=>r.headers.getSetCookie().find(x=>x.startsWith(name+'='))?.split(';')[0];
const anonymous={mine:null};
const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',keys.publicKey),kid:'test-key',alg:'RS256'};
const b64=x=>Buffer.from(x).toString('base64url');
async function signed(nonce,extra={}){
 const now=Math.floor(Date.now()/1000);
 const body=b64(JSON.stringify({alg:'RS256',kid:jwk.kid}))+'.'+b64(JSON.stringify({iss:'https://accounts.google.com',sub:'12345',aud:client,nonce,iat:now,exp:now+3600,...extra}));
 return body+'.'+b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(body)))
}
const json=x=>Response.json(x);
const fakeKeys=async()=>json({keys:[jwk]});
async function start(e){
 const r=await call(e,'/auth/google/start'),u=new URL(r.headers.get('location'));assert.equal(r.status,303);
 assert.equal(u.origin,'https://accounts.google.com');assert.equal(u.searchParams.get('scope'),'openid');
 assert.equal(u.searchParams.get('code_challenge_method'),'S256');
 assert.ok(!u.searchParams.has('client_secret'));
 return {state:u.searchParams.get('state'),nonce:u.searchParams.get('nonce'),cookie:readCookie(r,'__Host-sona_google_attempt'),challenge:u.searchParams.get('code_challenge')}
}
async function finish(e,a,sub='12345',cookie=a.cookie){
 const fetcher=async(url,opt)=>{
  if(url.includes('/token')){assert.equal(opt.body.get('client_secret'),'test-only');assert.equal(opt.body.get('redirect_uri'),e.SONA_GOOGLE_REDIRECT_URI);assert.equal(b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(opt.body.get('code_verifier')))),a.challenge);return json({id_token:await signed(a.nonce,{sub}),access_token:'not persisted'})}
  return fakeKeys()
 };
 return googleAuth(req('/auth/google/callback?code=example&state='+a.state,{cookie}),e,'/auth/google/callback',anonymous,fetcher)
}
test('Google is disabled until credentials, and WebViews never start OAuth',async()=>{
 const e=local();assert.equal((await call(e,'/auth/google/start')).status,503);
 assert.equal((await (await call(e,'/api/appearance')).json()).googleAvailable,false);
 const r=await call(env(),'/auth/google/start',{'user-agent':'Mozilla/5.0 (Linux; Android 14; wv)'});assert.equal(r.status,400);
 assert.equal((await call(env(),'/auth/google/start',{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.invalid'})).status,200)
});
test('signed ID token verifies signature, issuer, audience, nonce and expiry',async()=>{
 assert.equal(await verifyGoogleToken(await signed('nonce'),client,'nonce',fakeKeys),'12345');
 for(const extras of [{iss:'https://evil.test'},{aud:'other'},{nonce:'wrong'},{exp:0},{azp:'other'}])await assert.rejects(verifyGoogleToken(await signed('nonce',extras),client,'nonce',fakeKeys));
 const t=await signed('nonce');await assert.rejects(verifyGoogleToken(t.slice(0,t.lastIndexOf('.')+1)+'AAAA',client,'nonce',fakeKeys))
});
test('state is browser-bound and single-use; Google sessions are standard user sessions, synced across Android and browser',async()=>{
 const e=env(),a=await start(e);
 const wrong=await finish(e,a,'12345','__Host-sona_google_attempt='+('A'.repeat(43)));
 assert.equal(wrong.headers.get('location'),'/?google=expired');
 const r=await finish(e,a);assert.equal(r.headers.get('location'),'/?google=success');
 const cookie=readCookie(r,'__Host-sona_device');assert.ok(cookie);
 assert.equal((await finish(e,a)).headers.get('location'),'/?google=expired');
 const web=await (await call(e,'/api/appearance',{cookie})).json();
 assert.equal(web.signedIn,true);assert.equal(web.google,true);assert.equal(web.admin,false);
 assert.equal((await call(e,'/admin',{cookie})).status,403);
 const cloud=await (await call(e,'/api/plus',{cookie})).json();
 assert.equal((await post(e,'/api/plus',{action:'sync',uid:cloud.uid,rev:0,data:{name:'Test',fav:[],history:[],followed:[],lists:[]}},cookie)).status,200);
 const issued=await (await post(e,'/api/device',{action:'issue'},cookie)).json();
 const linked=await post(e,'/api/device',{action:'redeem',code:issued.code});
 assert.equal(linked.status,200);
 const mobileCookie=readCookie(linked,'__Host-sona_device');
 const mobile=await (await call(e,'/api/plus',{cookie:mobileCookie})).json();
 assert.equal(mobile.uid,cloud.uid);assert.equal(mobile.data.name,'Test');
 assert.equal((await post(e,'/api/device',{action:'redeem',code:issued.code})).status,403);
 const other=await start(e),returning=readCookie(await finish(e,other),'__Host-sona_device');
 assert.equal((await (await call(e,'/api/plus',{cookie:returning})).json()).uid,cloud.uid);
 const different=readCookie(await finish(e,await start(e),'98765'),'__Host-sona_device');
 assert.notEqual((await (await call(e,'/api/plus',{cookie:different})).json()).uid,cloud.uid);
 assert.equal((await (await call(e,'/api/plus',{cookie:different})).json()).data,null);
 await post(e,'/api/device',{action:'revoke'},cookie);
 assert.equal((await call(e,'/api/plus',{cookie:mobileCookie})).status,401);
 assert.equal((await call(e,'/api/plus',{cookie})).status,200);
 await post(e,'/api/device',{action:'logout'},cookie);
 assert.equal((await call(e,'/api/plus',{cookie})).status,401);
 assert.equal((await call(e,'/api/plus',{cookie:returning})).status,200)
});
test('cancelled or expired attempts and provider errors cannot create a session',async()=>{
 const e=env(),a=await start(e);
 const r=await googleAuth(req('/auth/google/callback?error=access_denied&state='+a.state,{cookie:a.cookie}),e,'/auth/google/callback',anonymous);
 assert.equal(r.headers.get('location'),'/?google=cancelled');
 assert.equal((await finish(e,a)).headers.get('location'),'/?google=expired');
 const b=await start(e);
 const error=await googleAuth(req('/auth/google/callback?code=example&state='+b.state,{cookie:b.cookie}),e,'/auth/google/callback',anonymous,async()=>{throw Error('network')});
 assert.equal(error.headers.get('location'),'/?google=error');
 const c=await start(e);await e.DB.prepare('UPDATE sona_google_attempts SET expires=0').bind().run();
 assert.equal((await finish(e,c)).headers.get('location'),'/?google=expired');
 assert.equal((await e.DB.prepare("SELECT count(*) n FROM sona_devices WHERE kind='google'").bind().first()).n,0)
});
