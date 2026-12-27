(()=>{
 const app=()=>!!(window.SonaNative||window.SonaPlayback||/; wv\)/.test(navigator.userAgent));
 const button=(action,title)=>'<button type="button" class="setting" data-device="'+action+'">'+title+'</button>';
 const login='<a class="setting accountLink" target="_top" href="/signin-with-chatgpt?return_to=%2F%3FlinkSona%3D1">Sign in with ChatGPT</a>';
 function links(state){
  if(state.linked)return button('logout','Sign out of linked Sona app');
  if(!state.signedIn)return app()?button('start','Sign in with ChatGPT · Link app'):login.replace('%2F%3FlinkSona%3D1','%2F')+button('start','Enter app link code');
  return button('issue','Link Android app')+button('revoke','Sign out all linked apps')+'<a class="setting accountLink" href="/signout-with-chatgpt?return_to=%2F">Sign out</a>'
 }
 async function post(action,code){
  const r=await fetch('/api/device',{method:'POST',headers:{'content-type':'application/json','x-sona-edit':'1'},body:JSON.stringify({action,code})});
  const data=await r.json();if(!r.ok)throw Error(data.error);return data
 }
 function start(){
  modal('Link this app','<p>Sign in in Chrome. Choose Link Android app, copy your code and return to Sona. Use only a code you generated yourself.</p>'+login+'<p>Already signed in? In Chrome, open Sona Settings → Link Android app.</p><label>One-time code<input type="text" name="code" required maxlength="40" autocapitalize="none" autocomplete="off" spellcheck="false"></label><p id="linkError" role="alert"></p>','Link this app',async f=>{
   try{await post('redeem',f.get('code'));localStorage.removeItem('sonaSync2');location.replace('/?linked=1')}catch(e){$('#linkError').textContent=e.message}
   return false
  })
 }
 async function handle(a){
  if(a==='start')return start();
  if(a==='issue'){
   modal('Link Android app','<p>Only link your own trusted phone. This grants your Sona permissions, including owner access if you are the owner, for 7 days. Never send the code to anyone.</p>'+button('generate','Generate one-time code'));return
  }
  if(a==='generate'){
   const {code}=await post('issue');
   modal('Return to Sona','<p>Paste this code in your Android app within 3 minutes. It works once.</p><input aria-label="Link code" readonly value="'+code.match(/.{4}/g).join('-')+'">'+button('copy','Copy code'));
   const input=$('#dialog input');setTimeout(()=>{if(input.isConnected){input.value='';$('#dialog').close()}},180000);return
  }
  if(a==='copy'){
   const input=$('#dialog input');input.select();
   try{await navigator.clipboard.writeText(input.value);$('#dialog [data-device=copy]').textContent='Copied · Switch back to Sona'}catch{toast('Long press the code and copy it.')};return
  }
  if(a==='logout'||a==='revoke'){
   if(!confirm('Sign out '+(a==='logout'?'this app':'all linked apps')+'? Local library data stays on each device.'))return;
   await post(a);if(a==='logout'){localStorage.removeItem('sonaSync2');location.replace('/')}else toast('Linked app access revoked.')
  }
 }
 document.addEventListener('click',e=>{
  const a=e.target.closest('[data-device]')?.dataset.device;
  if(a)handle(a).catch(e=>alert(e.message));
  else if(app()&&e.target.closest('a[href^="/signin-with-chatgpt"]')&&!e.target.closest('#dialog')){e.preventDefault();$('#requests')?.close();start()}
 });
 window.sonaDevice={links};
 const q=new URLSearchParams(location.search);
 if(q.has('linkSona')){history.replaceState(null,'','/');handle('issue')}
 if(q.has('linked')){
  history.replaceState(null,'','/');
  fetch('/api/plus',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();modal('App linked','<p>Choose which library to sync. Save a device backup before replacing either copy.</p>'+pill('plus2','songs','Cloud library','cloud|'))}).catch(()=>toast('Could not verify login. Check Settings.'))
 }
})();
