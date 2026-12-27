CREATE TABLE requests(k TEXT PRIMARY KEY, title TEXT, artist TEXT, album TEXT, duration INTEGER, isrc TEXT, status TEXT DEFAULT 'Pending', song TEXT DEFAULT '', reason TEXT DEFAULT '', memo TEXT DEFAULT '', alias TEXT DEFAULT '');
CREATE TABLE demand(uid TEXT,src TEXT,pos INTEGER,k TEXT, label TEXT,url TEXT,note TEXT,created INTEGER,PRIMARY KEY(uid,src,pos));
CREATE INDEX by_request ON demand(k,uid);
CREATE INDEX recent_requests ON demand(uid,created);
