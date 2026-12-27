'use strict';
window.sharedLyrics=(()=>{
 const pending=new Map();
 async function call(id,body){
  const r=await fetch('/api/music/lyrics/'+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(15000),...(body?{method:'PUT',headers:{'Content-Type':'application/json','x-sona-edit':'1'},body:JSON.stringify(body)}:{})});
  const data=await r.json();
  if(!r.ok)throw Error(data.error||'Unable to load lyrics.');
  return data
 }
 function read(id){
  if(!pending.has(id))pending.set(id,call(id).finally(()=>pending.delete(id)));
  return pending.get(id)
 }
 async function editor(song,local='',done=()=>{},file=null){
  const dlg=document.createElement('dialog');
  dlg.className='sharedEditor';dlg.setAttribute('aria-label','Shared lyrics');
  dlg.innerHTML=`<form><header><h2>Shared lyrics</h2><button type="button" aria-label="Close">✕</button></header>
  <strong></strong><p></p><label>Lyrics or timed LRC<textarea name="words" maxlength="100000" rows="10" placeholder="[00:12.50] First line"></textarea></label>
  <label>Import LRC or TXT<input type="file" accept=".lrc,.txt,text/plain"></label>
  <button type="button" hidden>Load this device’s copy</button><div role="status">Loading…</div>
  <button class="pill accent" type="submit" disabled></button></form>`;
  document.body.append(dlg);dlg.onclose=()=>dlg.remove();dlg.showModal();
  const form=dlg.querySelector('form'),[close,restore,submit]=dlg.querySelectorAll('button'),text=dlg.querySelector('textarea'),input=dlg.querySelector('input'),status=dlg.querySelector('[role=status]');
  close.onclick=()=>dlg.close();
  dlg.querySelector('strong').textContent=song.name;
  dlg.querySelector('p').textContent=song.published===0?'These lyrics become visible when you publish the song.':'Everyone who opens this song will see these lyrics.';
  submit.textContent=song.published===0?'Save with draft':'Publish lyrics';
  text.disabled=input.disabled=true;
  let current;
  try{current=await read(song.id)}catch(e){status.textContent=e.message;return}
  text.value=current.lyrics||local;
  status.textContent=local&&!current.lyrics?'Loaded your device copy. Review it before publishing.':'';
  restore.hidden=!local||local===text.value;
  restore.onclick=()=>{text.value=local;status.textContent='Device copy loaded.'};
  async function importFile(f){
   if(!f)return;
   submit.disabled=true;
   try{
    if(f.size>400000)throw Error('File too large.');
    const value=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
    if(value.length>100000||!value.trim())throw Error('Choose a nonempty file under 100,000 characters.');
    text.value=value;status.textContent='File loaded. Review the timestamps before saving.'
   }catch(e){status.textContent=e.message}
   finally{input.value='';submit.disabled=false}
  }
  text.disabled=input.disabled=submit.disabled=false;
  input.onchange=()=>importFile(input.files[0]);
  if(file)await importFile(file);
  form.onsubmit=async e=>{
   e.preventDefault();if(submit.disabled)return;
   if(!text.value.trim()&&(!current.lyrics||!confirm('Remove the shared lyrics for this song?'))){status.textContent='Enter lyrics or choose a file.';return}
   submit.disabled=input.disabled=text.disabled=true;status.textContent='Saving…';
   try{
    const saved=await call(song.id,{lyrics:text.value,version:current.version});
    dlg.close();done(saved)
   }catch(err){status.textContent=err.message;submit.disabled=input.disabled=text.disabled=false}
  }
 }
 return {read,editor,saveMissing:(id,lyrics)=>call(id,{lyrics,version:""})}
})();
