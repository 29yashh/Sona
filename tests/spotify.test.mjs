import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import app from '../worker/index.js';
const source=readFileSync('client/spotify.js','utf8');
const origin='https://sona-room-lllqjjx.violetcoil129.chatgpt.site';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('callback keeps only OAuth fields and returns to the same origin',async()=>{
 const r=await app.fetch(new Request(origin+'/api/spotify/callback?code=a%2Bb&state=xyz&redirect=https://example.com'),{});
 assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/#spotify?state=xyz&code=a%2Bb');
 assert.match(r.headers.get('cache-control'),/no-store/);
});
function setup(){
 const nodes={},store=new Map(),requests=[];
 const node=s=>nodes[s]??={replaceChildren(){},value:''};
 const dialog={children:[],showModal(){this.open=true},querySelector:node};
 const loc={hash:'',origin,assign(url){this.url=new URL(url)}};
 const env={addEventListener(){},location:loc,history:{replaceState(){loc.hash=''}},sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},window:{},$:()=>dialog,icon:()=>'',esc:String,crypto,URL,URLSearchParams,btoa,TextEncoder,setInterval(){},clearInterval(){},setTimeout(){},player:{pause(){}},fetch:async(url,opts)=>{
  const u=new URL(url);requests.push([u,opts]);
  if(u.hostname==='accounts.spotify.com')return Response.json({access_token:'sample',refresh_token:'test',expires_in:3600});
  assert.equal(opts.headers.Authorization,'Bearer sample');
  if(u.pathname==='/v1/me/playlists')return Response.json({items:[{type:'playlist',name:u.searchParams.has('offset')?'Second':'First',id:'abc'}],next:u.searchParams.has('offset')?null:'https://api.spotify.com/v1/me/playlists?offset=1'});
  const song={type:'track',id:'abcd',name:'Example song'};
  if(u.pathname.endsWith('/items'))return Response.json({items:[{item:song},{track:null}]});
  if(u.pathname.endsWith('/search'))return Response.json({tracks:{items:[song]},artists:{items:[{type:'artist',name:'Example artist',id:'b'}]}});
  return new Response(null,{status:204});
 }};
 const run=()=>vm.runInNewContext(source,env);
 const click=async(sp,i=0)=>{dialog.onclick({target:{closest:()=>({dataset:{sp,i}})}});await flush()};
 run();env.window.sonaSpotify.open();
 return {node,store,requests,loc,run,click,env};
}
test('mismatched sign-in is rejected before token exchange',async()=>{
 const t=setup();t.loc.hash='#spotify?code=a&state=fake';t.run();await flush();
 assert.equal(t.requests.length,0);assert.match(t.node('[role=status]').textContent,/expired/);
});
test('PKCE login, paging, tracks, device playback, queue, catalog and disconnect',async()=>{
 const t=setup();await t.click('login');
 for(let i=0;i<200&&!t.loc.url;i++)await new Promise(r=>setTimeout(r,1));
 const q=t.loc.url.searchParams;
 assert.equal(q.get('code_challenge_method'),'S256');
 assert.equal(q.get('redirect_uri'),origin+'/api/spotify/callback');
 t.loc.hash='#spotify?code=test&state='+q.get('state');t.run();await flush();
 const body=t.requests[0][1].body;
 assert.equal(body.has('client_secret'),false);
 assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body.get('code_verifier')))).toString('base64url'),q.get('code_challenge'));
 const results=await t.env.window.sonaSpotify.libraryPlaylists();
 assert.equal(results.length,1);assert.equal(results[0].name,'Second');assert.equal(results[0].count,null);
 const list=t.node('.spList');
 assert.match(list.innerHTML,/First.*Second/);
 await t.click('pick');assert.match(list.innerHTML,/Example song/);
 const sel=t.node('select');sel.selectedIndex=1;sel.onchange();await t.click('pick');
 assert.equal(t.requests.at(-1)[0].pathname,'/v1/me/player/play');
 assert.deepEqual(JSON.parse(t.requests.at(-1)[1].body),{uris:['spotify:track:abcd']});
 await t.click('add');assert.equal(t.requests.at(-1)[0].searchParams.get('uri'),'spotify:track:abcd');
 t.node('input').value='Example';await t.click('search');assert.match(list.innerHTML,/Example artist/);
 await t.click('disconnect');assert.equal(t.store.size,0);
});
