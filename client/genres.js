globalThis.sonaGenres=(()=>{
 const aliases={
 'Hip-Hop':['hip hop','hiphop','rap','desi hip hop','punjabi hip hop','punjabi rap','hindi rap','indian hip hop','hip hop rap','trap','drill','15'],
 'Pop':['indipop','indian pop','i pop','punjabi pop','hindi pop','dance pop','k pop','13'],
 'Bhangra':['modern bhangra'], 'Folk':['punjabi folk','indian folk','folk music'],
 'R&B':['rnb','r & b','rhythm and blues','contemporary r&b'],
 'Rock':['alternative rock','indie rock','17'], 'Electronic':['edm','electronic dance music','house','techno','trance','electronica'],
 'Dance':['3'],'Jazz':['8'],'Classical':['32'],'Indian classical':['hindustani classical','carnatic'],
 'Soundtrack':['film soundtrack','bollywood soundtrack','film score','24'],'Bollywood':[],'Alternative':['alternative music'],
 'Ghazal':['ghazals'],'Qawwali':[],'Devotional':['bhajan','kirtan'],'Reggae':[],'Metal':['heavy metal'],'Blues':['0'],'Country':['2'],'Soul':[],'Indie pop':[]
 };
 const clean=s=>s.normalize('NFKC').toLowerCase().replace(/[-_‐‑–\s]+/g,' ').trim();
 const index=new Map(Object.entries(aliases).flatMap(([k,v])=>[k,...v].map(x=>[clean(x),k])));
 const classify=raw=>[...new Set(String(raw??'').replace(/\((\d+)\)/g,';$1;').split(/[;,|/\0]+/).map(x=>index.get(clean(x))).filter(Boolean))];
 const cache=new Map(),pending=new Map(),prefix='sona.genre.1.';
 let busy=false,storageFailed=false;
 function read(t){
  const tag=String(t.genre??''),source=t.shared?'catalogue':'local metadata';
  let r=cache.get(t.id);
  if(!r)try{r=JSON.parse(localStorage.getItem(prefix+t.id))}catch{}
  if(!r||r.tag!==tag||r.source!==source||!Array.isArray(r.labels)){
   const labels=classify(tag);
   r={tag,source,labels,status:labels.length?'matched':'uncategorized'};
   pending.set(t.id,r);
  }
  cache.set(t.id,r);return r.labels.length?r.labels:(t.shared?t.genreResult?.labels||[]:globalThis.genreMatch?.get(t)?.labels||[])
 }
 function schedule(){
  if(busy||!pending.size)return;
  busy=true;
  setTimeout(()=>{
   for(const [id,r] of [...pending].slice(0,24)){
    try{localStorage.setItem(prefix+id,JSON.stringify(r));pending.delete(id);storageFailed=false}
    catch{storageFailed=true;break}
   }
   busy=false;if(!storageFailed)schedule()
  },60)
 }
 let generation=0;
 function scan(tracks){
  globalThis.genreMatch?.scan(tracks);
  const run=++generation;let i=0;
  function step(){
   if(run!==generation)return;
   for(let end=Math.min(i+32,tracks.length);i<end;i++)read(tracks[i]);
   schedule();if(i<tracks.length)setTimeout(step,40)
  }
  setTimeout(step,50)
 }
 function groups(tracks){
  const all=[...new Map(tracks.map(t=>[t.id,t])).values()],map=new Map([['All Songs',all]]),other=[];
  for(const t of all){
   const labels=read(t);
   if(!labels.length)other.push(t);
   for(const k of labels){if(!map.has(k))map.set(k,[]);map.get(k).push(t)}
  }
  if(other.length)map.set('Uncategorized',other);
  schedule();return map
 }
 function grid(map){
  return '<div class="genreGrid">'+[...map].map(([k,a],i)=>{
   const cover=a.find(t=>t.art)?.art;
   return '<button '+attr('genre',k)+' style="--h:'+([260,336,194,28,232,154,299,4][i%8])+'">'+(cover?'<img loading="lazy" alt="" src="'+esc(cover)+'">':'')+'<b>'+esc(k)+'</b><span>'+count(a.length)+'</span></button>'
  }).join('')+'</div>'
 }
 return {classify,groups,scan,grid}
})();
