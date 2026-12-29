const plain=v=>String(v||'').replace(/<[^>]*>/g,'').slice(0,500);
export async function commonsPortrait(qid,fetcher=fetch){
 if(!/^Q[1-9][0-9]{0,10}$/.test(qid))throw Error('Enter a Wikidata entity ID such as Q123.');
 async function load(url){const r=await fetcher(url,{redirect:'error',headers:{'User-Agent':'SonaMusic/1.0 (artist artwork; Wikimedia Commons)'},signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error('Artwork provider unavailable. Try later.');const text=await r.text();if(text.length>1500000)throw Error('Provider response too large.');return JSON.parse(text)}
 const data=await load('https://www.wikidata.org/wiki/Special:EntityData/'+qid+'.json');
 const e=data.entities?.[qid],claims=e?.claims?.P18||[],claim=claims.find(x=>x.rank==='preferred')||claims.find(x=>x.rank!=='deprecated');
 const file=claim?.mainsnak?.datavalue?.value;if(typeof file!=='string')throw Error('No verified portrait on this entity. Keep a custom photo or placeholder.');
 const info=await load('https://commons.wikimedia.org/w/api.php?'+new URLSearchParams({action:'query',format:'json',prop:'imageinfo',titles:'File:'+file,iiprop:'url|extmetadata',iiurlwidth:'600'}));
 const image=Object.values(info.query?.pages||{})[0]?.imageinfo?.[0],meta=image?.extmetadata||{},license=plain(meta.LicenseShortName?.value),url=image?.thumburl||image?.url;
 if(!/^(CC BY(?:-SA)? [\d.]+|CC0(?: [\d.]+)?|Public domain)$/i.test(license)||meta.NonFree?.value==='true')throw Error('No supported image licence. Use an approved custom portrait.');
 const u=new URL(url);if(u.protocol!=='https:'||u.hostname!=='upload.wikimedia.org')throw Error('Invalid artwork URL.');
 const source=new URL(image.descriptionurl);if(source.protocol!=='https:'||source.hostname!=='commons.wikimedia.org')throw Error('Invalid artwork source.');
 return {portrait:u.href,source:source.href,credit:plain(meta.Artist?.value)||'See source for creator credit',license,entityLabel:e.labels?.en?.value||qid};
}
export async function artworkApi({req,env,q,rows,fail,json}){
 if(req.method==='GET')return json({items:await rows("SELECT m.id,m.name,m.cover,m.banner,a.qid,a.portrait,a.source,a.credit,a.license,a.locked,a.checked,a.error FROM music m LEFT JOIN artist_artwork a ON a.artist=m.id WHERE m.kind='artist' AND m.trashed=0 ORDER BY m.name LIMIT 2000")});
 if(req.method!=='POST')fail('Invalid method.',405);
 const b=await req.json();if(typeof b.id!=='string'||!await q("SELECT id FROM music WHERE id=? AND kind='artist' AND trashed=0",b.id).first())fail('Choose an artist.');
 const old=await q('SELECT * FROM artist_artwork WHERE artist=?',b.id).first();
 if(b.action==='map'){
 if(!/^Q[1-9][0-9]{0,10}$/.test(b.qid)||b.verified!==true)fail('Confirm this entity is the actual recording artist.');
 await q('INSERT INTO artist_artwork(artist,qid) VALUES(?,?) ON CONFLICT(artist) DO UPDATE SET qid=excluded.qid,portrait=\'\',source=\'\',credit=\'\',license=\'\',checked=0,error=\'\'',b.id,b.qid).run();return json({ok:true})
 }
 if(!old)fail('Map a verified artist entity first.');
 if(b.action==='lock'){await q('UPDATE artist_artwork SET locked=? WHERE artist=?',Number(b.locked!==false),b.id).run();return json({ok:true})}
 if(b.action!=='sync')fail('Invalid action.');
 if(old.locked)return json({ok:true,locked:true});
 if(old.checked>Math.floor(Date.now()/1000)-3600)return json({ok:true,cached:true,error:old.error});
 await q('UPDATE artist_artwork SET checked=unixepoch() WHERE artist=?',b.id).run();
 try{
 const result=await commonsPortrait(old.qid);
 await q('UPDATE artist_artwork SET portrait=?,source=?,credit=?,license=?,error=\'\' WHERE artist=? AND qid=? AND locked=0',result.portrait,result.source,result.credit,result.license,b.id,old.qid).run();return json({ok:true,...result})
 }catch(e){await q('UPDATE artist_artwork SET error=? WHERE artist=?',e.message.slice(0,250),b.id).run();return json({error:e.message},502)}
}
