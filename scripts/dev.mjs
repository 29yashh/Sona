// Used only by managed local preview. This module is never packaged for hosting.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {local} from './local.mjs';
import app from '../worker/index.js';
const enc={'.html':'text/html; charset=utf-8','.woff':'font/woff','.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.webmanifest':'application/manifest+json'};
const root=resolve('client'),arg=name=>process.argv.includes(name)?process.argv[process.argv.indexOf(name)+1]:null;
const env=local();
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://'+req.headers.host),path=url.pathname;
  if(path.startsWith('/api/')||path==='/link-app'){
   const parts=[];for await (const chunk of req)parts.push(chunk);
   const headers=new Headers(req.headers);
   headers.set('oai-authenticated-user-id','preview-account');
   headers.set('oai-authenticated-user-email',env.SONA_ADMIN_EMAIL);
   const response=await app.fetch(new Request(url,{headers,method:req.method,body:parts.length?Buffer.concat(parts):undefined}),env);
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return
  }
  const file=resolve(root,'.'+(path==='/'?'/index.html':path==='/admin'?'/manage.html':decodeURIComponent(path)));
  if(!file.startsWith(root+'/'))throw Error();
  const bytes=await readFile(file),type=enc[extname(file)]||'application/octet-stream';
  let h={'content-type':type,'cache-control':'no-cache','accept-ranges':'bytes'};
  const range=/bytes=(\d+)-(\d*)/.exec(req.headers.range||'');
  if(range){
   const start=+range[1],end=range[2]?+range[2]:bytes.length-1;
   res.writeHead(206,{...h,'content-range':'bytes '+start+'-'+end+'/'+bytes.length,'content-length':end-start+1});res.end(bytes.subarray(start,end+1))
  }else{res.writeHead(200,{...h,'content-length':bytes.length});res.end(bytes)}
 }catch{res.writeHead(404);res.end('Not found')}
});
server.listen(Number(arg('--port')||4173),arg('--host')||'127.0.0.1');

