import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync('client/tones.js','utf8');
test('cover hue ignores borders, greys and transparent pixels',()=>{
 const tone=vm.runInNewContext(src+';songTone');
 assert.equal(tone('a',Uint8Array.from([0,0,0,255,255,255,255,255,0,0,255,0,170,0,0,255]))[0],0);
 assert.equal(tone('a',Uint8Array.from([0,0,255,255]))[0],240);
 assert.equal(tone('a')[0],tone('a',Uint8Array.from([100,100,100,255]))[0]);
 assert.notEqual(tone('a')[0],tone('b')[0]);
});
test('late cover load cannot change the next track or empty player',()=>{
 const props={};
 let img={src:'one',naturalWidth:100},active;
 const document={documentElement:{toggleAttribute:(_,v)=>active=v,style:{setProperty:(k,v)=>props[k]=v}},querySelector:()=>img,
 createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:Uint8Array.from([0,255,0,255])})})})};
 const tint=vm.runInNewContext(src+';tintPlayer',{document});
 tint({id:'one'});
 const delayed=img.onload;
 img={src:'two',complete:true,naturalWidth:32};
 tint({id:'two'});
 assert.match(props['--song-tone'],/^hsl\(120 /);
 img=null;tint({id:'three'});
 const fallback=props['--song-tone'];
 delayed();
 assert.equal(props['--song-tone'],fallback);
 tint(null);assert.equal(active,false);
});
