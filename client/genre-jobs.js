globalThis.genreJobs=(()=>{
 let tracks=()=>[],update=()=>{},timer,running=false;
 function schedule(ms){clearTimeout(timer);timer=setTimeout(tick,ms)}
 const fingerprint=t=>JSON.stringify([t.name,t.artist,t.primaryArtist,t.album,t.duration,t.genre,t.released||'']);
 async function tick(){
  if(running)return;
  if(document.hidden||!navigator.onLine||!tracks().length)return schedule(5000);
  running=true;let wait=10000;
  try{
   const res=await fetch('/api/genre/job',{method:'POST',headers:{'Content-Type':'application/json','x-sona-edit':'1'},body:JSON.stringify({action:'step'}),signal:AbortSignal.timeout(65000)});
   const data=await res.json();wait=Math.max(3500,data.wait||60000);
   const t=tracks().find(t=>t.id===data.song);
   if(res.ok&&t&&fingerprint(t)===data.fingerprint){t.genreResult=data.result;update()}
  }catch{wait=60000}finally{running=false;schedule(wait)}
 }
 function start(get,changed){tracks=get;update=changed;schedule(1200);window.addEventListener('online',()=>schedule(1000));document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(1000)})}
 function notice(songs){
  const a=songs.filter(t=>t.shared),classified=a.filter(t=>sonaGenres.classify(t.genre).length||t.genreResult?.labels?.length).length;
  const pending=a.filter(t=>!sonaGenres.classify(t.genre).length&&!t.genreResult).length;
  const retry=a.filter(t=>t.genreResult?.status==='retry').length;
  return '<p class="genreProgress" role="status">'+classified+' of '+a.length+' catalogue songs classified · '+pending+' awaiting lookup'+(retry?' · '+retry+' retry scheduled':'')+'</p>'
 }
 return {start,notice}
})();
