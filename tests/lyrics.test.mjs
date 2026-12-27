import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('lookup uses song metadata, caches results, and works offline in memory',async()=>{
 const calls=[],navigator={onLine:true},window={};
 const context={window,navigator,URLSearchParams,AbortSignal,Date,setTimeout,fetch:async(url,opts)=>{
  calls.push({url,opts});return new Response(JSON.stringify({syncedLyrics:'[00:02.00] Test line'}),{status:200})
 }};
 vm.runInNewContext(readFileSync('client/lyrics.js','utf8'),context);
 const s={id:'1',name:'Track',artist:'Artist',album:'Album',duration:123};
 const api=window.sonaLyrics;
 assert.equal(await api.prepare(s),'[00:02.00] Test line');
 navigator.onLine=false;
 assert.equal(await api.prepare(s),'[00:02.00] Test line');
 assert.equal(await api.prepare({...s,id:'2'}),'');
 assert.equal(calls.length,1);
 assert.equal(new URL(calls[0].url).searchParams.get('artist_name'),'Artist');
 assert.equal(new URL(calls[0].url).searchParams.get('duration'),'123')
});
test('manual retry after a miss searches by cleaned title and checks artist',async()=>{
 const window={},calls=[];
 vm.runInNewContext(readFileSync('client/lyrics.js','utf8'),{window,navigator:{onLine:true},URLSearchParams,AbortSignal,Date,setTimeout,fetch:async url=>{
  calls.push(new URL(url));
  if(calls.length<5)return new Response('',{status:404});
  return Response.json(['Other','Karan Aujla, Ikky'].map(artistName=>({artistName,trackName:'I Really Do',duration:192,syncedLyrics:artistName})))
 }});
 const s={name:'I REALLY DO - KARAN AUJLA IKKY Latest Punjabi Songs 2025',artist:'Karan Aujla',duration:193,album:'P-POP Culture'};
 const api=window.sonaLyrics;
 assert.equal(await api.prepare(s),'');
 assert.equal(await api.prepare(s,true),'Karan Aujla, Ikky');
 assert.equal(calls[4].searchParams.get('track_name'),'I REALLY DO');
 assert.equal(calls[4].searchParams.has('album_name'),false);
});
test('network errors differ from missing lyrics',async()=>{
 const window={};
 vm.runInNewContext(readFileSync('client/lyrics.js','utf8'),{window,navigator:{onLine:true},URLSearchParams,AbortSignal,Date,setTimeout,fetch:async()=>{throw Error()}});
 const s={name:'Track',artist:'Singer'};
 await window.sonaLyrics.prepare(s,true);
 assert.match(window.sonaLyrics.error(s),/reach/);
});
test('album numbering and credits are stripped without damaging numeric titles',()=>{
 const window={};
 vm.runInNewContext(readFileSync('client/lyrics.js','utf8'),{window});
 for(const [name,want] of [['1. Brownie','Brownie'],['02. Luxury','Luxury'],['7. G-Star','G-Star'],['7.7 Magnitude (Music Video) Karan Aujla','7.7 Magnitude'],['5-7 - Karan Aujla  Mxrci','5-7'],['Karan Aujla | Ikky - Song (Official Audio)','Song']])
 assert.equal(window.sonaLyrics.title({name,artist:'Karan Aujla'}),want)
});
test('incomplete album metadata falls back to text search and rejects unrelated artists',async()=>{
 const window={},urls=[];
 vm.runInNewContext(readFileSync('client/lyrics.js','utf8'),{window,navigator:{onLine:true},URLSearchParams,AbortSignal,Date,setTimeout,fetch:async u=>{
  urls.push(u);
  if(urls.length===1)return new Response('',{status:400});
  if(urls.length===2)return Response.json([]);
  return Response.json(['Other','Cheema Y, Producer'].map(artistName=>({artistName,trackName:'Brownie',duration:120,syncedLyrics:artistName})))
 }});
 assert.equal(await window.sonaLyrics.prepare({name:'1. Brownie',artist:'Cheema Y',duration:122}),'Cheema Y, Producer');
 assert.equal(new URL(urls[2]).searchParams.get('q'),'Brownie Cheema Y')
});
