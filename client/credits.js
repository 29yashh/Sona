'use strict';
const artistKey=name=>name.normalize('NFKC').toLowerCase().replace(/\.(?=\s|\p{L}|$)/gu,'').replace(/\s+/g,'').trim()||name;
function credits(value){
 const parts=value.replace(/\bac\/dc\b/gi,x=>x.replace('/','\uE000'))
  .replace(/\s*\((?:feat(?:uring)?|ft)\.?\s+([^()]+)\)/gi,' / $1')
  .split(/\s*(?:[/;,]|\s+(?:feat(?:uring)?\.?|ft\.?|x|&)\s+)\s*/i)
  .map(n=>n.trim().replaceAll('\uE000','/')).filter(Boolean);
 return [...new Map((parts.length?parts:[value]).map(n=>[artistKey(n),n])).values()]
}
// Each credit record keeps its own ID for safe editing and release assignment.
function artistDirectory(records){
 const byId=new Map(records.map(t=>[t.id,t])),people=new Map(),members=new Map();
 for(const r of records.filter(t=>t.kind==='artist')){
  const names=credits(r.name).slice(0,1);
  members.set(r.id,names.map(name=>{
   const key=artistKey(name);
   if(!people.has(key))people.set(key,{name,key,records:[],tracks:[]});
   const p=people.get(key);
   if(names.length===1){p.name=name;p.records.unshift(r)}else p.records.push(r);
   return p
  }))
 }
 for(const t of records.filter(t=>t.kind==='song')){
  const parent=byId.get(t.parent);
  for(const p of members.get(parent?.kind==='album'?parent.parent:t.parent)||[])p.tracks.push(t)
 }
 return people
}
const SonaIntelligence=(()=>{
 const norm=s=>artistKey(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[\s.'’_-]/g,'');
 const suspicious=s=>!s||/^(?:cast|starring|actor|actress|director|producer|lyrics|lyricist|composer|movie|film|music by|label)\s*[:=-]|^(?:unknown artist|various artists|soundtrack|na|n\/a)$/i.test(s.trim());
 function near(a,b){
  if(a.length<4||Math.abs(a.length-b.length)>1)return false;
  if(a.length>b.length)[a,b]=[b,a];
  let i=0;while(i<a.length&&a[i]===b[i])i++;
  return a.slice(i+Number(a.length===b.length))===b.slice(i+1)||a.slice(i,i+2)===b.slice(i,i+2).split('').reverse().join('')&&a.slice(i+2)===b.slice(i+2)
 }
 function matches(name,q,aliases=[]){
  const key=norm(q);
  return [name,...aliases].some(n=>norm(n).includes(key)||[n,...n.split(/\s+/)].some(v=>near(key,norm(v))))
 }
 return {norm,suspicious,matches,primary:value=>credits(value)[0]}
})();
globalThis.SonaIntelligence=SonaIntelligence;
