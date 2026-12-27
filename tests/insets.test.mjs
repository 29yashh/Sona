import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('reserve extra space only in Sona WebView without native inset support',()=>{
 const js=readFileSync('client/insets.js','utf8');
 for(const [window,expected] of [[{},false],[{SonaNative:{postMessage(){}}},true],[{SonaNative:{handlesInsets:true}},false]]){
  const attrs=new Map();
  vm.runInNewContext(js,{window,document:{documentElement:{setAttribute:(k,v)=>attrs.set(k,v)}}});
  assert.equal(attrs.has('data-sona-edge'),expected)
 }
});
