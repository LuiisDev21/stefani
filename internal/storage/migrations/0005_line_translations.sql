-- 0005_line_translations.sql
-- Machine translations of lyric lines, kept apart from the AI annotations:
-- line ids are content-addressed (lrc_<hash>-l000-<hash>), so an edited verse
-- gets a new id and the next ask translates the new text, not the old one.

CREATE TABLE line_translations (
    track_id   TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    line_id    TEXT NOT NULL,
    target     TEXT NOT NULL,
    text       TEXT NOT NULL,
    source     TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (line_id, target)
);

CREATE INDEX line_translations_track ON line_translations(track_id);
