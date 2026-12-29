ALTER TABLE sona_devices ADD COLUMN kind TEXT NOT NULL DEFAULT 'linked';
--> statement-breakpoint
CREATE TABLE sona_google_attempts (
 state_hash TEXT PRIMARY KEY,
 browser_hash TEXT NOT NULL,
 nonce TEXT NOT NULL,
 verifier TEXT NOT NULL,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sona_google_attempts_expiry ON sona_google_attempts(expires);
