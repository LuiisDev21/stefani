-- 0003_track_offsets.sql
-- Manual lyric offset per track, in milliseconds. It is applied on top of
-- whatever the .lrc declares, so the user only has to correct what is left.
-- The UI keeps the value within +/-3000 and the panel's Restablecer deletes the
-- row rather than storing a zero.

CREATE TABLE track_offsets (
    track_id   TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
    offset_ms  INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
