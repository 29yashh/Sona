'use strict';
(()=>{
 const key='sona-organise-undo-v1', box=$('#organise'),list=$('#orgList'),review=$('#reviewOrg');
 const tell=text=>$('#orgMsg').textContent=text;
 const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu,'');
 const same=(x,y)=>String(x||'').trim()===String(y||'').trim()||!!norm(x)&&norm(x)===norm(y);
 const number=v=>{const n=parseInt(v,10);return n>0&&n<=9999?n:0};
 let proposals=[],urls=[],halt=false,batchUndo=[];
 function close(){
  urls.forEach(url=>URL.revokeObjectURL(url));urls=[];proposals=[];list.replaceChildren();review.hidden=true
 }
 function suggest(t,m,existing){
  const parent=find(existing?t.parent:t.album||t.artist);
  const lp=parent?.kind==='album'?parent:null,profile=lp?find(lp.parent):parent;
  const original=t.name.trim(),prefix=original.match(/^(?:track\s*)?(\d{1,3})(?:[.)]\s+|\s+-\s+)/i);
  const raw=original.slice(prefix?.[0].length||0).replace(/_/g,' ');
  const parts=raw.split(/\s+[-–—|]\s+/);
  const hit=artists().filter(x=>parts.some(p=>same(p,x.name)));
  const embedded=(m.artist||'').trim();
  const path=t.file?.webkitRelativePath?.split("/")||[];
  const artist=embedded||hit[0]?.name||profile?.name||(path.length>=3?path.at(-3):'')||(parts.length===2?parts[0]:'');
  const title=window.sonaLyrics.title({name:m.name||raw,artist:artist||'Unknown artist'});
  const albumTag=(m.album||'').trim();
  const single=/\s+[-–—]\s*single$/i.test(albumTag)||/^singles?$/i.test(albumTag);
  const album=single?'':albumTag||lp?.name||(path.length>=3?path.at(-2):'');
  const trackNo=number(m.track)||t.trackNo||number(prefix?.[1]);
  const safe=!!(title&&artist&&!globalThis.SonaIntelligence?.suspicious(artist)&&embedded&&m.name&&albumTag&&!t.custom&&
    (!m.albumArtist||same(m.albumArtist,embedded))&&(!profile||same(profile.name,artist))&&
    (!lp||same(lp.name,album))&&(!existing||lp||!album));
  return {name:title,artist,album,genre:m.genre||t.genre||"",trackNo,safe,profile,lp}
 }
 async function onlineCover(s){
  const q=new URLSearchParams({term:s.name+' '+s.artist,entity:'song',country:'in',limit:'8'});
  const res=await fetch('https://itunes.apple.com/search?'+q,{credentials:'omit',signal:AbortSignal.timeout(7000)});
  if(!res.ok)return;
  const match=(await res.json()).results?.find(x=>same(x.trackName,s.name)&&same(x.artistName,s.artist)&&(!s.album||same(x.collectionName,s.album)));
  s.genre ||= match?.primaryGenreName;return fetchArt(match)
 }
 async function fetchArt(match){
  if(!match?.artworkUrl100)return;
  const url=new URL(match.artworkUrl100);
  if(url.protocol!=='https:'||!url.hostname.endsWith('.mzstatic.com'))return;
  const image=await fetch(url.href.replace('100x100bb','600x600bb'),{credentials:'omit',signal:AbortSignal.timeout(7000)});
  if(image.ok&&/^image\/(jpeg|png|webp)/.test(image.headers.get('Content-Type'))){
   const blob=await image.blob();if(blob.size<=2097152)return blob
  }
 }
 function row(t,s,existing,cover,note,duplicate){
  const el=document.createElement('article');
  const changed=t.name!==s.name||s.profile?.name!==s.artist||(s.lp?.name||'')!==s.album||(t.trackNo||0)!==s.trackNo||!!cover;
  const safe=s.safe&&(changed||!!s.focusId)&&!duplicate&&!note;
  el.innerHTML='<label><input type="checkbox" class="pick"> <b></b></label><small></small><div class="fields"></div>';
  const pick=el.querySelector('.pick');pick.checked=safe;pick.disabled=duplicate;
  el.querySelector('b').textContent=[t.name,s.profile?.name,s.lp?.name].filter(Boolean).join(' · ');
  const label=el.querySelector('small');label.className=safe?'ok':'flag';
  label.textContent=duplicate?'Duplicate audio · skipped':note||(safe?'Ready for approval':!changed?'No detected change':'Review manually');
  const inputs={};
  for(const [k,caption] of Object.entries({name:'Song title',artist:'Artist',album:'Album · blank for single',genre:'Genre',trackNo:'Track number'})){
   const field=document.createElement('label'),input=document.createElement('input');
   field.textContent=caption;input.value=s[k]||'';input.maxLength=140;
   if(k==='trackNo'){input.type='number';input.min=1;input.max=9999}
   if(k==='artist'||k==='album')input.setAttribute('list',k+'Names');
   input.disabled=duplicate;field.append(input);inputs[k]=input;el.querySelector('.fields').append(field)
  }
  let art;
  if(s.matches?.length){
   const choices=document.createElement('select'),caption=document.createElement('label');
   caption.textContent='Online matches';
   choices.add(new Option('Choose a recording…',''));
   s.matches.forEach((x,i)=>choices.add(new Option(x.artist+' · '+(x.album||'Single / unknown release')+(Number.isFinite(x.diff)?' · '+Math.round(x.diff)+'s difference':''),String(i))));
   choices.onchange=()=>{
    if(!choices.value)return;
    const x=s.matches[Number(choices.value)];
    if(!s.focusId)inputs.artist.value=x.artist;inputs.album.value=x.album;inputs.trackNo.value=x.track||'';
    if(art)art.checked=false;
    pick.checked=true;p.safe=false
   };
   caption.append(choices);el.append(caption)
  }
  if(cover&&!duplicate){
   const img=document.createElement('img'),wrap=document.createElement('label');
   img.src=URL.createObjectURL(cover);urls.push(img.src);img.alt='Suggested cover';
   art=document.createElement('input');art.type='checkbox';art.checked=true;wrap.append(art,' Use this cover');el.append(img,wrap)
  }
  if(s.focusId){
   inputs.artist.readOnly=true;
   if(safe)label.textContent=s.album?'Album · '+s.album:'Single';
  }
  const p={t,existing,el,pick,inputs,cover,art,safe,label,focusId:s.focusId};
  el.oninput=e=>{if(e.target!==pick){p.safe=false;pick.checked=true;label.textContent='Edited · review before approval'}};
  proposals.push(p);list.append(el)
 }
 async function recognise(file,token){
  const ctx=new OfflineAudioContext(1,160000,16000),buffer=await ctx.decodeAudioData(await file.arrayBuffer());
  const src=ctx.createBufferSource();src.buffer=buffer;src.connect(ctx.destination);src.start(0,Math.min(buffer.duration*.2,Math.max(0,buffer.duration-10)));
  const samples=(await ctx.startRendering()).getChannelData(0),wav=new DataView(new ArrayBuffer(320044));
  for(const [i,str] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])Array.from(str).forEach((c,k)=>wav.setUint8(i+k,c.charCodeAt(0)));
  for(const [i,n] of [[4,320036],[16,16],[20,65537],[24,16000],[28,32000],[32,1048578],[40,320000]])wav.setUint32(i,n,true);
  samples.forEach((n,i)=>wav.setInt16(44+2*i,32767*Math.max(-1,Math.min(n,1)),true));
  const f=new FormData();f.set('file',new Blob([wav],{type:'audio/wav'}),'sample.wav');f.set('api_token',token);f.set('return','apple_music');
  const res=await fetch('https://api.audd.io/',{method:'POST',body:f,credentials:'omit',signal:AbortSignal.timeout(18000)});
  const data=await res.json();if(data.status!=='success')throw Error();return data.result
 }
 async function scan(existing,identify=false,smart=false,focus=null){
  const token=smart&&$('#recognise').checked?$('#audd').value.trim():'';
  if(smart&&$('#recognise').checked&&!token)return msg('Enter an AudD token or disable audio recognition.');
  $('#approvePublish').hidden=existing;
  const targets=existing?all.filter(x=>x.kind==='song'):pending.filter(r=>!r.saved&&(!focus||(!r.custom&&!r.album&&(!r.artist||r.artist===focus.id)))&&(smart||!identify||!r.artist));
  if(!targets.length&&focus)return msg("No eligible tracks. Choose files without a fixed album or custom assignment.");
  if(focus)targets.forEach(t=>t.reviewRelease=true);
  if(!targets.length){tell(identify?'No pending files with missing artists.':existing?'No songs to scan.':'Select files under Bulk upload first.');box.scrollIntoView();return}
  close();halt=false;box.scrollIntoView();
  const bar=$('#orgProgress'),stop=$('#stopOrg'),online=smart||$('#onlineArt').checked;
  bar.hidden=stop.hidden=stop.disabled=false;bar.max=targets.length;bar.value=0;
  $('#queueFields').disabled=true;
  for(const k of ['artist','album'])$('#'+k+'Names').replaceChildren(...all.filter(x=>x.kind===k).map(x=>new Option(x.name,x.name)));
  const seen=new Set(existing?[]:all.map(x=>x.audioDigest).filter(Boolean));
  try{
   for(const t of targets){
    if(halt)break;
    tell('Reading '+(bar.value+1)+' / '+targets.length+' · '+t.name);
    let tags={},note='',hash=t.audioDigest;
    try{
     let file=t.file;
     if(existing){
      const r=await fetch('/api/music/audio/'+encodeURIComponent(t.id),{signal:AbortSignal.timeout(30000)});
      if(!r.ok)throw Error();
      file=await r.blob()
     }
     if(file.size>33554432)throw Error();
     tags=await files.parse(file,true);
     if(!hash&&crypto.subtle)hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')
    }catch{note='Could not read audio · review manually'}
    const duplicate=!!hash&&seen.has(hash);if(hash)seen.add(hash);
    const s=suggest(t,tags,existing);
    let cover=t.cover||t.artwork||s.lp?.cover?null:tags.cover;
    if(focus&&duplicate)t.reviewRelease=false;
    if(focus&&!duplicate){
     s.artist=focus.name;s.focusId=focus.id;
     s.name=window.sonaLyrics.title({name:tags.name||t.name,artist:focus.name});
     const path=t.file.webkitRelativePath?.split('/')||[];
     const result=await window.sonaIdentify.releaseFor(focus.name,s.name,tags,()=>duration(t.file).catch(()=>0),path.length>=3?path.at(-2):'');
     s.album=result.album;s.safe=result.safe;s.matches=result.matches;s.trackNo=result.trackNo||s.trackNo;s.genre ||= result.genre;
     note=result.note;
     if(!cover&&result.safe&&result.matches?.length)cover=await fetchArt(result.matches[0].source).catch(()=>null)
    }
    if(identify&&!duplicate&&!tags.artist&&!tags.albumArtist){
     try{
      tell('Searching '+(bar.value+1)+' / '+targets.length+' · '+s.name);
      const seconds=await duration(t.file).catch(()=>0);
      const result=await window.sonaIdentify.search(s.name,seconds);
      s.matches=result.matches;
      const best=result.matches[0];
      if(best){
       s.artist=best.artist;s.genre ||= best.source.primaryGenreName;
       const releases=result.matches.filter(x=>x.artist===best.artist&&x.diff<=8);
       if(!s.album&&releases.length===1&&best.album){s.album=best.album;s.trackNo=best.track||s.trackNo}
       s.safe=result.confident&&releases.length===1&&!!(best.source.collectionName||best.source.albumName);
       note=s.safe?'':result.confident?'Artist matched · check release':'Possible match · verify artist and release';
       if(online&&!cover&&best.source.artworkUrl100)cover=await fetchArt(best.source).catch(()=>null)
      }else note='No reliable online match · enter the artist below'
     }catch(e){note=e.message}
    }
    if(token&&!duplicate&&!tags.artist&&!tags.albumArtist&&!s.safe){
     try{
      const hit=await recognise(t.file,token);
      if(hit?.artist&&hit.title){
       Object.assign(s,{name:hit.title,artist:hit.artist,album:hit.album||'',genre:hit.apple_music?.genreNames?.[0]||s.genre,safe:false});
       cover=tags.cover||await onlineCover(s).catch(()=>null);note='Audio match · verify details'
      }else note='Audio not recognised · check suggestion'
     }catch{note='Audio lookup failed · check suggestion'}
    }
    if(!focus&&online&&(!identify||tags.artist||tags.albumArtist)&&!duplicate&&!cover&&!t.cover&&!t.artwork&&!s.lp?.cover&&s.artist){
     try{cover=await onlineCover(s);if(cover)note='Online cover · verify before saving'}catch{}
     await new Promise(resolve=>setTimeout(resolve,3100))
    }
    row(t,s,existing,cover,note,duplicate);bar.value++
   }
  }finally{
   $('#queueFields').disabled=false;bar.hidden=stop.hidden=true;review.hidden=!proposals.length;
   tell(proposals.length+' reviewed · '+proposals.filter(p=>p.safe).length+' confident suggestions. Nothing saved yet.')
  }
 }
 function songForm(t){
  const f=fields(t,'save');
  for(const k of ['name','parent','genre','released','trackNo','creditText'])f.set(k,t[k]||'');
  if(t.featured)f.set('featured','yes');
  return f
 }
 async function approve(confident){
  const picked=proposals.filter(p=>!p.pick.disabled&&p.pick.checked&&(!confident||p.safe));
  if(!picked.length)return tell('Select a suggestion first.');
  const existing=picked[0].existing;
  for(const p of picked){
   const {name,artist,album,trackNo}=p.inputs;
   if(!name.value.trim()||!artist.value.trim()||!trackNo.checkValidity()){
    tell('Enter a title, artist and valid optional track number.');p.el.scrollIntoView();return
   }
   if(!existing&&(!pending.includes(p.t)||p.t.saved))return tell('Your upload list changed. Scan again.')
  }
  if(!confirm('Apply '+picked.length+' suggestions and create missing artists and albums? '+(existing?'This updates the shared library.':'Files stay pending until you upload.')+' This replaces the previous undo.'))return;
  const undo={created:[],songs:[]},cache=(await api()).items;
  const persist=()=>localStorage.setItem(key,JSON.stringify(undo));
  persist();batchUndo=[];
  async function resolve(kind,name,parent=null){
   const matches=cache.filter(t=>t.kind===kind&&(kind==='artist'||t.parent===parent)&&same(t.name,name));
   const match=matches.find(x=>x.name===name)||matches[0];
   if(matches.length>1&&matches.filter(x=>x.name===name).length!==1)throw Error('Ambiguous '+kind+' name.');
   if(match)return match.id;
   const f=fields(null,'save');f.set('kind',kind);f.set('name',name);if(parent)f.set('parent',parent);
   const {id,revision}=await api(f);
   cache.push({id,name,kind,parent,revision});undo.created.push({id,revision});persist();return id
  }
  let count=0;$('#queueFields').disabled=true;
  try{
   for(const p of picked){
    const t=p.t,{name,artist,album,trackNo}=p.inputs;
    tell('Applying '+(count+1)+' of '+picked.length);
    try{
     if(existing&&cache.find(x=>x.id===t.id)?.revision!==t.revision)throw Error('Song changed. Scan again.');
     if(p.focusId&&(!cache.some(x=>x.id===p.focusId&&x.name===artist.value)||t.custom||t.artist&&t.artist!==p.focusId||t.album))throw Error('Artist or release changed. Scan again.');
     const rawCredit=artist.value.trim(),primary=globalThis.SonaIntelligence?.primary?.(rawCredit)||rawCredit;
     const a=p.focusId||await resolve('artist',primary);
     const b=album.value.trim()?await resolve('album',album.value.trim(),a):'';
     const artwork=p.art?.checked?p.cover:null;
     const changes={creditText:rawCredit,genre:p.inputs.genre.value.trim().slice(0,60),name:name.value.trim(),trackNo:number(trackNo.value)};
     if(existing){
      const f=songForm({...t,...changes,parent:b||a});
      if(artwork){f.set('cover',artwork,'cover.jpg');await compressArt(f)}
      const result=await api(f);
      undo.songs.push({id:t.id,revision:result.revision,name:t.name,parent:t.parent,creditText:t.creditText,trackNo:t.trackNo,genre:t.genre,released:t.released,featured:t.featured,remove:!!artwork});persist()
     }else{
      batchUndo.push({t,original:{genre:t.genre,name:t.name,artist:t.artist,album:t.album,trackNo:t.trackNo,custom:t.custom,artwork:t.artwork}});
      Object.assign(t,changes,{error:"",artist:a,album:b,custom:true,artwork:artwork||t.artwork})
     }
     count++;p.el.remove();proposals=proposals.filter(x=>x!==p)
    }catch(e){p.label.textContent=e.message;p.label.className='flag'}
   }
   await refresh(true);
   if(!proposals.length)close();
   tell(count+' applied · '+(picked.length-count)+' failed. '+(existing?'Publication status unchanged.':'Review Bulk upload, then save drafts or publish.'))
  }finally{$('#queueFields').disabled=false}
 }
 async function undoLast(){
  const undo=JSON.parse(localStorage.getItem(key)||'null');
  if(!undo)return tell('No saved organisation to undo on this device.');
  if(!confirm('Restore the last organisation on this device? Later edits and uploaded files will be kept. Newly created empty albums and artists will be removed.'))return;
  close();let kept=0;
  const persist=()=>localStorage.setItem(key,JSON.stringify(undo));
  for(const {t,original} of batchUndo)if(!t.saved&&pending.includes(t))Object.assign(t,original);
  batchUndo=[];
  for(const song of [...undo.songs]){
   const f=songForm(song);if(song.remove)f.set('removeAddedCover','yes');
   try{await api(f);undo.songs=undo.songs.filter(x=>x!==song);persist()}catch{kept++}
  }
  for(const item of [...undo.created].reverse()){
   try{await api(fields(item,'removeEmptyGroup'));undo.created=undo.created.filter(x=>x!==item);persist()}catch{kept++}
  }
  if(!kept)localStorage.removeItem(key);
  await refresh(true);tell(kept?kept+' changed, unavailable or in-use items could not be restored.':'Organisation undone.')
 }
 $('#detectReleases').onclick=()=>run(async()=>{
  const focus=find($('#artist').value);
  if(!focus)return msg('Select one artist above to detect releases.');
  if($('#release').value)return msg('Choose Single instead of a fixed album before detection.');
  await scan(false,false,false,focus)
 });
 $('#smart').onclick=()=>run(()=>scan(false,true,true));
 $('#approvePublish').onclick=()=>run(async()=>{
  const picked=proposals.filter(p=>!p.existing&&!p.pick.disabled&&p.pick.checked);
  if(!picked.length)return tell('Select pending uploads first.');
  await approve(false);
  const ok=new Set(picked.filter(p=>!proposals.includes(p)).map(p=>p.t));
  if(ok.size){studio.page('batch');await uploadBatch(true,ok)}
 });
 $('#identifyBatch').onclick=$('#retryArtists').onclick=()=>run(()=>scan(false,true));
 $('#scanLibrary').onclick=()=>run(()=>scan(true));
 $('#scanBatch').onclick=()=>run(()=>scan(false));
 $('#stopOrg').onclick=()=>halt=true;
 $('#approveOrg').onclick=()=>run(()=>approve(false));
 $('#approveSafe').onclick=()=>run(()=>approve(true));
 $('#discardOrg').onclick=()=>{pending.forEach(t=>t.reviewRelease=false);close();tell('Suggestions discarded.')};
 $('#undoOrg').onclick=()=>run(undoLast)
})();
