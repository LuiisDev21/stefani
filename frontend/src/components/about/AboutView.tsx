import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { Track, TrackAbout } from "../../lib/types";
import { AboutContent, LoadError } from "./AboutParts";

interface AboutViewProps {
  track: Track | null;
}

/**
 * "Acerca de esta canción": the blocks the sources support (origin, meaning,
 * trivia, legacy) with their citations. It reads its own data when the panel
 * opens and re-reads it when the track changes. Without a provider the backend
 * answers with the source text and a notice, so the panel is never empty.
 */
export function AboutView({ track }: AboutViewProps) {
  const trackId = track?.id;
  const [data, setData] = useState<TrackAbout | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setData(null);
    setFailed(false);
    if (!trackId) return;
    let cancelled = false;
    setLoading(true);
    void api
      .aboutTrack(trackId, false)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  const refresh = () => {
    if (!trackId) return;
    setLoading(true);
    setFailed(false);
    void api
      .aboutTrack(trackId, true)
      .then((result) => setData(result))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };

  if (!track) {
    return <p className="text-[12.5px] text-muted">Reproduce una canción para ver su historia.</p>;
  }

  if (loading && !data) {
    return (
      <p className="text-[12px] text-muted" role="status">
        Buscando fuentes…
      </p>
    );
  }

  if (failed && !data) {
    return <LoadError onRetry={refresh} />;
  }

  if (!data) return null;

  return <AboutContent about={data} loading={loading} onRefresh={refresh} />;
}
