const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const kind of ['song','lyrics']){
 const messages=[], controls={},save={disabled:false,addEventListener(_,fn){this.click=fn}};
 const row={querySelector:k=>controls[k],prepend:el=>controls['.nativeRow']=el,before(){}};
 const dialog={open:true,querySelector:k=>k==='.cardActions'?row:k==='canvas'?{isConnected:true,toBlob:f=>f({kind})}:null};
 controls['#saveCard']=save;controls['#sendCard']={style:{}};
 const document={querySelector:()=>dialog,createElement:()=>({children:[],setAttribute(){},style:{},appendChild(el){this.children.push(el)}})};
 const SonaNative={postMessage:v=>{messages.push(v);SonaNative.onmessage({data:''})}};
 const context={location:{pathname:"/"},navigator:{},document,SonaNative,window:{SonaNative},setTimeout,clearTimeout,MutationObserver:class{observe(){}},FileReader:class{readAsDataURL(blob){this.result='data:image/png;base64,'+blob.kind;this.onload()}}};
 context.window.top=context.window;vm.runInNewContext(fs.readFileSync('app/src/main/assets/social.js','utf8'),context);
 for(const b of controls['.nativeRow'].children)b.onclick();
 save.click({preventDefault(){},stopImmediatePropagation(){}});
 assert.deepEqual(messages,['instagram','snapchat','share','save'].map(k=>k+'|'+kind));
 save.disabled=true;controls['.nativeRow'].children[0].onclick();assert.equal(messages.length,4);
 console.log(kind+' bridge checks passed');
}
