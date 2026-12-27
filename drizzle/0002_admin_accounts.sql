CREATE TABLE admin_accounts (
 username TEXT PRIMARY KEY NOT NULL,
 salt TEXT NOT NULL,
 verifier TEXT NOT NULL,
 role TEXT NOT NULL,
 created INTEGER NOT NULL
);
CREATE TABLE admin_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL,
 username TEXT NOT NULL REFERENCES admin_accounts(username) ON DELETE CASCADE,
 expires INTEGER NOT NULL
);
CREATE TABLE admin_attempts (
 bucket TEXT PRIMARY KEY NOT NULL,
 count INTEGER NOT NULL,
 expires INTEGER NOT NULL
);
