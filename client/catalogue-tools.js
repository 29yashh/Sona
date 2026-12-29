(()=>{
 const dlg=document.createElement('dialog');dlg.id='catalogueTools';dlg.setAttribute('aria-label','Catalogue repair and artwork');document.body.append(dlg);
 const style=document.createElement('style');style.textContent='#catalogueTools{background:var(--surface,#17161f);color:var(--fg,white);border:1px solid #7775;border-radius:20px;width:min(780px,94vw);max-height:86dvh;overflow:auto;padding:24px}#catalogueTools article{padding:14px 0;border-bottom:1px solid #7775}#catalogueTools input{padding:10px;margin:8px;background:#7772;width:min(100%,240px)}#catalogueTools button{min-height:44px;padding:8px}#catalogueTools p{margin:8px 0}';document.head.append(style);
 async function call(path,body){const r=await fetch('/api/studio/'+path,body?{method:'POST',headers:{'content-type':'application/json','x-sona-edit':'1'},body:JSON.stringify(body)}:{cache:'no-store'});const x=await r.json();if(!r.ok)throw Error(x.error||'Action failed');return x}
 async function open(mode='catalogue'){
  dlg.innerHTML='<button id="closeTools">Close</button><h2>'+ (mode==='artwork'?'Artist artwork':'Catalogue repair')+'</h2><p role="status">Loading…</p><div id="toolBody"></div>';if(!dlg.open)dlg.showModal();dlg.querySelector('#closeTools').onclick=()=>dlg.close();
  const say=t=>dlg.querySelector('[role=status]').textContent=t,body=dlg.querySelector('#toolBody');
  try{
   const x=await call(mode);
   if(mode==='catalogue'){
    say(x.uncertainArtists.length+' artist credit strings to review · '+x.unclassifiedReleases.length+' unclassified releases · '+x.possibleDuplicates.length+' possible duplicate groups');
    body.innerHTML='<p>Dry run only. No catalogue data has been changed. Use Sona Intelligence to approve performer credits and release assignments. Use Music → Albums → Edit to classify releases. Different editions and same-name artists are never merged automatically.</p>'+x.uncertainArtists.map(a=>'<p>Review primary recording artist: '+esc(a.name)+'</p>').join('')+x.unclassifiedReleases.map(a=>'<p>Review release type: '+esc(a.name)+'</p>').join('')+'<h3>Recoverable relationship edits</h3><p>Rollback refuses to overwrite subsequent edits or media replacements.</p>';
    for(const snapshot of x.snapshots){const a=document.createElement('article');a.textContent=new Date(snapshot.created*1000).toLocaleString()+' · '+snapshot.item+' ';const b=document.createElement('button');b.textContent=snapshot.restored?'Restored':'Review rollback';b.disabled=!!snapshot.restored;b.onclick=async()=>{if(!confirm('Restore the previous title, parent and release classification for this item? Later edits are protected.'))return;try{await call('catalogue',{action:'rollback',id:snapshot.id});await refresh(true);open()}catch(e){say(e.message)}};a.append(b);body.append(a)}
   }else{
    say('Verified Wikimedia Commons portraits. Custom uploads always take priority. Provider checks are cached for one hour.');
    body.innerHTML='<p>Map only a verified recording artist entity. Portraits are fetched from its image statement with attribution and a supported licence. Banners remain separate custom uploads. No Spotify artwork is copied.</p><button id="syncKnown">Sync mapped artists</button><label>Search artists<input id="artSearch" type="search"></label><div id="artRows"></div>';
    const draw=()=>{
     const node=dlg.querySelector('#artRows');node.replaceChildren();
     for(const artist of x.items.filter(a=>a.name.toLowerCase().includes(dlg.querySelector('#artSearch').value.toLowerCase())).slice(0,60)){
      const a=document.createElement('article');a.innerHTML='<b>'+esc(artist.name)+'</b><p>'+esc(artist.error|| (artist.cover?'Custom portrait protected':artist.portrait?'Provider portrait available':'No provider portrait'))+'</p><input aria-label="Wikidata recording artist entity" placeholder="Verified Wikidata Q-ID" value="'+esc(artist.qid)+'"><button data-op="map">Confirm identity</button><button data-op="sync">Sync portrait</button><button data-op="lock">'+(artist.locked?'Unlock provider image':'Lock provider image')+'</button>';
      a.querySelectorAll('button').forEach(b=>b.onclick=async()=>{try{
       const op=b.dataset.op;
       if(op==='map'&&!confirm('I verified this Wikidata entity is '+artist.name+', the recording artist. Save this identity mapping?'))return;
       b.disabled=true;const r=await call('artwork',{id:artist.id,action:op,qid:a.querySelector('input').value.trim(),verified:op==='map',locked:!artist.locked});if(r.error)say(r.error);else await open('artwork')
      }catch(e){say(e.message)}finally{b.disabled=false}});node.append(a)
     }
    };dlg.querySelector('#artSearch').oninput=draw;draw();
    dlg.querySelector('#syncKnown').onclick=async e=>{e.target.disabled=true;let ok=0,failed=0;for(const a of x.items.filter(a=>a.qid&&!a.locked&&(!a.checked||a.checked<Date.now()/1000-86400)).slice(0,10)){try{await call('artwork',{id:a.id,action:'sync'});ok++}catch{failed++}say(ok+' updated · '+failed+' failed');await new Promise(r=>setTimeout(r,1100))}e.target.disabled=false;say(ok+' updated · '+failed+' failed. Up to ten artists per batch; repeat for remaining artists.')}
   }
  }catch(e){say(e.message)}
 }
 for(const [title,mode] of [['Catalogue repair','catalogue'],['Artist artwork','artwork']]){const b=document.createElement('button');b.textContent=title;b.onclick=()=>open(mode);document.querySelector('#tools')?.prepend(b)}
 // Refresh one previously verified, unlocked mapping per admin visit after a day.
 call('artwork').then(async x=>{const due=x.items.find(a=>a.qid&&!a.locked&&(!a.checked||a.checked<Date.now()/1000-86400));if(due)await call('artwork',{id:due.id,action:'sync'})}).catch(()=>{});
 const refreshButton=document.createElement('button');refreshButton.textContent='Refresh daily recommendations';refreshButton.onclick=async()=>{try{await call('discovery-refresh',{});msg('Recommendation caches cleared. Each account refreshes on its next visit.')}catch(e){msg(e.message)}};document.querySelector('#tools')?.prepend(refreshButton);
})();
