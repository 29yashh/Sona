-- Additive migration; original catalogue and media remain intact.
ALTER TABLE music ADD COLUMN releaseType TEXT NOT NULL DEFAULT 'unknown';
CREATE TABLE discovery_preferences(uid TEXT PRIMARY KEY,body TEXT NOT NULL);
CREATE TABLE discovery_events(uid TEXT NOT NULL,song TEXT NOT NULL,plays INTEGER NOT NULL DEFAULT 0,seconds INTEGER NOT NULL DEFAULT 0,skips INTEGER NOT NULL DEFAULT 0,impressions INTEGER NOT NULL DEFAULT 0,lastSeen INTEGER NOT NULL,lastEvent TEXT NOT NULL,PRIMARY KEY(uid,song));
CREATE INDEX discovery_events_user_time ON discovery_events(uid,lastSeen);
CREATE TABLE discovery_cache(uid TEXT PRIMARY KEY,day TEXT NOT NULL,fingerprint TEXT NOT NULL,body TEXT NOT NULL,created INTEGER NOT NULL);
CREATE INDEX music_parent_type ON music(parent,kind,trashed);

ALTER TABLE music ADD COLUMN creditText TEXT NOT NULL DEFAULT '';
CREATE TABLE catalogue_snapshots(id TEXT PRIMARY KEY,item TEXT NOT NULL,before TEXT NOT NULL,applied TEXT NOT NULL,created INTEGER NOT NULL,restored INTEGER NOT NULL DEFAULT 0);
CREATE TABLE artist_artwork(artist TEXT PRIMARY KEY,qid TEXT NOT NULL,portrait TEXT NOT NULL DEFAULT '',source TEXT NOT NULL DEFAULT '',credit TEXT NOT NULL DEFAULT '',license TEXT NOT NULL DEFAULT '',locked INTEGER NOT NULL DEFAULT 0,checked INTEGER NOT NULL DEFAULT 0,error TEXT NOT NULL DEFAULT '');
