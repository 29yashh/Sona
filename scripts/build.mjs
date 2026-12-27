import {cp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
const worker=await readFile('worker/index.js','utf8'),html=await readFile('client/index.html','utf8');
await rm('dist',{recursive:true,force:true});
await mkdir('dist/server',{recursive:true});
await cp('client','dist/client',{recursive:true});
await cp('.openai','dist/.openai',{recursive:true});
await cp('drizzle','dist/.openai/drizzle',{recursive:true});
const admin=await readFile('client/manage.html','utf8');
const login=await readFile('client/login.html','utf8'),access=await readFile('client/access.html','utf8');
await cp('worker/admin-auth.js','dist/server/admin-auth.js');
for(const f of ['manage','login','access'])await rm('dist/client/'+f+'.html');
await writeFile('dist/server/index.js',worker.replace("/* MANAGE */''",()=>JSON.stringify(admin)).replace("/* HTML */''",()=>JSON.stringify(html)).replace("/* LOGIN */''",()=>JSON.stringify(login)).replace("/* ACCESS */''",()=>JSON.stringify(access)));

