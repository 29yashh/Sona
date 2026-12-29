import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../worker/index.js';
import {local} from '../scripts/local.mjs';
import {readFileSync} from 'node:fs';
const env=local();
const call=(path,body,user='owner')=>app.fetch(new Request('https://local.invalid'+path,{method:body?'POST':'GET',headers:{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.invalid','x-sona-edit':'1','origin':'https://local.invalid','content-type':'application/json'},body:body?JSON.stringify(body):undefined}),env);
test('owner can save revised homepage sections and controls while retaining legacy settings',async()=>{
 const old={hero:{title:'Custom title',label:'Collection',background:'deep',hidden:['label','banner']},sections:[],announcement:'Welcome',maintenance:false,revision:''};
 const first=await call('/api/studio/settings',old);assert.equal(first.status,200);
 const previous=await first.json();
 const id=crypto.randomUUID();
 const settings={...previous,hero:{...previous.hero,hidden:['label','banner','greeting','moods','personalized','madeForYou','curated','invalid'],order:['recent','madeForYou','recent','unknown'],autoplay:false,carouselSeconds:8},sections:[{title:'Pinned',type:'songs',ids:[id]}]};
 const saved=await call('/api/studio/settings',settings);assert.equal(saved.status,200);
 const result=await saved.json();
 assert.equal(result.hero.title,'Custom title');assert.equal(result.hero.background,'deep');assert.equal(result.announcement,'Welcome');
 assert.equal(result.hero.autoplay,false);assert.equal(result.hero.carouselSeconds,8);
 assert.deepEqual(result.hero.order,['recent','madeForYou','curated','videos','featured','added','picks','playlists']);
 assert.ok(result.hero.hidden.includes('personalized'));assert.ok(!result.hero.hidden.includes('invalid'));
 assert.deepEqual(result.sections,settings.sections);
 const publicView=await (await call('/api/music',null,'listener')).json();
 assert.deepEqual(publicView.studio.hero,result.hero);
 assert.equal((await call('/api/studio/settings',settings)).status,409);
 assert.equal((await call('/api/studio/settings',{...result},'listener')).status,403);
});
test('website settings are used by the actual player and editor rather than legacy banner',()=>{
 const read=k=>readFileSync('client/'+k,'utf8');
 const home=read('app.js').split('function home(){')[1].split('function playlistGrid')[0];
 assert.match(home,/showHome\('greeting'\)/);assert.match(home,/studioHome\.hero\.order/);assert.match(home,/order\.filter/);
 const mobile=read('mobile.js'),desktop=read('discovery.js');
 for(const script of [mobile,desktop]){
  assert.match(script,/showHome\('banner'\)/);assert.match(script,/showHome\('personalized'\)/);
  assert.match(script,/studioHome\.hero\?\.autoplay!==false/);assert.match(script,/studioHome\.hero\?\.carouselSeconds/);
 }
 assert.match(mobile,/showHome\('moods'\)/);
 assert.doesNotMatch(read('manage.html'),/id="heroName"|id="heroBg"|id="heroLabel"/);
 assert.match(read('studio.js'),/data-move-home/);
});
