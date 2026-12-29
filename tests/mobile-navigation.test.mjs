import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=p=>readFileSync('client/'+p,'utf8');
test('Android safe area is outside the floating navigation; buttons fill and center within it',()=>{
 const insets=file('insets.css'),css=file('mobile.css');
 assert.doesNotMatch(insets,/#tabs\{[^}]*padding-bottom:var\(--safe-bottom\)/);
 assert.match(css,/--foot:calc\(var\(--safe-bottom\) \+ 10px\)/);
 assert.match(css,/#tabs\{width:min\(79%,360px\);padding:3px 5px;align-items:center;justify-content:center;bottom:var\(--foot\);top:auto\}/);
 assert.match(css,/#tabs .navitem\{[^}]*align-self:stretch;[^}]*align-items:center;justify-content:center/);
 assert.match(css,/#tabs .navitem svg\{[^}]*width:clamp\(23px,6.55vw,27px\);height:clamp\(23px,6.55vw,27px\)/)
});
test('mobile CSS new asset revisions are consistent with the service-worker shell',()=>{
 for(const name of ['mobile.css','insets.css']){
  const v=file('index.html').match(new RegExp(name.replace('.','\\.')+'\\?v=([^"]+)'))?.[1];
  assert.ok(v);assert.ok(file('sw.js').includes(name+'?v='+v))
 }
});

test('fixed floating bars and one vertical scroller are not repositioned on page scrolling',()=>{
 const css=file('mobile.css'),js=file('mobile.js');
 assert.match(css,/position:fixed;inset:auto 0 var[(]--foot[)];margin-inline:auto;transform:none/);
 assert.match(css,/overflow-x:hidden;overflow-y:auto;overscroll-behavior:none/);
 assert.doesNotMatch(css,/miniNav|transition:width/);
 assert.doesNotMatch(js,/classList.toggle[(]'miniNav'/);
 assert.match(js,/main.scrollLeft!==0/);
 assert.match(css,/#view .mobileFeed\{width:100%;max-width:100%;margin-inline:0/);
 assert.doesNotMatch(file('insets.js'),/visualViewport.addEventListener|--sona-visible/);
});
test('home keeps one greeting and Made for you, not the duplicate four shortcuts',()=>{
 const app=file('app.js'),plus=file('plus.js');
 const home=app.slice(app.indexOf('function home(){'),app.indexOf('function playlistGrid'));
 assert.match(home,/homeGreeting/);assert.doesNotMatch(home,/plus\?\.buttons/);
 const homePlus=plus.slice(plus.indexOf('function homePlus(){'),plus.indexOf('async function copyTrack'));
 assert.match(homePlus,/Made for you/);assert.doesNotMatch(homePlus,/Good |buttons\(\)/);
});
