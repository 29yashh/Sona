'use strict';
(()=>{
const root=document.documentElement,dlg=document.querySelector('#appearance'),q=sel=>dlg.querySelector(sel),qa=sel=>[...dlg.querySelectorAll(sel)];
const dark=matchMedia('(prefers-color-scheme: dark)'),phone=matchMedia('(max-width:760px)');
const brush='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20c1.8 0 2.7-2 1.5-3.4-1.1-1.5-.3-3.5 1.6-3.5H18a4 4 0 0 0 4-4C22 6 17.2 2 12 2Z"/><g fill="currentColor" stroke="none"><circle cx="6.4" cy="12" r="1.45"/><circle cx="9.2" cy="7.4" r="1.45"/><circle cx="14.4" cy="6.8" r="1.45"/><circle cx="18" cy="10.5" r="1.45"/></g></svg>';
document.querySelector('#paint').innerHTML=brush;
const palettes={
 midnight:{name:'Midnight Black',mode:'dark',bg:'#101012',surface:'#161618',fg:'#fafafc',button:'#fa3659',accent:'#ff526e'},
 white:{name:'Minimal White',mode:'light',bg:'#fcfcfd',surface:'#f2f2f6',fg:'#17171a',button:'#df2149',accent:'#c91940'},
 amoled:{name:'AMOLED',mode:'dark',bg:'#000000',surface:'#000000',fg:'#ffffff',button:'#a590ff',accent:'#bcaaff'},
 cream:{name:'Warm Cream',mode:'light',bg:'#fbf5e8',surface:'#f0e6d3',fg:'#3c2a22',button:'#ac4629',accent:'#9c381a'}
};
const fonts={inter:['Inter','Inter, system-ui, sans-serif'],system:['System','system-ui, sans-serif'],manrope:['Manrope','Manrope, sans-serif'],lora:['Lora','Lora, Georgia, serif'],mono:['Monospace','ui-monospace, monospace']};
const fields={bg:'Background',surface:'Sidebar & panels',fg:'Text',button:'Buttons',accent:'Accents'};
const factory=()=>({mode:'dark',dark:'midnight',light:'white',colors:{dark:{},light:{}},size:16,font:'inter',radius:12,spacing:100,sidebar:'left',cards:'grid',bar:'classic',mobileBars:'standard',mobileNav:'label',image:'',opacity:35,blur:3});
const initial=()=>({revision:0,theme:null,saved:[]});
let state={admin:false,signedIn:false,personal:initial(),site:initial()},status='pending',scope='personal',draft,record,follow=true,saving=false,dirty=false,loadTask,imageJob=0,confirmScope='',wasOpen=false;
const staged=new Map(),clone=x=>JSON.parse(JSON.stringify(x));
function applied(){
 if(state.personal.theme)return state.personal.theme;
 if(state.site.theme)return state.site.theme;
 const def=factory();
 if(state.admin&&!state.site.revision&&!state.personal.revision&&p.theme==='light')def.mode='light';
 return def
}
const mode=t=>t.mode==='system'?(dark.matches?'dark':'light'):t.mode;
const colors=t=>({...palettes[t[mode(t)]],...t.colors[mode(t)]});
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const hex=a=>'#'+a.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
function blend(a,b,x){const v=rgb(b);return hex(rgb(a).map((c,i)=>c+(v[i]-c)*x))}
function lum(h){
 const c=rgb(h).map(n=>n/255).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));
 return c[0]*.2126+c[1]*.7152+c[2]*.0722
}
function contrast(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
const ink=b=>contrast(b,'#ffffff')>=4.5?'#ffffff':'#090909';
const muted=(bg,fg)=>{for(let i=.62;i<1;i+=.04){const m=blend(bg,fg,i);if(contrast(m,bg)>=4.55)return m}return fg};
function owned(id,record){return record.theme?.image===id||record.saved.some(s=>s.theme.image===id)}
function imageURL(id){
 if(!id)return '';
 if(['night','deep','dawn'].includes(id))return 'art/'+id+'.webp';
 if(staged.has(id))return staged.get(id).url;
 return '/api/appearance/'+(owned(id,state.personal)?'personal':'site')+'/'+id
}
function apply(t){
 const c=colors(t),m=mode(t),isBlack=c.bg==='#000000'&&c.surface==='#000000';
 const wall=imageURL(t.image);
 root.dataset.theme=m;root.dataset.side=t.sidebar;root.dataset.cards=t.cards;root.dataset.bar=t.bar;root.dataset.mobileBars=t.mobileBars||'standard';root.dataset.mobileNav=t.mobileNav||'label';root.dataset.wall=wall?'yes':'no';
 const style={
 bg:c.bg,side:c.surface,fg:c.fg,soft:blend(c.surface,c.fg,.84),sub:muted(c.bg,c.fg),button:c.button,accent:c.accent,
 surface:isBlack?'#080808':blend(c.surface,c.fg,.047),field:blend(c.surface,c.fg,.075),dock:(isBlack?'#000000':blend(c.surface,c.fg,.017))+'f7',
 line:c.fg+'18',hover:c.fg+'0d',tint:c.accent+'20','button-ink':ink(c.button),'accent-ink':ink(c.accent),
 'typeface':fonts[t.font][1],'type-size':t.size+'px',radius:t.radius+'px',scale:t.spacing/100,
 wallpaper:wall?'url("'+wall+'")':'none','wall-blur':t.blur+'px','wall-opacity':t.opacity/100,
 'pill-radius':t.radius*2+'px','mini-radius':t.radius*.55+'px'
 };
 for(const [k,v] of Object.entries(style))root.style.setProperty('--'+k,v);
 document.querySelector('meta[name=theme-color]').content=c.bg;
 if(dlg.open&&draft){
  const mini=q('.mini');if(mini){mini.dataset.layout=t.cards;mini.dataset.nav=t.sidebar;mini.dataset.bar=t.bar}
  const warn=[];
  for(const [label,a,b] of [['Text on background',c.fg,c.bg],['Text on panels',c.fg,c.surface],['Accent on background',c.accent,c.bg],['Accent on sidebar',c.accent,c.surface],['Button text',ink(c.button),c.button]]){
   const r=contrast(a,b);if(r<4.5)warn.push(label+' ('+r.toFixed(2)+':1)')
  }
  const notice=q('#contrast');
  if(notice){notice.classList.toggle('bad',!!warn.length);
   notice.textContent=warn.length?'Low contrast. '+warn.join(', ')+'. Aim for 4.5:1 or higher.':'Text contrast '+contrast(c.fg,c.bg).toFixed(2)+':1 · Button contrast '+contrast(ink(c.button),c.button).toFixed(2)+':1';
   if(t.image&&t.opacity>0)notice.textContent+=' Check text over the image separately.'
  }
  const image=q('#wallThumb');if(image){image.hidden=!wall;image.style.backgroundImage=style.wallpaper}
 }
}
function fromServer(){
 status='pending';
 return fetch('/api/appearance',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000)}).then(async r=>{
 if(!r.ok)throw Error();const data=await r.json();if(!data.personal||!data.site)throw Error();
 state=data;status='ok';document.querySelector('#paint').hidden=!canEdit()
 }).catch(()=>{status='error'}).finally(()=>{
 if(!dlg.open)apply(applied());
 else if(!dirty)begin(scope);
 else{const target=q('#serverNote');if(target)target.textContent='Reopen the editor to load your account settings.'}
 })
}
function begin(which){
 scope=which==='site'&&state.admin?'site':'personal';record=clone(state[scope]);
 follow=!record.theme;
 draft=clone(record.theme||(scope==='personal'?applied():factory()));
 dirty=false;confirmScope='';imageJob++;resetStaged();draw()
}
function resetStaged(){for(const item of staged.values())URL.revokeObjectURL(item.url);staged.clear()}
function close(){
 if(saving)return;
 imageJob++;dlg.close();dlg.innerHTML='';dlg.classList.remove('showcase');draft=null;dirty=false;
 resetStaged();apply(applied());
}
function canEdit(){return status==='ok'&&state.admin===true}
function open(){
 if(!canEdit())return;
 if(dlg.open)return;
 dlg.showModal();begin('personal');q('#looktitle')?.focus({preventScroll:true})
}
const button=(a,t,v='',cls='',more='')=>`<button type="button" data-op="${a}" data-value="${esc(v)}" class="${cls}" ${more}>${t}</button>`;
const group=(name,title,options)=>`<fieldset><legend>${title}</legend><div class="segments">${Object.entries(options).map(([v,t])=>button('choice',t,v,'','data-key="'+name+'" aria-pressed="'+((draft[name]??factory()[name])===v)+'"')).join('')}</div></fieldset>`;
const slider=(key,caption,min,max,step=1,unit='px')=>`<label class="tSlider"><span>${caption}</span><output>${draft[key]}${unit}</output><input type="range" data-k="${key}" data-unit="${unit}" aria-label="${caption}" min="${min}" max="${max}" step="${step}" value="${draft[key]}" style="--pct:${(draft[key]-min)*100/(max-min)}%"></label>`;
function dots(c){return `<span class="swatch" aria-hidden="true">${[c.bg,c.fg,c.button,c.accent].map(x=>`<i style="background:${x}"></i>`).join('')}</span>`}
function smallPreview(){
 if(phone.matches)return `<div class="mini miniPhone" aria-hidden="true"><div class="miniPhoneTop"><b>${brandMark(14)} Sona</b>${icon('recent',13)}${icon('settings',13)}</div><div class="miniPhoneContent"><b>Good evening, Listener</b><div class="miniMoods"><span>Feel good</span><span>Romance</span><span>Relax</span></div><div class="miniCover"><img src="art/night-sm.webp" alt=""><b>Discover music</b></div><div class="sampleCards">${['dawn-sm','deep-sm','night-sm'].map(v=>'<div><img src="art/'+v+'.webp" alt=""></div>').join('')}</div></div><div class="miniFloatPlayer"><img src="art/night-sm.webp" alt=""><b>Now playing</b>${icon('prev',11)}${icon('play',13)}${icon('next',11)}</div><div class="miniFloatNav"><b>${icon('home',14)}<span>Home</span></b>${icon('songs',14)}${icon('search',14)}${icon('playlists',14)}${icon('more',14)}</div></div>`;
 return `<div class="mini" aria-hidden="true"><div class="previewSide">${brandMark(16)}<i></i><i></i><i></i></div><div class="previewMain"><div><b>Home</b><span>+ Import</span></div><div class="sampleCards">${['night-sm','dawn-sm','deep-sm'].map((v,i)=>`<div><img alt="" src="art/${v}.webp"><b>${['Songs','Albums','Artists'][i]}</b></div>`).join('')}</div></div><div class="previewBar">${icon('prev',11)}${icon('play',13)}${icon('next',11)}<i></i></div></div>`
}
function draw(keep=false){
 const prev=keep?q('.editScroll')?.scrollTop||0:0;
 const m=mode(draft),c=colors(draft),mine=scope==='personal',using=s=>JSON.stringify(s.theme)===JSON.stringify(draft);
 const server=status==='error'?'Cannot reach your account. You can preview changes and retry.':status==='pending'?'Connecting to your account…':!state.signedIn?'Keep your settings with ChatGPT.':'';
 const themeName=keep?q('#themeName')?.value||'':'';
 dlg.innerHTML=`<div class="editor"><header class="editHead"><h2 id="looktitle" tabindex="-1">${brush} Appearance</h2>${button('cancel',icon('x',21),'','editorIcon','aria-label="Close and discard changes"')}</header>
 ${state.admin?`<div class="segments scopes" role="group" aria-label="Editing scope">${button('scope','Personal','personal','','aria-pressed="'+mine+'"')+button('scope','Site defaults','site','','aria-pressed="'+!mine+'"')}</div>`:''}
 <div class="previewWrap">${smallPreview()}<div class="previewInfo"><strong>Live preview</strong>${button('preview','Full preview')}</div></div>
 <div class="editScroll">
 <div class="scopeHint" id="scopeHint">${mine&&!state.signedIn&&status==='ok'?'Preview any look here. Sign in to keep personal themes across devices.':mine?(follow?'Using the site default. Changes apply only to your account.':'Only you see these changes on your account.'):'Owner only. Changes apply to everyone using site defaults. Personal themes stay unchanged.'}</div>
 <div id="serverNote" role="status">${esc(server)}${status==='error'?button('retry','Retry'):status==='ok'&&!state.signedIn?'<a href="/signin-with-chatgpt?return_to=%2F%3Fappearance%3D1" target="_top">Sign in</a>':''}</div>
 <section>${group('mode','Theme mode',{light:'Light',dark:'Dark',system:'System'})}
 <div class="subhead">Presets</div><div class="presets">${Object.entries(palettes).map(([key,col])=>button('preset',dots(col)+col.name,key,'','aria-pressed="'+(draft[m]===key&&!Object.keys(draft.colors[m]).length)+'"')).join('')}</div>
 <p class="edNote">${draft.mode==='system'?'Following your device. Editing the '+m+' palette.':'Presets change the mode and colors.'}</p></section>
 <section><div class="edRow"><h3>Colors</h3>${button('resetColors','Restore palette')}</div>
 ${Object.entries(fields).map(([key,label])=>`<div class="colorRow"><label for="pick-${key}">${label}</label><input aria-label="${label} hex color" maxlength="7" type="text" class="hex" data-hex="${key}" value="${c[key].toUpperCase()}" spellcheck="false"><input id="pick-${key}" type="color" data-color="${key}" value="${c[key]}"></div>`).join('')}
 <div id="contrast" role="status" aria-live="polite"></div></section>
 <section><h3>Typography & shape</h3><label class="fontPick">Font<select id="fontChoice">${Object.entries(fonts).map(([key,[name]])=>`<option value="${key}" ${key===draft.font?'selected':''}>${name}</option>`).join('')}</select></label>
 ${slider('size','Font size',14,21)+slider('radius','Rounded corners',0,26)+slider('spacing','Spacing',75,130,5,'%')}</section>
 <section><h3>Mobile layout</h3>${group('mobileBars','Floating navigation &amp; player width',{standard:'Standard',wide:'Wide'})+group('mobileNav','Navigation labels',{label:'Active tab label',icons:'Icons only'})}<p class="edNote">Both bars stay fixed and centered. These options apply only on phones.</p></section>
 <section><h3>Desktop layout &amp; song cards</h3>${group('sidebar','Desktop sidebar',{left:'Left',compact:'Icons',right:'Right'})+group('cards','Song cards',{grid:'Grid',small:'Compact',list:'List'})+group('bar','Desktop player bar',{classic:'Classic',compact:'Compact',floating:'Floating'})}</section>
 <section><h3>Background image</h3><div class="wallOpts">${['','night','dawn','deep'].map((key,i)=>button('wall',key?'<img alt="" src="art/'+key+'-sm.webp">':'None',key,'','aria-label="'+['No image','Night drive','Sunrise','Ocean'][i]+'" aria-pressed="'+(draft.image===key)+'"')).join('')}</div>
 <div class="imageControl"><span id="wallThumb" hidden></span><label class="upload">${icon('plus',16)}Choose image<input id="wallFile" type="file" accept="image/jpeg,image/png,image/webp"></label>${draft.image?button('wall','Remove'):''}</div>
 <p class="edNote">JPEG, PNG or WebP up to 15 MB. ${mine?'The image syncs to your account on save.':'The active background will be visible to site visitors.'}</p>
 <fieldset class="imageAdjust" ${!draft.image?'disabled':''}>${slider('opacity','Opacity',0,100,1,'%')+slider('blur','Blur',0,32)}</fieldset></section>
 <section><h3>${mine?'My themes':'Saved site themes'}</h3>
 <div class="themeNames">${record.saved.map((s,i)=>`<div>${button('use',dots(colors(s.theme))+'<span>'+esc(s.name)+'</span>',i,'','aria-pressed="'+using(s)+'"')+button('delete',icon('trash',17),i,'editorIcon','aria-label="Remove '+esc(s.name)+'"')}</div>`).join('')}</div>
 <label for="themeName" class="subhead">Save current look as a theme</label><div class="edRow"><input id="themeName" type="text" value="${esc(themeName)}" placeholder="Theme name" maxlength="44" autocomplete="off">${button('add','Add theme','','addTheme')}</div>
 <p class="edNote">Use Save changes to keep this look and any edits to your saved themes.</p></section>
 </div><footer class="editFoot"><div id="editorMessage" role="status"></div>
 <div class="edRow">${button('reset','Reset to default')+button('cancel','Cancel','','edCancel')+button('save',mine?'Save changes':'Save defaults','','edSave',status!=='ok'||!state.signedIn?'disabled':'')}</div></footer></div>
 ${button('return','Return to editor','','returnEdit')}`;
 q('.editScroll').scrollTop=prev;apply(draft)
}


function setMessage(text){
 const el=q('#editorMessage');if(el)el.textContent=text
}
function changed(){
 dirty=true;follow=false;confirmScope='';setMessage('');
 if(scope==='personal'&&state.signedIn)q('#scopeHint').textContent='Only you see these changes on your account.';
 apply(draft)
}
function redrawFocus(op,key,value){
 draw(true);
 const el=qa('[data-op]').find(b=>b.dataset.op===op&&b.dataset.key===key&&b.dataset.value===value);
 if(el)el.focus({preventScroll:true})
}
function presetPick(key){
 const m=palettes[key].mode;
 draft.mode=m;draft[m]=key;draft.colors[m]={};
}
function setColor(key,value){
 if(!/^#[a-f0-9]{6}$/i.test(value))return;
 draft.colors[mode(draft)][key]=value.toLowerCase();
 const f=q('[data-hex="'+key+'"]');f.removeAttribute('aria-invalid');if(document.activeElement!==f)f.value=value.toUpperCase();
 q('#pick-'+key).value=value;qa('[data-op=preset]').forEach(el=>el.setAttribute('aria-pressed','false'));changed()
}
async function selectFile(file){
 if(!file)return;
 const job=++imageJob;
 if(file.size>15*1024*1024||!['image/jpeg','image/webp','image/png'].includes(file.type)){setMessage('Choose a JPEG, PNG or WebP up to 15 MB.');return}
 setMessage('Preparing image…');q('.edSave').disabled=true;
 try{
 const src=await createImageBitmap(file);
 try{
 const cv=document.createElement('canvas'),ctx=cv.getContext('2d',{alpha:false});
 let width=Math.min(1920,Math.max(src.width,src.height)),blob;
 for(let n=0;n<4;n++){
 const f=width/Math.max(src.width,src.height);
 cv.width=Math.max(1,Math.round(f*src.width));cv.height=Math.max(1,Math.round(f*src.height));ctx.fillStyle=colors(draft).bg;ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(src,0,0,cv.width,cv.height);
 blob=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg',.87-n*.07));
 if(blob&&blob.size<=1200000)break;width*=.8
 }
 if(!blob||blob.size>1200000)throw Error();
 if(job!==imageJob||!dlg.open)return;
 const id=crypto.randomUUID();staged.set(id,{blob,url:URL.createObjectURL(blob)});draft.image=id;
 if(!draft.opacity)draft.opacity=35;
 changed();draw(true);q('#wallFile').focus({preventScroll:true})
 }finally{src.close()}
 }catch{if(job===imageJob)setMessage('Could not read that photo. Try a smaller image.')}
 finally{if(job===imageJob&&dlg.open)q('.edSave').disabled=status!=='ok'||!state.signedIn}
}
async function commit(){
 if(!state.signedIn||saving||status!=='ok')return;
 if(q('[aria-invalid=true]')){q('[aria-invalid=true]').focus();return setMessage('Enter a six-digit hex color.')}
 if(q('#themeName').value.trim()&&!addNamed())return;
 const data={revision:record.revision,theme:follow?null:draft,saved:record.saved};
 const form=new FormData();form.set('appearance',JSON.stringify(data));
 for(const [id,item] of staged)if(owned(id,data))form.set('image-'+id,item.blob,'wall.jpg');
 saving=true;setMessage('Saving…');q('.editor').inert=true;q('.edSave').disabled=true;dlg.setAttribute('aria-busy','true');
 try{
 const r=await fetch('/api/appearance/'+scope,{method:'PUT',credentials:'same-origin',headers:{'X-Sona-Edit':'1'},body:form,signal:AbortSignal.timeout(30000)});
 const result=await r.json();if(!r.ok)throw Error(result.error||'Changes could not be saved.');
 state[scope]=result;saving=false;dlg.removeAttribute('aria-busy');close();
 toast(scope==='personal'?(result.theme?'Appearance saved to your account':'Using site defaults'):(state.personal.theme?'Site defaults saved. Your personal theme is still active.':'Site defaults saved.'))
 }catch(e){
 saving=false;q('.editor').inert=false;q('.edSave').disabled=false;dlg.removeAttribute('aria-busy');
 setMessage(e instanceof TypeError||e instanceof SyntaxError?'Connection failed. Check your connection and retry.':e.message)
 }
}
function addNamed(){
 const name=q('#themeName').value.trim();
 if(!name){q('#themeName').focus();setMessage('Choose a name for this theme.');return false}
 if(record.saved.length>=12){setMessage('You have 12 themes. Remove one to add a new look.');return false}
 if(record.saved.some(s=>s.name.toLowerCase()===name.toLowerCase())){setMessage('You already have a theme with that name.');return false}
 record.saved.push({name,theme:clone(draft)});dirty=true;q('#themeName').value='';draw(true);setMessage('Theme added to your draft. Save changes to keep it.');return true
}
dlg.addEventListener('click',e=>{
 e.stopPropagation();if(saving)return;
 const b=e.target.closest('[data-op]');
 if(!b){if(e.target===dlg&&!dlg.classList.contains('showcase')){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right)close()}return}
 const {op,key,value:v}=b.dataset;
 switch(op){
 case 'preview':dlg.classList.add('showcase');q('.returnEdit').focus();return;
 case 'return':dlg.classList.remove('showcase');q('[data-op=preview]').focus();return;
 case 'retry':status='pending';draw(true);loadTask=fromServer();return;
 case 'scope':
 if(v===scope)return;
 if((dirty||q('#themeName').value.trim())&&confirmScope!==v){confirmScope=v;setMessage('Switch again to discard unsaved changes, or save first.');return}
 begin(v);q('[data-op=scope][aria-pressed=true]')?.focus();return;
 case 'cancel':close();return;
 case 'choice':draft[key]=v;break;
 case 'preset':presetPick(v);break;
 case 'resetColors':draft.colors[mode(draft)]={};break;
 case 'wall':imageJob++;draft.image=v;if(v&&!draft.opacity)draft.opacity=35;break;
 case 'add':addNamed();return;
 case 'delete':record.saved.splice(+v,1);dirty=true;draw(true);setMessage('Theme removed from this draft. Cancel to undo.');q('#themeName').focus({preventScroll:true});return;
 case 'use':draft=clone(record.saved[+v].theme);break;
 case 'reset':
 imageJob++;dirty=true;follow=true;confirmScope='';draft=clone(scope==='personal'&&state.site.theme||factory());q('#themeName').value='';draw(true);
 setMessage(scope==='personal'?'Previewing site defaults. Save to follow future changes.':'Previewing original Sona settings. Save to restore them.');return;
 case 'save':commit();return;
 default:return
 }
 changed();redrawFocus(op,key,v)
});
dlg.addEventListener('input',e=>{
 const el=e.target,{k,color,hex:key}=el.dataset;
 if(k){draft[k]=Number(el.value);el.style.setProperty('--pct',(Number(el.value)-Number(el.min))*100/(el.max-el.min)+'%');el.previousElementSibling.textContent=el.value+el.dataset.unit;changed()}
 if(color)setColor(color,el.value);
 if(key){
 const value=el.value.startsWith('#')?el.value:'#'+el.value;
 if(/^#[a-f0-9]{6}$/i.test(value))setColor(key,value);else{el.setAttribute('aria-invalid','true');setMessage('Use six hex digits, such as #FF4968.')}
 }
});
dlg.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='fontChoice'){draft.font=el.value;changed()}
 if(el.id==='wallFile')selectFile(el.files[0]);
 if(el.dataset.hex&&el.getAttribute('aria-invalid')!=='true')el.value=colors(draft)[el.dataset.hex].toUpperCase()
});
dlg.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='themeName'){e.preventDefault();addNamed()}});
dlg.addEventListener('cancel',e=>{e.preventDefault();if(dlg.classList.contains('showcase'))q('.returnEdit').click();else close()});
dark.addEventListener('change',()=>{const t=dlg.open?draft:applied();if(t?.mode==='system'){if(dlg.open)draw(true);apply(t)}});
phone.addEventListener('change',()=>{if(dlg.open&&!saving)draw(true)});
addEventListener('online',()=>{if(!dlg.open&&status==='error')loadTask=fromServer()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dlg.open&&status!=='pending')loadTask=fromServer()});
function accountLinks(){
 if(status!=='ok')return '';
 if(window.sonaDevice)return window.sonaDevice.links(state);
 return state.signedIn?'<a class="setting accountLink" target="_top" href="/signout-with-chatgpt?return_to=%2F">Sign out<span>'+(state.admin?'Site owner':'Signed in')+'</span></a>':'<a class="setting accountLink" target="_top" href="/signin-with-chatgpt?return_to=%2F">Sign in with ChatGPT</a>'
}
window.sonaAppearance={open,accountLinks,canEdit};
apply(applied());loadTask=fromServer();
if(new URL(location.href).searchParams.get('appearance')==='1'){
 const cleaned=new URL(location.href);cleaned.searchParams.delete('appearance');
 history.replaceState(history.state,'',cleaned);
 loadTask.then(()=>{if(!dlg.open)open()})
}
})();
