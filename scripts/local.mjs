import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function local(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync('drizzle/0000_appearance.sql','utf8'));
 db.exec(readFileSync('drizzle/0001_music.sql','utf8'));
 const objects=new Map();
 return {
  DB:{prepare(sql){
   const stmt=db.prepare(sql);
   return {bind(...params){return {all:()=>({results:stmt.all(...params)}),first:()=>stmt.get(...params),run:()=>({meta:stmt.run(...params)})}}}
  }},
  BUCKET:{get:async(k,o)=>{const data=objects.get(k),r=o?.range;return data?new Response(r?data.slice(r.offset,r.offset+r.length):data):null},put:async(k,v)=>objects.set(k,v instanceof ReadableStream?await new Response(v).arrayBuffer():v),delete:async k=>objects.delete(k)},
  SONA_ADMIN_EMAIL:'owner@example.invalid'
 }
}
