(()=>{
 const $=s=>document.querySelector(s);
 let running=false,active=false,timer;
 async function call(action){
  const res=await fetch('/api/genre/job',action?{method:'POST',headers:{'Content-Type':'application/json','x-sona-edit':'1'},body:JSON.stringify({action}),signal:AbortSignal.timeout(65000)}:{cache:'no-store'});
  if(!res.ok)throw Error(res.status===403?'Admin permission required.':'Unable to reach classification service.');
  return res.json()
 }
 async function refresh(){
  const p=await call(),done=p.tagged+p.matched;
  $('#genreSummary').textContent=done+' / '+p.total+' classified · '+p.pending+' pending · '+p.retry+' retry · '+p.unresolved+' unresolved'+(p.paused?' · Paused':'');
  $('#genreBar').max=Math.max(1,p.total);$('#genreBar').value=done;
  $('#genreCounts').textContent=Object.entries(p.genres).map(([k,v])=>k+' '+v).join(' · ')||'No genres yet';
  $('#genreAttempts').replaceChildren(...p.recent.map(t=>{
   const el=document.createElement('p');el.textContent=[t.name+' — '+t.artist,t.status,t.source,t.labels?.join(', '),Object.entries(t.providers||{}).map(([k,v])=>k+': '+v.status+(v.http?' ('+v.http+')':'')).join(', '),new Date(t.attempted).toLocaleString()].filter(Boolean).join(' · ');return el
  }));
  if(p.paused)active=false;
  $('#genreRun').textContent=active?'Backfill running…':'Run backfill';
  return p
 }
 async function run(){
  if(!active||running||document.hidden)return;
  running=true;let wait=5000;
  try{const step=await call('step');wait=Math.max(3500,step.wait||5000);const p=await refresh();if(step.status==='idle'||p.paused)active=false}catch(e){$('#genreSummary').textContent=e.message;wait=60000}finally{running=false;if(active)timer=setTimeout(run,wait)}
 }
 function action(fn){return async()=>{try{await fn()}catch(e){$('#genreSummary').textContent=e.message}}}
 document.addEventListener('DOMContentLoaded',()=>{
  $('#genreRefresh').onclick=action(refresh);
  $('#genreRun').onclick=action(async()=>{await call('resume');active=true;await run()});
  $('#genrePause').onclick=action(async()=>{active=false;clearTimeout(timer);await call('pause');await refresh()});
  $('#genreRetry').onclick=action(async()=>{await call('retry');await call('resume');active=true;await run()});
  refresh().catch(e=>$('#genreSummary').textContent=e.message);
  document.addEventListener('visibilitychange',()=>{if(active&&!document.hidden){clearTimeout(timer);run()}});
  setInterval(()=>{if(!document.hidden&&!running)refresh().catch(()=>{})},20000)
 })
})();
