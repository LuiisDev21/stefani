-- 0006_offline_downloads.sql
-- Offline download queue and completed-file index. Audio bytes live on disk;
-- tracks.audio_path points at the final file once a download completes.

CREATE TABLE download_batches (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    kind        TEXT NOT NULL DEFAULT 'selection',
    created_at  INTEGER NOT NULL
);

CREATE TABLE downloads (
    track_id        TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
    batch_id        TEXT REFERENCES download_batches(id) ON DELETE SET NULL,
    status          TEXT NOT NULL DEFAULT 'queued'
                    CHECK (status IN ('queued', 'downloading', 'paused', 'failed', 'completed', 'missing')),
    progress_bytes  INTEGER NOT NULL DEFAULT 0,
    total_bytes     INTEGER NOT NULL DEFAULT 0,
    file_path       TEXT NOT NULL DEFAULT '',
    format          TEXT NOT NULL DEFAULT '',
    size_bytes      INTEGER NOT NULL DEFAULT 0,
    artwork_path    TEXT NOT NULL DEFAULT '',
    error           TEXT NOT NULL DEFAULT '',
    attempts        INTEGER NOT NULL DEFAULT 0,
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL,
    completed_at    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_downloads_status ON downloads(status);
CREATE INDEX idx_downloads_batch ON downloads(batch_id);
