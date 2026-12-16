-- 0004_track_about.sql
-- "Acerca de esta cancion": what the sources said is cached apart from the
-- summary the AI wrote, so changing the provider or losing the key does not
-- force a new trip to Wikipedia. The material is the input; the summary is a
-- derived view of it.

CREATE TABLE track_about_sources (
    track_id   TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
    payload    TEXT NOT NULL,
    fetched_at INTEGER NOT NULL
);

CREATE TABLE track_about (
    track_id     TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
    summary      TEXT NOT NULL,
    sections     TEXT NOT NULL,
    facts        TEXT NOT NULL,
    model        TEXT NOT NULL DEFAULT '',
    generated_at INTEGER NOT NULL
);
