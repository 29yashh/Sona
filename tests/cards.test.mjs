import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const {cardLines,activeLine,wrapCard}=vm.runInNewContext(readFileSync('client/cards.js','utf8')+';({cardLines,activeLine,wrapCard})');
test('card preview supports duplicate timestamps, plain text and multilingual lines',()=>{
 const lines=cardLines('[ar:Artist]\n[00:05][00:12]ਹੈਲੋ\n[00:01.20]नमस्ते');
 assert.equal(lines.length,3);
 assert.equal(lines[0].body,'नमस्ते');
 assert.equal(activeLine(lines,5),1);
 assert.equal(activeLine(lines,12.2),2);
 assert.equal(activeLine(lines,1),0);
 assert.equal(cardLines('A\nB')[1].body,'B');
});
test('card layout wraps long lines without dropping text',()=>{
 const rows=wrapCard({measureText:t=>({width:t.length})},'one two\nabcdefgh',4);
 assert.equal(rows.join('|'),'one|two|abcd|efgh')
});
test('story exports keep titles, multilingual lyrics and branding in the central safe region',()=>{
 const paint=vm.runInNewContext(readFileSync('client/cards.js','utf8')+';paintCard');
 const img={naturalWidth:640,naturalHeight:640},song={name:'Sun Lo Na (Raw)',artist:'Suzonn',album:'Sun Lo Na (Raw)'};
 for(const style of [0,1,2])for(const quote of ['','एक नया दिन\nਇੱਕ ਨਵੀਂ ਸਵੇਰ\nAnother morning']){
  const text=[],noop=()=>{};
  const c={createLinearGradient:()=>({addColorStop:noop}),save:noop,restore:noop,beginPath:noop,fill:noop,roundRect:noop,clip:noop,drawImage:noop,fillRect:noop,
   measureText(s){return {width:Array.from(s).length*parseFloat(this.font.split(' ')[1])*.56}},
   fillText(str,x,y){text.push(str);assert.ok(x>=90&&y>=315&&y<=965);assert.ok(x+this.measureText(str).width<=630)}};
  assert.equal(paint({getContext:()=>c},song,img,quote,'#764212',style),true);
  assert.equal(text.filter(t=>t===song.name).length,1);assert.ok(text.includes(song.artist));assert.equal(text.at(-1),'Sona')
 }
});
