const enc=new TextEncoder(), decode=new TextDecoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async x=>hex(await crypto.subtle.digest('SHA-256',enc.encode(x)));
const now=()=>Math.floor(Date.now()/1000);
const query=(env,sql,...args)=>env.DB.prepare(sql).bind(...args);
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const cookie=(name,value,age,site='Lax')=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite='+site+'; Max-Age='+age;
const attemptCookie='__Host-sona_google_attempt';
const cookieRead=(req,name)=>req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';
export const configured=env=>!!(env.SONA_GOOGLE_CLIENT_ID&&env.SONA_GOOGLE_CLIENT_SECRET&&env.SONA_GOOGLE_REDIRECT_URI);
const embedded=req=>/; wv\)|\bWebView\b/i.test(req.headers.get('user-agent')||'');
function html(message,button=false,status=200){
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sona · Google sign-in</title><style>body{background:#151417;color:#f4effa;font:17px/1.5 system-ui;min-height:85vh;display:grid;place-items:center;margin:0}main{width:min(85vw,400px);padding:24px;background:#242129;border-radius:22px}a{color:#c5b2ff}p{overflow-wrap:anywhere}</style><main><h1>Sona Music</h1><p>'+message+'</p>'+(button?'<p><a href="/auth/google/start">Continue with Google</a></p>':'')+'<p><a href="/">Back to Sona</a></p></main></html>',{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
}
function redirect(location,cookies=[]){const h=new Headers({...headers,Location:location});for(const c of cookies)h.append('Set-Cookie',c);return new Response(null,{status:303,headers:h})}
function config(req,env){try{const u=new URL(env.SONA_GOOGLE_REDIRECT_URI);return configured(env)&&u.protocol==='https:'&&u.pathname==='/auth/google/callback'&&!u.search&&!u.hash&&!u.username&&!u.password&&u.origin===new URL(req.url).origin}catch{return false}}
const fetchJson=async(url,options,fetcher)=>{const r=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Google service unavailable');return r.json()};
export async function verifyGoogleToken(token,clientId,nonce,fetcher=fetch,time=now()){
 if(typeof token!=='string'||token.length>16000)throw Error('Invalid ID token');
 const parts=token.split('.');if(parts.length!==3)throw Error('Invalid ID token');
 const [head,payload,sig]=parts,meta=JSON.parse(decode.decode(unb64(head))),claims=JSON.parse(decode.decode(unb64(payload)));
 if(meta.alg!=='RS256'||typeof meta.kid!=='string'||!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==clientId||
  claims.azp&&claims.azp!==clientId||claims.nonce!==nonce||!Number.isFinite(claims.exp)||claims.exp<=time||!Number.isFinite(claims.iat)||claims.iat>time+60||
  typeof claims.sub!=='string'||!/^[A-Za-z0-9_-]{1,255}$/.test(claims.sub))throw Error('Invalid Google claims');
 const keys=await fetchJson('https://www.googleapis.com/oauth2/v3/certs',{},fetcher),jwk=keys.keys?.find(k=>k.kid===meta.kid&&k.kty==='RSA'&&k.alg==='RS256');
 if(!jwk)throw Error('Unknown Google key');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,unb64(sig),enc.encode(head+'.'+payload)))throw Error('Invalid Google signature');
 return claims.sub
}
export async function googleAuth(req,env,path,visitor,fetcher=fetch){
 if(req.method!=='GET')return html('Invalid request.',false,405);
 if(!config(req,env))return html('Google sign-in is not configured yet. You can still use your existing Sona login.',false,503);
 if(embedded(req))return html('Open Sona in your phone’s system browser (Chrome or another browser), sign in there, then choose Link Android app in Settings. Google sign-in is not available inside this WebView.',false,400);
 if(path==='/auth/google'||path==='/auth/google/start'){
  if(visitor.mine)return html('You are already signed in to Sona. Sign out of your current account first if you want to use a different account.');
  if(path==='/auth/google')return html('Sign in to Sona with your Google account. Sona uses your Google account identifier to keep your cloud library connected. Google passwords and tokens are not stored.',true);
  const bucket=await digest('google-start:'+(req.headers.get('cf-connecting-ip')||'unknown'));
  const stamp=now(),limit=await query(env,'INSERT INTO admin_attempts(bucket,count,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING count',bucket,stamp+300,stamp,stamp).first();
  if(limit.count>15)return html('Too many sign-in attempts. Try again in five minutes.',false,429);
  const state=random(),browser=random(),nonce=random(),verifier=random(),challenge=b64(await crypto.subtle.digest('SHA-256',enc.encode(verifier)));
  await query(env,'DELETE FROM sona_google_attempts WHERE expires<=?',now()).run();
  // Limit outstanding attempts for this browser; do not retain previous state.
  const prior=cookieRead(req,attemptCookie);
  if(prior)await query(env,'DELETE FROM sona_google_attempts WHERE browser_hash=?',await digest(prior)).run();
  await query(env,'INSERT INTO sona_google_attempts VALUES(?,?,?,?,?)',await digest(state),await digest(browser),nonce,verifier,now()+600).run();
  const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search=new URLSearchParams({client_id:env.SONA_GOOGLE_CLIENT_ID,redirect_uri:env.SONA_GOOGLE_REDIRECT_URI,response_type:'code',scope:'openid',state,nonce,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'}).toString();
  return redirect(url.href,[cookie(attemptCookie,browser,600)])
 }
 if(path!=='/auth/google/callback')return html('Not found.',false,404);
 const url=new URL(req.url),state=url.searchParams.get('state'),browser=cookieRead(req,attemptCookie);
 const clear=cookie(attemptCookie,'',0);
 if(!state||!browser||!/^[-_A-Za-z0-9]{43}$/.test(state)||!/^[-_A-Za-z0-9]{43}$/.test(browser))return redirect('/?google=expired',[clear]);
 const attempt=await query(env,'DELETE FROM sona_google_attempts WHERE state_hash=? AND browser_hash=? AND expires>? RETURNING nonce,verifier',await digest(state),await digest(browser),now()).first();
 if(!attempt||visitor.mine)return redirect('/?google=expired',[clear]);
 if(url.searchParams.has('error'))return redirect('/?google=cancelled',[clear]);
 const code=url.searchParams.get('code');
 if(!code||code.length>4096)return redirect('/?google=error',[clear]);
 try{
  const data=await fetchJson('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:env.SONA_GOOGLE_CLIENT_ID,client_secret:env.SONA_GOOGLE_CLIENT_SECRET,redirect_uri:env.SONA_GOOGLE_REDIRECT_URI,grant_type:'authorization_code',code_verifier:attempt.verifier})},fetcher);
  const sub=await verifyGoogleToken(data.id_token,env.SONA_GOOGLE_CLIENT_ID,attempt.nonce,fetcher);
  const token=hex(crypto.getRandomValues(new Uint8Array(32))),ttl=604800;
  await query(env,'DELETE FROM sona_devices WHERE expires<=unixepoch()').run();
  await query(env,"INSERT INTO sona_devices(digest,uid,owner,pending,expires,kind) VALUES(?,?,0,0,?,'google')",await digest(token),'google:'+sub,now()+ttl).run();
  return redirect('/?google=success',[clear,cookie('__Host-sona_device',token,ttl,'Lax')])
 }catch{return redirect('/?google=error',[clear])}
}
