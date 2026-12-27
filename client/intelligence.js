(()=>{
 const dialog=document.createElement('dialog');
 document.body.append(dialog);
 dialog.id='intelligence';
 document.head.insertAdjacentHTML('beforeend','<style>#intelligence{background:#17161f;color:white;border:1px solid #514965;border-radius:20px;width:min(760px,95vw);padding:22px;max-height:87dvh;overflow:auto}#intelligence::backdrop{background:#000a}#intelligence :is(select,input){width:100%;margin:8px 0;font-size:16px}#intelligence details{padding:14px 0;border-bottom:1px solid #443c55}#intelligence summary{cursor:pointer;overflow-wrap:anywhere}#intelligence small{display:block;color:#cabaff}</style>');
 const q=s=>dialog.querySelector(s);
 async function call(body){
  const r=await fetch('/api/studio/intelligence',body?{method:'POST',headers:{'x-sona-edit':'1','Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
  const data=await r.json();if(!r.ok)throw Error(data.error);return data
 }
 async function scan(){
  dialog.innerHTML='<button id="exit" style="float:right">Close</button><h2>Sona Intelligence</h2><p role="status">Scanning credits and releases…</p><div id="checks"></div>';
  if(!dialog.open)dialog.showModal();q('#exit').onclick=()=>dialog.close();
  try{
   const [{items},history]=await Promise.all([api(),call()]);
   const by=new Map(items.map(t=>[t.id,t])),albums=items.filter(t=>t.kind==='album'),norm=SonaIntelligence.norm;
   const titles=new Map();
   for(const a of albums)titles.set(norm(a.name),(titles.get(norm(a.name))||0)+1);
   const tracks=items.filter(t=>t.kind==='song').map(t=>{
    const parent=by.get(t.parent),album=parent?.kind==='album'?parent:null,artist=album?by.get(album.parent):parent;
    const prev=history.find(x=>x.song===t.id),r=JSON.parse(prev?.body||'{}'),issues=[];
    if(!artist||SonaIntelligence.suspicious(artist.name))issues.push('Check artist');
    if(credits(artist?.name||'').length>1)issues.push('Check roles');
    if(album&&titles.get(norm(album.name))>1)issues.push('Same release title');
    if(!album)issues.push('Single or missing album');
    return {t,album,artist,prev,r,issues}
   }).sort((a,b)=>b.issues.length-a.issues.length);
   q('[role=status]').textContent=tracks.length+' tracks · '+tracks.filter(x=>x.issues.length&&!x.r.artist).length+' to review · '+[...titles.values()].filter(n=>n>1).length+' repeated titles';
   q('#checks').innerHTML='<p>Dry run. Check recording artists and editions before saving. Approved credits override the original in the player. Reset restores the source.</p><input aria-label="Filter catalogue" placeholder="Search title, album or artist"><select aria-label="Review filter"><option>Needs review</option><option>Same release title</option><option>Check roles</option><option>Approved</option><option>All</option></select><div id="reviewRows"></div>';
   const audit=document.createElement('details');
   const total=key=>Math.round(items.reduce((n,x)=>n+(Number(x[key])||0),0)/1048576);
   const issues={
    'Missing audio reference':tracks.filter(x=>!x.t.audio),
    'Missing lyrics':tracks.filter(x=>!x.t.lyricVersion),
    'Missing artwork':tracks.filter(x=>!x.t.cover&&!x.album?.cover),
    'Possible duplicate':tracks.filter(x=>tracks.some(y=>x!==y&&norm(x.t.name)===norm(y.t.name)&&x.artist?.id===y.artist?.id&&Math.abs(x.t.duration-y.t.duration)<3))
   };
   audit.innerHTML='<summary>Library health & storage</summary><p>Audio '+total('bytes')+' MB · Video '+total('videoBytes')+' MB · Artwork '+total('artworkBytes')+' MB</p>'+Object.entries(issues).map(([key,xs])=>'<details><summary>'+key+' · '+xs.length+'</summary>'+xs.map(x=>'<p>'+esc(x.t.name)+' · '+esc(x.artist?.name)+'</p>').join('')+'</details>').join('');
   q('#checks').prepend(audit);
   function draw(){
    const filter=q('#checks select').value,term=norm(q('#checks input').value);
    const results=tracks.filter(x=>(filter==='All'||(filter==='Approved'?x.r.artist:filter==='Needs review'?x.issues.length&&!x.r.artist:x.issues.includes(filter)))&&norm([x.t.name,x.artist?.name,x.album?.name,x.r.artist].join(' ')).includes(term));
    const node=q('#reviewRows');node.replaceChildren();
    if(!results.length)node.textContent='No matching tracks';
    for(const x of results){
     const {t,r,album,artist,prev,issues}=x,box=document.createElement('details');
     box.innerHTML='<summary>'+esc(t.name)+' · '+esc(r.artist||artist?.name)+'<small>'+esc(album?.name||'Single')+' · '+(r.artist?'Approved':issues.join(' · '))+'</small></summary>';
     box.ontoggle=()=>{
      if(!box.open||box.children.length>1)return;
      box.insertAdjacentHTML('beforeend','<p>Original credits · '+esc(artist?.name)+'</p><label>Recording artists separated by /<input maxlength="200" value="'+esc(r.artist||artist?.name)+'"></label><label>Search aliases, comma separated<input maxlength="300" value="'+esc(r.aliases?.join(', '))+'"></label><label>Group under release<select><option value="">Keep original</option></select></label><button class="primary">Approve credits</button> '+(r.artist?'<button>Reset to original</button>':''));
      const select=box.querySelector('select');
      for(const a of [...albums].sort((a,b)=>a.name.localeCompare(b.name)))select.add(new Option(a.name+' · '+by.get(a.parent)?.name+' · '+(a.released||a.id.slice(0,6)),a.id));
      select.value=r.albumId||'';
      box.querySelectorAll('button').forEach((b,i)=>b.onclick=async()=>{
       if(!confirm('Update this track for all listeners?'))return;
       const [names,aliases]=box.querySelectorAll('input');
       try{await call({song:t.id,artist:names.value,aliases:aliases.value,albumId:select.value,version:prev?.version||0,reset:!!i});await scan()}catch(e){alert(e.message)}
      })
     };node.append(box)
    }
   }
   q('#checks input').oninput=q('#checks select').onchange=draw;draw()
  }catch(e){q('[role=status]').textContent=e.message}
 }
 for(const sel of ['#pages','#tools']){
  const b=document.createElement('button');b.textContent='Sona Intelligence';b.onclick=scan;$(sel).prepend(b)
 }
})();
