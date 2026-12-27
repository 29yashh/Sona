CREATE TABLE sona_devices (digest TEXT PRIMARY KEY, uid TEXT NOT NULL, owner INTEGER NOT NULL, pending INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX sona_device_expiry ON sona_devices(expires);
CREATE INDEX sona_device_user ON sona_devices(uid);
