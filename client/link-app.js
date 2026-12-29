'use strict';
(()=>{
 const generate=document.querySelector('#generate');if(!generate)return;
 const status=document.querySelector('#status'),result=document.querySelector('#result'),input=document.querySelector('#code'),copy=document.querySelector('#copy');
 let timer;
 const clear=()=>{clearTimeout(timer);input.value='';result.hidden=true};
 generate.onclick=async()=>{
  clear();generate.disabled=true;status.textContent='Checking your account…';
  try{
   const r=await fetch('/api/device',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Sona-Edit':'1'},body:JSON.stringify({action:'issue'})});
   if(r.status===401){status.textContent='Your session expired. Sign in again using the browser.';const a=document.createElement('a');a.className='secondary';a.href='/signin-with-chatgpt?return_to=%2Flink-app%3Freturned%3D1';a.textContent='Sign in again';status.append(a);return}
   const data=await r.json();if(!r.ok||!/^[a-f0-9]{24}$/.test(data.code))throw Error(data.error||'Could not generate a code.');
   input.value=data.code.match(/.{4}/g).join('-');result.hidden=false;status.textContent='Valid for 3 minutes. Switch back to your Android app.';
   timer=setTimeout(()=>{clear();status.textContent='Code expired. Generate another one.'},180000);
  }catch(e){status.textContent=e instanceof TypeError?'Network unavailable. Check your connection and retry.':e.message}
  finally{generate.disabled=false}
 };
 copy.onclick=async()=>{if(!input.value)return;input.select();try{await navigator.clipboard.writeText(input.value);status.textContent='Copied. Switch back to Sona and paste the code.'}catch{status.textContent='Long press the selected code to copy it.'}};
 addEventListener('pagehide',clear);
})();
