CREATE TABLE studio_playlists (id TEXT PRIMARY KEY, name TEXT NOT NULL, ids TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX studio_playlists_published ON studio_playlists(published,updated);
