(()=>{
 const admin=!!document.querySelector('#pages'),d=document.createElement('dialog'),el=s=>d.querySelector(s),safe=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 document.body.append(d);d.id='requests';
 document.head.insertAdjacentHTML('beforeend','<style>#requests{margin:auto;width:min(720px,94vw);max-height:85dvh;padding:22px;background:#18171f;color:white;border:1px solid #474355;border-radius:22px;overflow:auto;overflow-wrap:anywhere}#requests::backdrop{background:#000a}#requests :is(input,select,button,a){font:inherit;background:#302e3b;color:white;padding:11px;border:1px solid #555061;border-radius:12px;margin:5px 3px;max-width:100%}#requests input{width:96%}#requests button:first-of-type,#requests button.primary{background:#baa6ff;color:#151221}#requests article{border-top:1px solid #464353;padding:16px 0}#requests p{color:#ccc9db}#requests form{display:block}#requests small{display:block;color:#afa5e6;font-size:14px}</style>');
 const statuses=['Pending','In Progress','Added','Unavailable','Rejected'];
 let data={items:[],lists:[]},badge;
 async function api(body){
  const r=await fetch('/api/requests'+(admin?'?admin=1':''),body?{method:'POST',headers:{'Content-Type':'application/json','x-sona-edit':'1'},body:JSON.stringify(body)}:{cache:'no-store'});
  const v=await r.json();if(!r.ok)throw Error(v.error);return v
 }
 function show(html){
  d.innerHTML='<button style="float:right" id="dismiss">Close</button>'+html+'<p role="alert"></p>';el('#dismiss').onclick=()=>d.close();if(!d.open)d.showModal();d.scrollTop=0
 }
 function error(e){
  if(!d.open)show('<h2>Requests</h2>');
  if(el('h2')?.textContent==='Loading requests…')el('h2').textContent='Requests';el('[role=alert]').textContent=e.message;
  if(e.message.includes('Sign in'))el('[role=alert]').insertAdjacentHTML('beforeend','<br><br><a href="/signin-with-chatgpt?return_to=%2F">Sign in with ChatGPT</a>')
 }
 async function refresh(){
  const next=await api();
  if(admin)badge.textContent='Requested Songs · '+next.items.filter(x=>x.status==='Pending').length;
  else{
   const changed=JSON.stringify(data.lists)!==JSON.stringify(next.lists);
   window.sonaImports=next.lists;
   if(changed)render();
   try{
    const notices=next.items.filter(x=>localStorage.getItem('request:'+x.k)!==x.status);
    if(notices.length&&localStorage.getItem('requestMuted')!=='yes')toast(notices.length===1?notices[0].title+' · '+notices[0].status+(notices[0].song?' · Ready to play':''):notices.length+' updates in My Requests');
    notices.forEach(x=>localStorage.setItem('request:'+x.k,x.status))
   }catch{}
  }
  data=next
 }
 const field=(n,label,v='',required=false)=>'<label>'+label+'<input maxlength="'+(n==='note'?500:200)+'" name="'+n+'" value="'+safe(v)+'" '+(required?'required':'')+'></label>';
 function form(title=''){
  show('<h2>Request a Song</h2><form>'+field('title','Song name',title,true)+field('artist','Artist','',true)+field('album','Album (optional)')+field('url','Spotify, YouTube or Apple Music URL')+field('note','Notes')+'<button>Submit Request</button></form>');
  el('form').onsubmit=async e=>{e.preventDefault();try{
   const v=await api({items:[Object.fromEntries(new FormData(e.target))]});
   if(v.song){show('<h2>Already on Sona</h2><button id="playReq">Play song</button>');el('#playReq').onclick=()=>{d.close();player.start([v.song])};return}
   await openDesk();el('[role=alert]').textContent='Request saved. Check My Requests for updates.'
  }catch(e){error(e)}}
 }
 const options=a=>a.map(x=>'<option>'+safe(x)+'</option>').join('');
 async function openDesk(){
  show('<h2>Loading requests…</h2>');
  try{await refresh()}catch(e){return error(e)}
  if(!d.open)return;
  const a=data.items;
  show('<h2>'+(admin?'Requested Songs':'My Requests')+'</h2>'+(admin?'<p>'+a.length+' songs · '+a.reduce((n,x)=>n+x.users,0)+' requests</p><p>'+[...statuses,'Manual','Spotify'].map(s=>s+' '+a.filter(x=>x.status===s||x.sources.includes(s)).length).join(' · ')+'</p>':'<button id="newReq">Request a Song</button><button id="muteReq"></button>')+'<input id="rq" placeholder="Search songs, artists or albums" aria-label="Search requests"><select aria-label="Filter">'+options(['All',...statuses,'Manual','Spotify'])+'</select><select id="order" aria-label="Sort">'+options(['Newest','Oldest','Most requested'])+'</select><div id="results"></div>');
  if(!admin){
   el('#newReq').onclick=()=>form();
   const mute=el('#muteReq'),paint=()=>mute.textContent='Alerts · '+(localStorage.getItem('requestMuted')==='yes'?'Off':'On');
   mute.onclick=()=>{localStorage.setItem('requestMuted',localStorage.getItem('requestMuted')==='yes'?'no':'yes');paint()};paint()
  }
  function draw(){
   const f=el('select').value,o=el('#order').value;
   el('#results').innerHTML=a.filter(x=>(f==='All'||x.status===f||x.sources.includes(f))&&[x.title,x.artist,x.album].join(' ').toLowerCase().includes(el('#rq').value.toLowerCase())).sort((x,y)=>o==='Oldest'?x.first-y.first:o==='Newest'?y.last-x.last:y.users-x.users).map(x=>'<article><b>'+safe(x.title)+'</b> · '+safe(x.artist)+'<p>'+safe(x.album)+' · '+x.sources.join(' + ')+' · '+new Date(x.first*1000).toLocaleDateString()+'</p><small>'+x.status+' '+safe(x.reason)+'</small>'+(admin?x.users+' listeners · latest '+new Date(x.last*1000).toLocaleDateString():'')+'<button data-index="'+a.indexOf(x)+'">'+(admin?'Manage':x.song?'Play':x.status==='Pending'?'Cancel request':'Details')+'</button></article>').join('')||'<p>No requests here yet.</p>'
  }
  d.querySelectorAll('select,input').forEach(n=>n.oninput=draw);draw();
  el('#results').onclick=async e=>{
   const x=a[e.target.dataset.index];if(!x)return;
   if(!admin){
    if(x.song){d.close();player.start([x.song])}
    else if(x.status==='Pending'&&confirm('Cancel your request and remove its pending playlist entries?'))api({cancel:true,k:x.k}).then(openDesk).catch(error);
    else el('[role=alert]').textContent=x.title+' · '+x.status+' '+x.reason;
    return
   }
   const choices=(items,key)=>items.map(t=>'<option value="'+safe(t[key])+'">'+safe(t.name||t.title)+' · '+safe(t.artist)+' · '+safe(t.album)+'</option>').join('');
   show('<h2>'+safe(x.title)+' · '+safe(x.artist)+'</h2><p>'+safe(x.notes.join(' / '))+'</p>'+x.links.map(url=>'<a target="_blank" rel="noopener noreferrer" href="'+safe(url)+'">Source</a>').join('')+'<button id="uploadReq">Add song</button><form><label>Status <select name="status">'+options(statuses)+'</select></label><br><label>Link published song <select name="song"><option value="">Choose for Added</option>'+choices(data.tracks.sort((a,b)=>Number(b.name===x.title)-Number(a.name===x.title)),'id')+'</select></label>'+field('reason','Visible reason',x.reason)+field('memo','Private admin notes',x.memo)+'<label>Merge into <select name="merge"><option value="">No merge</option>'+choices(a.filter(t=>t!==x),'k')+'</select></label><br><button>Save changes</button></form>');
   el('select').value=x.status;el('[name=song]').value=x.song;
   el('#uploadReq').onclick=()=>{d.close();window.requestUpload=x;document.querySelector('[data-view=guide]').click()};
   el('form').onsubmit=e=>{e.preventDefault();const fields=Object.fromEntries(new FormData(e.target));if(!fields.merge||confirm('Merge all listeners and playlist references?'))api({...fields,k:x.k}).then(openDesk).catch(error)}
  }
 }
 if(admin){
  badge=document.createElement('button');badge.textContent='Requested Songs';badge.onclick=()=>openDesk();document.querySelector('#pages').prepend(badge);
  const copy=badge.cloneNode(true);copy.onclick=badge.onclick;document.querySelector('#tools').prepend(copy)
 }
 window.songDesk={form,openDesk,api,refresh,remove:async(src,pos)=>{try{await api({remove:src,pos});await refresh();if(pos==null)go('playlists')}catch(e){error(e)}}};
 refresh().catch(()=>{});setInterval(()=>{if(!document.hidden&&!d.open)refresh().catch(()=>{})},60000)
})();
