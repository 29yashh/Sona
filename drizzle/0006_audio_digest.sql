ALTER TABLE music ADD COLUMN audioDigest TEXT;
CREATE UNIQUE INDEX music_audio_digest ON music(audioDigest);
CREATE INDEX music_audio_size ON music(bytes) WHERE kind='song' AND audioDigest IS NULL;
