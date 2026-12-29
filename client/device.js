(()=>{
 const app=()=>!!(window.SonaNative||window.SonaPlayback||/; wv\)/.test(navigator.userAgent));
 const button=(action,title)=>'<button type="button" class="setting" data-device="'+action+'">'+title+'</button>';
 const login='<a class="setting accountLink" target="_top" href="/signin-with-chatgpt?return_to=%2F">Sign in with ChatGPT</a>';
 const linkPage='<a class="setting accountLink" target="_top" href="/link-app">Link Android app</a>';
 let googleAvailable=false;
 const googleBrowser='/auth/google';
 const googleLogin=()=>googleAvailable?(app()?button('google','Continue with Google'):'<a class="setting accountLink" target="_top" href="'+googleBrowser+'">Continue with Google</a>'):'<button class="setting" type="button" disabled>Continue with Google <span>Setup pending</span></button>';
 function links(state){
  googleAvailable=!!state.googleAvailable;
  if(state.linked)return button('logout','Sign out of linked Sona app');
  if(state.google)return button('issue','Link Android app')+button('revoke','Sign out all linked apps')+button('logout','Sign out of Sona (Google)');
  if(!state.signedIn)return googleLogin()+(app()?button('start','Sign in with ChatGPT · Link app'):login+linkPage);
  return (state.canIssue===false?linkPage:button('issue','Link Android app'))+button('revoke','Sign out all linked apps')+'<a class="setting accountLink" href="/signout-with-chatgpt?return_to=%2F">Sign out</a>'
 }
 async function post(action,code){
  const r=await fetch('/api/device',{method:'POST',headers:{'content-type':'application/json','x-sona-edit':'1'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({action,code})});
  const data=await r.json();if(!r.ok)throw Error(data.error);return data
 }
 function start(google=false){
  modal(google?'Continue with Google':'Link this app',google?'<p>Open the URL below in Chrome or another system browser. Sign in with Google, then choose Link Android app. Return here and paste your one-time code.</p><label>Browser link<input readonly aria-label="Browser link" value="'+location.origin+googleBrowser+'"></label>'+button('copyGoogle','Copy browser link')+(/SonaExternalAuth\/1/.test(navigator.userAgent)?'<a class="setting accountLink" href="'+googleBrowser+'">Open in system browser</a>':'')+'<label>One-time code<input type="text" name="code" required maxlength="40" autocapitalize="none" autocomplete="off" spellcheck="false"></label><p id="linkError" role="alert"></p>':'<p>Open this browser link in Chrome, sign in, and generate a code. Then return here. Use only a code you generated yourself.</p><label>Browser link<input readonly aria-label="Browser link" value="'+location.origin+'/link-app"></label>'+button('copyGoogle','Copy browser link')+'<label>One-time code<input type="text" name="code" required maxlength="40" autocapitalize="none" autocomplete="off" spellcheck="false"></label><p id="linkError" role="alert"></p>','Link this app',async f=>{
   try{await post('redeem',f.get('code'));localStorage.removeItem('sonaSync2');location.replace('/?linked=1')}catch(e){$('#linkError').textContent=e.message}
   return false
  })
 }
 async function handle(a){
  if(a==='start')return start();
  if(a==='refresh')return refresh();
  if(a==='google')return start(true);
  if(a==='copyGoogle'){const input=$('#dialog input[aria-label="Browser link"]');input.select();try{await navigator.clipboard.writeText(input.value);toast('Link copied. Open it in Chrome.')}catch{toast('Long press the link and copy it.')}return}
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
   if(!confirm('Sign out '+(a==='logout'?'of Sona on this device':'all linked apps')+'? Local library data stays on each device.'))return;
   await post(a);if(a==='logout'){localStorage.removeItem('sonaSync2');location.replace('/')}else toast('Linked app access revoked.')
  }
 }
 document.addEventListener('click',e=>{
  const a=e.target.closest('[data-device]')?.dataset.device;
  if(a)handle(a).catch(e=>alert(e.message));
  else if(app()&&e.target.closest('a[href^="/signin-with-chatgpt"]')&&!e.target.closest('#dialog')){e.preventDefault();$('#requests')?.close();start()}
 });
 async function refresh(){
  const slot=document.querySelector('#deviceAccountLinks');
  if(!slot)return;
  try{
   const r=await fetch('/api/device',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error();
   const data=await r.json();
   if(slot.isConnected)slot.innerHTML=links(data);
  }catch{if(slot.isConnected)slot.innerHTML='<p role="status">Could not check your sign-in. Reopen Settings or try again.</p>'+button('refresh','Check sign-in again')}
 }
 window.sonaDevice={links,refresh};
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 const q=new URLSearchParams(location.search);
 if(q.has('google')){const result=q.get('google');history.replaceState(null,'','/');
  if(result==='success'){fetch('/api/appearance',{cache:'no-store'}).then(r=>r.json()).then(state=>{if(!state.google)throw Error();modal('Signed in with Google','<p>Your Sona account is ready. Choose how to sync your existing library or link your Android app. Your local music stays on this device.</p>'+button('issue','Link Android app')+pill('plus2','songs','Cloud library','cloud|'))}).catch(()=>toast('Could not confirm sign-in. Open Settings or retry.'))}
  else toast(result==='cancelled'?'Google sign-in cancelled.':result==='expired'?'Sign-in expired or account changed. Try again in your browser.':'Google sign-in failed. Check your connection and try again.');
 }
 if(q.has('linkSona')){location.replace('/link-app?returned=1')}
 if(q.has('linked')){
  history.replaceState(null,'','/');
  fetch('/api/plus',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();modal('App linked','<p>Choose which library to sync. Save a device backup before replacing either copy.</p>'+pill('plus2','songs','Cloud library','cloud|'))}).catch(()=>toast('Could not verify login. Check Settings.'))
 }
})();
