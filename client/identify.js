'use strict';
window.sonaIdentify=(()=>{
 const clean=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
 function rank(rows,title,seconds){
  const unique=new Map();
  for(const x of rows){
   const artist=x.artistName?.trim(),album=(x.collectionName||x.albumName||'').trim();
   if(!artist||!clean(title)||clean(x.trackName)!==clean(title)||artist.length>140)continue;
   const length=Number(x.trackTimeMillis/1000||x.duration);
   const diff=length&&seconds?Math.abs(length-seconds):Infinity;
   if(Number.isFinite(diff)&&diff>15)continue;
   const id=clean(artist)+'|'+clean(album);
   if(!unique.has(id)||unique.get(id).diff>diff)unique.set(id,{artist,album:/\s+-\s+single$/i.test(album)?'':album,track:x.trackNumber||0,diff,source:x})
  }
  const matches=[...unique.values()].sort((a,b)=>a.diff-b.diff);
  const best=matches[0];
  const confident=!!best&&best.diff<=3&&matches.every(x=>x.diff>8||clean(x.artist)===clean(best.artist));
  return {matches,confident}
 }
 const next={};
 async function query(host,url){
  const wait=(next[host]||0)-Date.now();
  if(wait>0)await new Promise(ok=>setTimeout(ok,wait));
  next[host]=Date.now()+(host==='apple'?3100:1000);
  const res=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(8500)});
  if(!res.ok)throw Error('Search unavailable');
  return res.json()
 }
 async function search(title,seconds,artist=""){
  const filter=rows=>artist?rows.filter(x=>credited(x.artistName||"",artist)):rows;
  if(!clean(title)||/^(audio|track|recording|unknown|untitled|song)?\d+$/i.test(clean(title)))return {matches:[],confident:false};
  let rows=[],ok=false;
  try{
   const data=await query('apple','https://itunes.apple.com/search?'+new URLSearchParams({term:artist?title+" "+artist:title,entity:'song',country:'in',limit:'35'}));
   rows=filter(data.results||[]);ok=true
  }catch{}
  let result=rank(rows,title,seconds);
  if(!result.confident){
   try{
    const data=await query('lyrics','https://lrclib.net/api/search?'+new URLSearchParams({track_name:title}));
    if(Array.isArray(data)){result=rank([...rows,...filter(data)],title,seconds);ok=true}
   }catch{}
  }
  if(!ok)throw Error('Online search unavailable. Retry or enter the artist.');
  return result
 }
 function credited(value,artist){
  return clean(value)===clean(artist)||value.split(/[,;/]|\s+(?:&|x|feat(?:uring)?\.?|ft\.?)\s+/i).some(x=>clean(x)===clean(artist))
 }
 async function releaseFor(artist,title,tags,seconds,folder=''){
  const raw=String(tags.album||'').trim();
  const conflict=!!(tags.artist||tags.albumArtist)&&![tags.artist,tags.albumArtist].some(v=>v&&credited(v,artist));
  const single=x=>/^(?:singles?)$|\s*[-–—]\s*single$/i.test(x);
  const unknown=x=>!x||/^(unknown( album)?|untitled|various artists|music|downloads?|n\/a)$/i.test(x);
  const tagged=!unknown(raw)&&(single(raw)||clean(raw)!==clean(title)||Number(tags.track)>1);
  if(tagged)return {album:single(raw)?'':raw,safe:!conflict,note:conflict?'Check the artist in the file tags':''};
  let matches=[],failed=false;
  try{matches=(await search(title,await seconds(),artist)).matches}catch{failed=true}
  const best=matches[0],near=matches.filter(m=>m.diff<=8);
  const release=m=>m.source.collectionName||m.source.albumName||'';
  const sure=best&&best.diff<=3&&!unknown(release(best))&&near.every(m=>clean(m.album)===clean(best.album))
   &&(single(release(best))||clean(best.album)!==clean(title)||best.source.trackCount>1);
  const hint=!unknown(folder)&&clean(folder)!==clean(artist)?folder:'';
  const album=best&&!unknown(release(best))?best.album:single(hint)?'':hint;
  const safe=!!sure&&!conflict;
  return {album,safe,matches,trackNo:best?.track,genre:best?.source.primaryGenreName,
   note:safe?'':conflict?'Check the artist in the file tags':failed?'Offline · verify album or confirm single':near.length>1?'Multiple releases · choose recording':'Verify album or confirm single'}
 }
 return {rank,search,releaseFor}
})();
