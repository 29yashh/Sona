const enc=new TextEncoder(), hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const bytes=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const now=()=>Math.floor(Date.now()/1000);
const cookie='__Host-sona_admin';
const cookieValue=(value,age)=>cookie+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
const token=req=>(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)||'';
const query=(env,sql,...args)=>env.DB.prepare(sql).bind(...args);
const username=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9._-]{2,31}$/.test(v.toLowerCase())?v.toLowerCase():null;
const password=v=>typeof v==='string'&&v.length>=12&&v.length<=128;
async function derive(pass,salt){
 const key=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},key,256))
}
function equal(a,b){let d=a.length^b.length;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^(b.charCodeAt(i)||0);return d===0}
export async function session(req,env){
 const t=token(req);if(!/^[0-9a-f]{64}$/.test(t))return null;
 return await query(env,'SELECT a.username,a.role FROM admin_sessions s JOIN admin_accounts a ON a.username=s.username WHERE s.token_hash=? AND s.expires>?',await digest(t),now()).first()||null
}
export const authHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
const reply=(v,status=200,extra={})=>Response.json(v,{status,headers:{...authHeaders,...extra}});
const error=(s,status=400)=>reply({error:s},status);
export function sameOrigin(req){return req.headers.get('origin')===new URL(req.url).origin&&req.headers.get('x-sona-edit')==='1'}
export async function authApi(req,env,path,owner){
 if(req.method==='GET'&&path==='/api/admin/accounts'){
  if(!owner)return error('Owner access required.',403);
  return reply({accounts:(await query(env,'SELECT username,role,created FROM admin_accounts ORDER BY created DESC').all()).results})
 }
 if(req.method!=='POST'||!sameOrigin(req))return error('Invalid request.',403);
 if(Number(req.headers.get('content-length'))>4096)return error('Request too large.',413);
 let body;try{const raw=await req.text();if(raw.length>4096)return error('Request too large.',413);body=JSON.parse(raw)}catch{return error('Invalid request.')}
 if(path==='/api/admin/login'){
  const name=username(body.username),pass=body.password;
  if(!name||typeof pass!=='string'||pass.length>128)return error('Invalid username or password.',401);
  const ip=req.headers.get('cf-connecting-ip')||'local';
  const bucket=await digest('login:'+ip);
  const limit=await query(env,'INSERT INTO admin_attempts(bucket,count,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING count',bucket,now()+300,now(),now()).first();
  if(limit.count>15)return error('Too many attempts. Try again in five minutes.',429);
  const row=await query(env,'SELECT * FROM admin_accounts WHERE username=?',name).first();
  const value=await derive(pass,row?.salt||'00000000000000000000000000000000');
  if(!row||!equal(value,row.verifier))return error('Invalid username or password.',401);
  const t=random(32),expires=now()+28800;
  await query(env,'INSERT INTO admin_sessions(token_hash,username,expires) VALUES(?,?,?)',await digest(t),name,expires).run();
  await query(env,'DELETE FROM admin_sessions WHERE expires<=?',now()).run();
  return reply({ok:true},200,{'Set-Cookie':cookieValue(t,28800)})
 }
 if(path==='/api/admin/logout'){
  const t=token(req);if(t)await query(env,'DELETE FROM admin_sessions WHERE token_hash=?',await digest(t)).run();
  return reply({ok:true},200,{'Set-Cookie':cookieValue('',0)})
 }
 if(!owner)return error('Owner access required.',403);
 const name=username(body.username);
 if(!name)return error('Use 3–32 letters, numbers, dots, underscores or hyphens.');
 if(path==='/api/admin/accounts/delete'){
  await query(env,'DELETE FROM admin_sessions WHERE username=?',name).run();
  await query(env,'DELETE FROM admin_accounts WHERE username=?',name).run();
  return reply({ok:true})
 }
 if(!['/api/admin/accounts','/api/admin/accounts/password'].includes(path))return error('Unknown action.',404);
 if(!password(body.password))return error('Use a password of 12–128 characters.');
 const role=['owner','analyst'].includes(body.role)?body.role:'admin';
 const salt=random(16),verifier=await derive(body.password,salt);
 if(path.endsWith('/password')){
  const r=await query(env,'UPDATE admin_accounts SET salt=?,verifier=? WHERE username=?',salt,verifier,name).run();
  if(!r.meta.changes)return error('Account not found.',404);
  await query(env,'DELETE FROM admin_sessions WHERE username=?',name).run()
 }else{
  const r=await query(env,'INSERT OR IGNORE INTO admin_accounts(username,salt,verifier,role,created) VALUES(?,?,?,?,?)',name,salt,verifier,role,now()).run();
  if(!r.meta.changes)return error('Username already exists.',409)
 }
 return reply({ok:true})
}
