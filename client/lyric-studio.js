(()=>{
 const dlg=document.createElement('dialog')
 dlg.id='lyricDesk'
 document.body.append(dlg)
 const el=s=>dlg.querySelector(s),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
 const css=document.createElement('style')
 css.textContent='#lyricDesk{width:min(960px,96vw);max-width:none;max-height:calc(94dvh - var(--safe-top,0px) - var(--safe-bottom,0px));background:#11121b;color:#fafaff;padding:clamp(13px,3vw,28px);border:1px solid #494260;border-radius:22px;margin:auto;overflow:auto}#lyricDesk::backdrop{background:#01020adc}#lyricDesk .line{display:flex;align-items:center;flex-wrap:wrap;gap:9px;margin:12px 0}#lyricDesk :is(button,input,select,textarea){min-height:42px;border-radius:12px;padding:9px;max-width:100%;background:#242433;color:white;border:1px solid #48495d}#lyricDesk button.go{background:#bba6ff;color:#141020;font-weight:bold}#lyricDesk input[type=checkbox]{width:20px;accent-color:#ba9eff}#lyricDesk :is(audio,textarea){width:100%}#lyricDesk .item{display:flex;align-items:center;gap:10px;padding:12px 0;border-top:1px solid #373647}#lyricDesk .item div{flex:1;min-width:0;overflow-wrap:anywhere}#lyricDesk small{display:block;color:#c2bed8}#lyricDesk summary{cursor:pointer;padding:14px 0;color:#d1baff}#lyricDesk output{display:block;color:#9bf4cf;overflow-wrap:anywhere}#lyricDesk img{border-radius:9px;object-fit:cover}#lyricDesk [hidden]{display:none!important}'
 document.head.append(css)
 const api=async(op,data={})=>{
  const r=await fetch('/api/music/lyric-studio',{method:'POST',headers:{'x-sona-edit':'1','Content-Type':'application/json'},body:JSON.stringify({op,...data})})
  const v=await r.json();if(!r.ok)throw Error(v.error||'Please retry');return v
 }
 window.readEmbedded=async(id,f)=>{
  if(!f)return
  const m=await files.parse(f,true)
  if(m.lyrics)await api('embedded',{id,body:m.lyrics,source:'Embedded',lang:m.language})
 }
 let data,selected=new Set(),shown=[],running=false,editing=false
 const say=x=>{if(el('output'))el('output').textContent=x}
 const guard=fn=>async e=>{try{await fn(e)}catch(err){say(err.message)}}
 function draw(){
  const n=f=>data.items.filter(f).length,total=data.items.length,have=n(t=>t.lyricVersion)
  el('#statsL').textContent=[total+' songs',Math.round(100*have/(total||1))+'% covered',n(t=>t.verified)+' verified',n(t=>t.timed)+' synced',(have-n(t=>t.timed))+' plain',(total-have)+' missing',...['queued','running','review','retry','failed'].map(k=>n(t=>t.state===k)+' '+k),n(t=>t.source?.startsWith('AI'))+' AI'].join('  ·  ')
  const state=el('#filterL').value,q=el('#queryL').value.toLowerCase().trim()
  shown=data.items.filter(t=>(!state||({missing:!t.lyricVersion,plain:t.lyricVersion&&!t.timed,requests:t.requested&&!t.resolved,unresolved:['failed','missing','cancelled'].includes(t.state)})[state]||t.state===state)&&[t.name,t.artist,t.album,t.lang].join(' ').toLowerCase().includes(q))
  el('#songsL').innerHTML=shown.map(t=>'<div class="item"><input aria-label="Select '+esc(t.name)+'" type="checkbox" value="'+esc(t.id)+'" '+(selected.has(t.id)?'checked':'')+'>'+(t.image?'<img width="42" height="42" alt="" src="/api/music/cover/'+encodeURIComponent(t.id)+'?v='+encodeURIComponent(t.image)+'">':'')+'<div><b>'+esc(t.name)+'</b><small>'+esc(t.artist)+' · '+esc(t.album)+' · '+Math.round(t.duration)+'s</small><small>'+esc([t.state|| (t.lyricVersion?'Saved':'Missing'),t.source,t.score?t.score+'%':'',t.note,t.updated?new Date(t.updated*1000).toLocaleString():'',t.attempts?'Attempt '+t.attempts:''].filter(Boolean).join(' · '))+'</small></div><button data-edit="'+esc(t.id)+'">Edit</button></div>').join('')||'<p>No matching tracks</p>'
  el('#chosen').textContent=selected.size+' selected'
 }
 async function reload(){data=await api('list');if(!editing&&dlg.open)draw()}
 async function pump(){
  if(running)return
  running=true
  try{
   while(dlg.open&&!editing&&!data.cfg.paused){
    if(!data.items.some(t=>['running','queued','retry'].includes(t.state)&&(data.cfg.enabled||t.mode==='ai')))break
    if(!sessionStorage.getItem('lyricConsent')){
     if(!confirm('Process queued lookups? Song names and artist credits are sent to enabled providers.')){say('Processing skipped. Reopen to resume.');break}
     sessionStorage.setItem('lyricConsent','1')
    }
    const r=await api('step')
    if(!r.idle)await reload()
    await new Promise(resolve=>setTimeout(resolve,r.idle?Math.max(5000,Math.min(120000,(data.cfg.next-Date.now()/1000)*1000)):data.cfg.gap*1000))
   }
  }catch(e){say(e.message)}finally{running=false}
 }
 const btn=(k,v,cl='')=>'<button class="'+cl+'" data-k="'+k+'">'+v+'</button>'
 const home=window.openLyricStudio=async(filter='')=>{
  editing=false
  if(!dlg.open)dlg.showModal()
  dlg.innerHTML='<button style="float:right" data-k="close">Close</button><h2>Lyrics Studio</h2><output role="status">Loading…</output>'
  try{data=await api('list')}catch(e){say(e.message);return}
  const c=data.cfg
  dlg.insertAdjacentHTML('beforeend','<p id="statsL"></p><details><summary>Provider settings & usage</summary><p>'+(data.partner?'1. Licensed adapter → 2. ':'')+'LRCLIB · text search · '+(c.enabled?'Enabled':'Off')+' · '+(c.next>Date.now()/1000?'Cooling down':'Ready to search')+'</p><p>External transcription · '+(data.ai?'Configured':'Not configured')+'</p><small>'+esc(data.log.map(x=>x.provider+' / '+x.status+' × '+x.n).join(' · ')||'No attempts yet')+'</small>'+
  (data.owner?'<label><input id="enabledL" type="checkbox" '+(c.enabled?'checked':'')+'> Enable LRCLIB</label><label><input id="rightsL" type="checkbox" '+(c.licensed?'checked':'')+'> I have publication rights for this catalog. Auto-save high matches to empty songs.</label><div class="line">'+['high','medium','gap'].map(k=>'<label>'+({high:'Auto-save %',medium:'Review %',gap:'Seconds between searches'})[k]+'<input type="number" id="'+k+'" value="'+c[k]+'"></label>').join('')+btn('settings','Save settings')+'</div>':'')+'</details><h3>Automatic finder</h3><small>Searches send title and artist to enabled providers. Keep Studio open to process. Reopen to resume. Drafts and reviews are protected.</small><div class="line"><input id="queryL" placeholder="Title, artist, album, language" aria-label="Filter songs"><select id="filterL" aria-label="Status">'+['','missing','requests','review','draft','plain','unresolved','queued','retry','failed','published'].map(k=>'<option value="'+k+'">'+(k||'All songs')+'</option>').join('')+'</select></div><div class="line">'+btn('select','Select results')+btn('clear','Clear')+'<small id="chosen"></small>'+btn('queue','Find selected','go')+btn('missing','Find all missing')+btn('pause',c.paused?'Resume':'Pause')+btn('cancel','Cancel selected')+'</div>'+(data.ai?'<div class="line"><input id="language" placeholder="Language or auto">'+btn('ai','Transcribe selected')+'</div>':'')+'<div id="songsL"></div>')
  el('#filterL').value=filter;el('#filterL').onchange=el('#queryL').oninput=()=>{selected.clear();draw()}
  el('#songsL').onchange=e=>{selected[e.target.checked?'add':'delete'](e.target.value);el('#chosen').textContent=selected.size+' selected'}
  say(c.paused?'Queue paused':'');draw();pump()
 }
 async function edit(id){
  editing=true
  const t=data.items.find(x=>x.id===id),{job:j,history,body,version}=await api('read',{id})
  dlg.innerHTML=btn('back','‹ Overview')+'<h2>'+esc(t.name)+'</h2><output role="status"></output><div class="line"><input aria-label="Search title" id="titleL"><input aria-label="Search artist" id="artistL">'+btn('search','Search again')+'</div><audio controls preload="metadata"></audio><p id="previewL"></p><small>'+esc(j?.source||'Manual')+' · '+esc(j?.note)+'</small><textarea rows="10" aria-label="LRC or plain text" maxlength="100000"></textarea><div class="line">'+btn('stamp','Stamp line (Alt+T)')+'<input type="number" aria-label="Offset in milliseconds" value="0" id="shiftL">'+btn('offset','Shift all (ms)')+btn('export','Export text')+btn('undo','Undo')+btn('redo','Redo')+'</div><div class="line"><input type="file" accept=".lrc,.txt"><input id="langL" placeholder="Language"><select aria-label="Restore version"><option value="">Version history</option>'+history.map((v,i)=>'<option value="'+esc(v.version)+'">'+esc(v.source)+' · '+(v.created?new Date(v.created*1000).toLocaleString():'Original')+' #'+(history.length-i)+'</option>').join('')+'</select></div><label><input id="approve" type="checkbox"> I verified the text and have publication rights</label><div class="line">'+btn('draft','Save draft')+btn('publish','Publish verified','go')+'</div>'
  const area=el('textarea'),audio=el('audio'),meta=JSON.parse(j?.meta||'{}')
  let source=j?.source||'Manual'
  el('#titleL').value=meta.name||t.name;el('#artistL').value=meta.artist||t.artist;el('#langL').value=j?.lang||''
  audio.src='/api/music/audio/'+encodeURIComponent(id)+'?v='+encodeURIComponent(t.audio)
  area.value=['review','draft'].includes(j?.state)?j.draft:body
  const stamp=x=>'['+String(Math.floor(x/60)).padStart(2,'0')+':'+(Math.floor(x*100)%6000/100).toFixed(2).padStart(5,'0')+']'
  let undo=[],redo=[],prior=area.value
  const changed=()=>{if(prior!==area.value){undo.push(prior);if(undo.length>40)undo.shift();redo=[];prior=area.value}}
  area.oninput=changed
  const mark=()=>{const start=area.value.lastIndexOf('\n',area.selectionStart-1)+1;area.setRangeText(stamp(audio.currentTime),start,start+(area.value.slice(start).match(/^\[\d+:[\d.]+\]/)?.[0].length||0),'end');area.focus();changed()}
  area.onkeydown=e=>{if(e.altKey&&e.code==='KeyT'){e.preventDefault();mark()}}
  audio.ontimeupdate=()=>{let line='';for(const m of area.value.matchAll(/\[(\d+):([\d.]+)\](.*)/g))if(+m[1]*60+ +m[2]<=audio.currentTime)line=m[3];el('#previewL').textContent=line}
  el('input[type=file]').onchange=guard(async e=>{const f=e.target.files[0];if(f){if(f.size>400000)throw Error('File too large');area.value=await f.text();source='Uploaded file'}})
  el('select').onchange=guard(async e=>{if(e.target.value){area.value=(await api('read',{id,version:e.target.value})).body;source='Restored version'}})
  dlg.editAction=async k=>{
   if(k==='undo'||k==='redo'){
    changed()
    const a=k==='undo'?undo:redo,b=k==='undo'?redo:undo
    if(a.length){b.push(area.value);prior=area.value=a.pop()}
    return
   }
   if(k==='stamp')return mark()
   if(k==='offset'){area.value=area.value.replace(/\[(\d+):([\d.]+)\]/g,(_,m,s)=>stamp(Math.max(0,+m*60+ +s+Number(el('#shiftL').value)/1000)));changed();return}
   if(k==='export'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([area.value],{type:'text/plain'}));a.download=t.name+(/\[\d+:/.test(area.value)?'.lrc':'.txt');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return}
   if(k==='search'&&!confirm('Replace this working draft with a new search? Published lyrics will stay intact.'))return
   await api(k,{id,version,body:k==='search'?'':area.value,rights:el('#approve').checked,name:el('#titleL').value,artist:el('#artistL').value,source,lang:el('#langL').value})
   audio.pause();await home();say(k==='publish'?'Published for listeners':k==='draft'?'Draft saved':'Search queued')
  }
 }
 dlg.onclose=()=>el('audio')?.pause()
 dlg.onclick=guard(async e=>{
  const b=e.target.closest('button');if(!b)return
  const k=b.dataset.k
  if(k==='close')return dlg.close()
  if(k==='back'){el('audio')?.pause();return home()}
  if(b.dataset.edit)return edit(b.dataset.edit)
  if(editing)return dlg.editAction(k)
  if(k==='select'||k==='clear'){selected=new Set(k==='select'?shown.map(t=>t.id):[]);return draw()}
  if(k==='settings')await api(k,{high:+el('#high').value,medium:+el('#medium').value,gap:+el('#gap').value,licensed:el('#rightsL').checked,enabled:el('#enabledL').checked})
  else if(k==='pause')await api(k,{pause:!data.cfg.paused})
  else{
   const ids=k==='missing'?data.items.filter(t=>!t.lyricVersion).map(t=>t.id):[...selected]
   if(!ids.length)return say('Select tracks first')
   if(k==='ai'&&!confirm('I have permission to send these recordings to the configured transcription worker. Continue?'))return
   await api(k==='cancel'?k:'queue',{ids,ai:k==='ai',authorized:k==='ai',lang:el('#language')?.value})
  }
  selected.clear();await home()
 })
 for(const sel of ['#tools','#shortcuts']){
  const b=document.createElement('button');b.type='button';b.textContent='Lyrics Studio';b.onclick=()=>home();document.querySelector(sel)?.append(b)
 }
})()
