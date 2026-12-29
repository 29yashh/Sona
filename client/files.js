'use strict';
// Audio and embedded art live in the local browser database, never on a server.
const files=(()=>{
let db;
function run(method,val){
 return new Promise((resolve,reject)=>{
 if(!db)return reject(Error('No storage'));
 const tx=db.transaction('tracks',method==='getAll'?'readonly':'readwrite');
 const r=tx.objectStore('tracks')[method](val);
 tx.oncomplete=()=>resolve(r.result);tx.onabort=tx.onerror=()=>reject(tx.error||r.error);
 })
}
function materialize(row){return {...row,source:URL.createObjectURL(row.file),art:row.cover?URL.createObjectURL(row.cover):''}}
function init(){
 return new Promise((resolve,reject)=>{
 const r=indexedDB.open('sona',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('tracks',{keyPath:'id'});
 r.onblocked=r.onerror=()=>reject(Error('No storage'));
 r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();resolve(run('getAll').then(rows=>rows.sort((a,b)=>b.date-a.date).map(materialize)))};
 })
}
const dec=(a,c='utf-8')=>new TextDecoder(c).decode(a).replace(/\0/g,'').trim();
const u=(a,i,l=false)=>new DataView(a.buffer,a.byteOffset,a.length).getUint32(i,l);
const syn=(a,i)=>a[i]*2097152+a[i+1]*16384+a[i+2]*128+a[i+3];
const read=async(f,offset,n)=>new Uint8Array(await f.slice(offset,offset+Math.min(n,14000000)).arrayBuffer());
function pic(b){
 const type=b[0]===255&&b[1]===216?'jpeg':b[0]===137&&b[1]===80?'png':dec(b.slice(8,12))==='WEBP'?'webp':'';
 if(type&&b.length<12000000)return new Blob([b],{type:'image/'+type});
}
function id3(d,m){
 const v=d[3],end=Math.min(d.length,10+syn(d,6));
 let i=10;
 if(d[5]&64)i+=v===4?syn(d,i):u(d,i)+4;
 for(let c=0;i+10<end&&c<500;c++){
 const tag=dec(d.subarray(i,i+(v===2?3:4)));
 if(!/^[A-Z0-9]{3,4}$/.test(tag))break;
 const n=v===4?syn(d,i+4):v===2?u(d,i+2)&0xffffff:u(d,i+4);i+=v===2?6:10;
 if(i+n>end||!n)break;
 const b=d.subarray(i,i+n);i+=n;
 const enc=['windows-1252',b[1]===254?'utf-16be':'utf-16le','utf-16be','utf-8'][b[0]];
 const key=({TSRC:'isrc',TPOS:'disc',TLAN:'language',TCOM:'composer',TEXT:'lyricist',TDRC:'date',TYER:'year',TRCK:'track',TRK:'track',TPE2:'albumArtist',TIT2:'name',TT2:'name',TPE1:'artist',TP1:'artist',TALB:'album',TAL:'album',TCON:'genre'})[tag];
 if(key){m[key]=dec(b.subarray(1,2000),enc);continue}
 const past=s=>{if(b[0]===1||b[0]===2){while(s+1<b.length&&(b[s]||b[s+1]))s+=2;return s+2}return b.indexOf(0,s)+1||b.length};
 if((tag==='APIC'||tag==='PIC')&&!m.cover)m.cover=pic(b.subarray(past(tag==='PIC'?5:b.indexOf(0,1)+2)));
 if((tag==='SYLT'||tag==='SLT')&&b[4]===2){
 let start=past(6),out=[]
 while(start<b.length&&out.length<3000){
  const end=past(start)
  if(end+4>b.length)break
  const value=dec(b.subarray(start,end-(b[0]===1||b[0]===2?2:1)),enc),ms=u(b,end)
  if(value)out.push('['+String(Math.floor(ms/60000)).padStart(2,'0')+':'+(ms%60000/1000).toFixed(3).padStart(6,'0')+']'+value)
  start=end+4
 }
 if(out.length)m.lyrics=out.join('\n')
 }
 if(!m.lyrics&&(tag==='USLT'||tag==='ULT'))m.lyrics=dec(b.subarray(past(4),150000),enc);
 }
}
function mp4(d,m,start=0,end=d.length,depth=0){
 if(depth>7)return;
 for(let i=start,c=0;i+8<=end&&c<1000;c++){
 const n=u(d,i),kind=dec(d.subarray(i+4,i+8),'windows-1252');if(n<8||i+n>end)break;
 if(['moov','udta','meta','ilst'].includes(kind))mp4(d,m,i+8+(kind==='meta'?4:0),i+n,depth+1);
 if(kind==='trkn'&&n>=28)m.track=d[i+26]*256+d[i+27];
 const key=({'©day':'date','©wrt':'composer','aART':'albumArtist','©nam':'name','©ART':'artist','©alb':'album','©gen':'genre','©lyr':'lyrics','covr':'cover'})[kind];
 if(key&&n>24){const b=d.subarray(i+24,i+n);m[key]=key==='cover'?pic(b):dec(b.subarray(0,key==='lyrics'?120000:1024))}
 i+=n;
 }
}
function flac(d,m){
 for(let i=4,c=0;i+4<d.length&&c<400;c++){
 const t=d[i],n=u(d,i)&0xffffff,b=d.subarray(i+4,i+4+n);
 if((t&127)===6&&!m.cover){let j=8+u(b,4);j+=20+u(b,j);m.cover=pic(b.subarray(j+4,j+4+u(b,j)))}
 if((t&127)===4){
 let j=4+u(b,0,true),num=u(b,j,true);j+=4;
 for(let x=0;x<Math.min(600,num)&&j+4<=b.length;x++){
 const len=u(b,j,true);j+=4;
 const v=dec(b.subarray(j,j+len));j+=len;
 const k=v.indexOf('='),key=({ISRC:'isrc',BARCODE:'barcode',DATE:'date',LANGUAGE:'language',DISCNUMBER:'disc',COMPOSER:'composer',LYRICIST:'lyricist',TRACKNUMBER:'track',ALBUMARTIST:'albumArtist',TITLE:'name',ARTIST:'artist',ALBUM:'album',GENRE:'genre',LYRICS:'lyrics'})[v.slice(0,k).toUpperCase()];
 if(key)m[key]=v.slice(k+1,k+(key==='lyrics'?120000:1024));
 }}
 if(t&128)break;i+=n+4;
 }
}
async function parse(f,raw=false){
 const m={};
 try{
 const h=await read(f,0,32),type=dec(h.subarray(0,4));
 if(type.startsWith('ID3'))id3(await read(f,0,10+syn(h,6)),m);
 else if(type==='RIFF'&&dec(h.slice(8,12))==='WAVE'){
  for(let i=12,c=0;i+8<=f.size&&c<500;c++){
   const header=await read(f,i,8),n=u(header,4,true),tag=dec(header.slice(0,4));
   if(tag.toLowerCase()==='id3')id3(await read(f,i+8,n),m);
   if(tag==='LIST'){
    const d=await read(f,i+8,n);
    if(dec(d.slice(0,4))==='INFO')for(let j=4;j+8<=d.length;){
     const len=u(d,j+4,true),key=({INAM:'name',IART:'artist',IPRD:'album',ITRK:'track'})[dec(d.slice(j,j+4))];
     if(key)m[key]=dec(d.slice(j+8,j+8+Math.min(len,1024)));
     j+=8+len+(len%2)
    }
   }
   i+=8+n+(n%2)
  }
 }
 else if(type==='fLaC')flac(await read(f,0,14000000),m);
 else if(dec(h.subarray(4,8))==='ftyp'){
 for(let i=0,c=0;i+8<f.size&&c<100;c++){
 const b=await read(f,i,16),n=u(b,0);if(n<8)break;
 if(dec(b.subarray(4,8))==='moov'){mp4(await read(f,i+8,n-8),m);break}i+=n;
 }}
 }catch{}
 if(m.artist&&globalThis.SonaIntelligence?.suspicious(m.artist)){m.reviewCredit=m.artist;delete m.artist}
 if(raw)return m;
 const parts=f.name.replace(/\.[^/.]+$/,'').replace(/_/g,' ').split(/\s+[-–—]\s+/);
 if(parts.length>1){const first=parts.shift();m.artist||=first}
 m.name||=parts.join(' - ')||'Untitled';m.artist||='Unknown artist';m.album||='Unknown album';
 return m
}
async function inspect(f){
 const a=new Audio(),url=URL.createObjectURL(f);
 try{return await new Promise((res,rej)=>{
 const done=()=>{clearTimeout(timer);a.onloadedmetadata=a.onerror=null};
 const timer=setTimeout(()=>{done();rej(Error('Timeout'))},10000);
 a.onloadedmetadata=()=>{done();res(isFinite(a.duration)?a.duration:0)};a.onerror=()=>{done();rej(Error('Unsupported'))};a.preload='metadata';a.src=url
 })}finally{a.removeAttribute('src');a.load();URL.revokeObjectURL(url)}
}
async function add(file,lyrics){
 const duration=await inspect(file),tags=await parse(file);
 const entry={...tags,file,lyrics:lyrics||tags.lyrics||'',id:'u'+crypto.randomUUID(),date:Date.now(),duration};
 try{await run('put',entry)}catch{entry.temporary=true}
 return materialize(entry);
}
async function update(track,changes){
 const {source,art,...data}=track;
 if(!track.temporary)await run('put',{...data,...changes});
 if(changes.cover){if(art)URL.revokeObjectURL(art);track.art=URL.createObjectURL(changes.cover)}
 Object.assign(track,changes);
}
async function remove(track){
 if(!track.temporary)await run('delete',track.id);
 if(track.art)URL.revokeObjectURL(track.art);URL.revokeObjectURL(track.source);
}
return {init,add,update,remove,parse}
})();
