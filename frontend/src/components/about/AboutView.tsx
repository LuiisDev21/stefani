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
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setData(null);
    setFailed(false);
    setPending(false);
    if (!trackId) return;
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        const source = await api.aboutSource(trackId, false);
        if (cancelled) return;
        setData(source);
        setLoading(false);
        if (!summaryPending(source)) return;
        // The panel already shows the source text; the blocks arrive once the
        // model has written from it.
        setPending(true);
        const full = await api.aboutTrack(trackId, false);
        if (!cancelled) setData(full);
      } catch {
        if (cancelled) return;
        setData((prev) => (prev ? { ...prev, notice: MODEL_FAILED } : prev));
        setFailed(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
          setPending(false);
        }
      }
    };
    void run();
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

  return <AboutContent about={data} loading={loading} pending={pending} onRefresh={refresh} />;
}

const MODEL_FAILED = "No se pudo generar el resumen con IA. Se muestra el texto de la fuente.";

// summaryPending is the backend's way of saying "the sources are in and the
// model still owes the summary": available, nothing generated, no notice and
// no setup needed. That contract is what lets the panel paint the source first.
function summaryPending(source: TrackAbout): boolean {
  return source.available && !source.generated && !source.needsSetup && source.notice === "";
}
