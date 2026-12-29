import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function local(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync('drizzle/0000_appearance.sql','utf8'));
 db.exec(readFileSync('drizzle/0001_music.sql','utf8'));
 db.exec(readFileSync('drizzle/0002_admin_accounts.sql','utf8'));
 db.exec(readFileSync('drizzle/0003_music_video.sql','utf8'));
 db.exec(readFileSync('drizzle/0004_shared_lyrics.sql','utf8'));
 db.exec(readFileSync('drizzle/0005_profiles.sql','utf8'));
 db.exec(readFileSync('drizzle/0006_audio_digest.sql','utf8'));
 db.exec(readFileSync('drizzle/0007_track_order.sql','utf8'));
 db.exec(readFileSync('drizzle/0008_studio.sql','utf8'));
 db.exec(readFileSync('drizzle/0009_playlists.sql','utf8'));
 db.exec(readFileSync('drizzle/0010_requests.sql','utf8'));
 db.exec(readFileSync('drizzle/0011_intelligence.sql','utf8'));
 db.exec(readFileSync('drizzle/0012_plus.sql','utf8'));
 db.exec(readFileSync('drizzle/0013_devices.sql','utf8'));
 db.exec(readFileSync('drizzle/0014_lyrics_studio.sql','utf8'));
 db.exec(readFileSync('drizzle/0015_discovery.sql','utf8'));
 db.exec(readFileSync('drizzle/0016_genre_cache.sql','utf8'));
 db.exec(readFileSync('drizzle/0017_genre_results.sql','utf8'));
 db.exec(readFileSync('drizzle/0018_google_login.sql','utf8'));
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
