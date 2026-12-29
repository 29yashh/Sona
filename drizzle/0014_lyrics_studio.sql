CREATE TABLE lyric_jobs(
 id TEXT PRIMARY KEY REFERENCES music(id) ON DELETE CASCADE,
 state TEXT NOT NULL DEFAULT 'queued', draft TEXT DEFAULT '', source TEXT DEFAULT '', score INTEGER DEFAULT 0,
 lang TEXT DEFAULT '', note TEXT DEFAULT '', attempts INTEGER DEFAULT 0, due INTEGER DEFAULT 0, token TEXT DEFAULT '',
 meta TEXT DEFAULT '{}', updated INTEGER DEFAULT 0, mode TEXT DEFAULT 'find', base TEXT DEFAULT '');
CREATE INDEX lyric_due ON lyric_jobs(state,due);
CREATE TABLE lyric_requests(id TEXT PRIMARY KEY REFERENCES music(id) ON DELETE CASCADE, requested INTEGER DEFAULT(unixepoch()),resolved INTEGER DEFAULT 0);
CREATE TABLE lyric_versions(id TEXT, version TEXT PRIMARY KEY, body TEXT, created INTEGER DEFAULT(unixepoch()), source TEXT DEFAULT 'Existing editor', lang TEXT DEFAULT '', rights INTEGER DEFAULT 0, score INTEGER DEFAULT 0, verified INTEGER DEFAULT 0);
CREATE INDEX lyric_history ON lyric_versions(id,created);
INSERT INTO lyric_versions(id,version,body,created,source) SELECT song_id,version,body,0,'Existing library' FROM song_lyrics;
CREATE TRIGGER lyric_added AFTER INSERT ON song_lyrics BEGIN
 INSERT INTO lyric_versions(id,version,body) VALUES(new.song_id,new.version,new.body);
 UPDATE lyric_requests SET resolved=length(new.body)>0 WHERE id=new.song_id;
END;
CREATE TRIGGER lyric_changed AFTER UPDATE ON song_lyrics BEGIN
 INSERT INTO lyric_versions(id,version,body) VALUES(new.song_id,new.version,new.body);
 UPDATE lyric_requests SET resolved=length(new.body)>0 WHERE id=new.song_id;
END;
CREATE TABLE lyric_config(id INTEGER PRIMARY KEY,paused INTEGER DEFAULT 0, high INTEGER DEFAULT 95, medium INTEGER DEFAULT 75, enabled INTEGER DEFAULT 1, licensed INTEGER DEFAULT 0, gap INTEGER DEFAULT 3, next INTEGER DEFAULT 0);
INSERT INTO lyric_config(id) VALUES(1);
CREATE TABLE lyric_log(id TEXT, provider TEXT, status TEXT, stamp INTEGER DEFAULT(unixepoch()));
CREATE INDEX lyric_logs ON lyric_log(stamp);
CREATE TRIGGER lyric_uploaded AFTER INSERT ON music WHEN new.kind='song' BEGIN
 INSERT INTO lyric_jobs(id,updated) VALUES(new.id,unixepoch());
END;
