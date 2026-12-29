import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync('client/'+path,'utf8');
test('launcher assets use correct PNG sizes and maskable icon is distinct from favicon',()=>{
 const manifest=JSON.parse(read('manifest.webmanifest')),shell=read('sw.js');
 for(const icon of manifest.icons){
  const png=readFileSync('client/'+icon.src.split('?')[0]);
  const [w,h]=icon.sizes.split('x').map(Number);
  assert.equal(png.readUInt32BE(16),w);assert.equal(png.readUInt32BE(20),h);
  assert.ok(shell.includes(icon.src));
 }
 assert.ok(manifest.icons.some(x=>x.purpose==='maskable'));
 assert.match(read('index.html'),/rel="icon" href="\/art\/sona-favicon.png\?v=54"/);
 assert.match(read('player.js'),/sona-badge.png\?v=54/);
 assert.match(read('app.js'),/brandMark\(32\)/);
 assert.match(read('studio.css'),/sona-mark.png\?v=54/);
 assert.match(read('cards.js'),/badge.src="\/art\/sona-mark.png\?v=54"/);
});
