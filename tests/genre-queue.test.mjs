import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('Music cards, offline status, detail, Play and Shuffle use the same IDs',()=>{
 const app=readFileSync('client/app.js','utf8');
 const ctx=vm.createContext({setTimeout:()=>{},shared:[{id:'a',genre:'Rock;Pop'},{id:'b',genre:'Pop'}],local:[{id:'c',genre:'Rock'}],page:'shared',detail:'',songs:()=>[],videoStrip:()=>'',count:String,esc:String,attr:(a,v)=>a+'-'+v,$:()=>({hidden:true}),pill:a=>a,lengthText:a=>a.length,row:t=>t.id,ids:a=>a.map(t=>t.id),player:{start:(...args)=>ctx.result=args},get:()=>{},list:()=>{},visible:[],context:'',go:(page,id)=>ctx.detail=id});
 const run=s=>vm.runInContext(s,ctx);
 run(readFileSync('client/genres.js','utf8')+app.slice(app.indexOf('let musicStatus='),app.indexOf('function render()'))+app.slice(app.indexOf('function onClick('),app.indexOf("case 'prev':",app.indexOf('function onClick(')))+'}}');
 assert.match(run("musicStatus='error';collection()"),/Retrying.*genre-All Songs.*genre-Rock/);
 const click=(act,val='')=>run('onClick({target:{closest:()=>({dataset:'+JSON.stringify({act,val})+'})}})');
 click('genre','Rock');assert.match(run("musicStatus='ready';collection()"),/ac<\/div>/);
 for(const action of ['all','random']){click(action);assert.equal(ctx.result[0].join(),'a,c');assert.equal(ctx.result[3],action==='random')}
});
