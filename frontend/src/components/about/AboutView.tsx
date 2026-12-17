import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { api } from "../../lib/api";
import { dominantAccent } from "../../lib/theme";
import type { Track, TrackAbout } from "../../lib/types";
import { Cover } from "../ui/Cover";
import { AboutContent, LoadError } from "./AboutParts";

interface AboutViewProps {
  track: Track | null;
}

const MAX_SNAPSHOTS = 24;
const snapshots = new Map<string, TrackAbout>();
const inFlight = new Map<string, Promise<TrackAbout>>();

function remember(data: TrackAbout) {
  if (!data.available) return;
  snapshots.delete(data.trackId);
  snapshots.set(data.trackId, data);
  if (snapshots.size > MAX_SNAPSHOTS) snapshots.delete(snapshots.keys().next().value!);
}

export function clearAboutSnapshots() {
  snapshots.clear();
  inFlight.clear();
}

function request(trackId: string, detail: boolean, refresh: boolean) {
  const key = JSON.stringify([trackId, detail, refresh]);
  const previous = inFlight.get(key);
  if (previous) return previous;
  const task = (detail ? api.aboutTrack(trackId, refresh) : api.aboutSource(trackId, refresh))
    .finally(() => { if (inFlight.get(key) === task) inFlight.delete(key); });
  inFlight.set(key, task);
  return task;
}

function TrackHeader({ track }: { track: Track }) {
  const [color, setColor] = useState<string | null>(null);
  useEffect(() => {
    if (!track.artworkUrl) return;
    let active = true;
    void dominantAccent(track.artworkUrl).then((next) => { if (active) setColor(next); });
    return () => { active = false; };
  }, [track.artworkUrl]);

  return (
    <header className="about-sleeve" data-about-heading
      style={{ "--about-pigment": color ?? "var(--color-muted)" } as CSSProperties}>
      <Cover title={track.title} src={track.artworkUrl} size={72} bordered={false} />
      <div className="min-w-0">
        <h2 className="about-sleeve-title">{track.title}</h2>
        {track.artist && <p className="mt-1 text-[13px] font-medium text-body">{track.artist}</p>}
        {track.album && <p className="mt-1 break-words text-[12px] text-muted">{track.album}</p>}
      </div>
    </header>
  );
}

function AboutTrackView({ track }: { track: Track }) {
  const trackId = track.id;
  const [data, setData] = useState(() => snapshots.get(trackId) ?? null);
  const [busy, setBusy] = useState<"source" | "details" | "summary" | null>("source");
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);

  const load = useCallback(async (refresh = false) => {
    const token = ++generation.current;
    const active = () => generation.current === token;
    setFailed(false);
    setBusy("source");
    let stage: "source" | "details" | "summary" = "source";
    try {
      const primary = await request(trackId, refresh, refresh);
      if (!active() || primary.trackId !== trackId) return;
      remember(primary);
      setData(primary);
      if (refresh) return;
      const summary = primary.subject === "song" && primary.available && !primary.generated && !primary.needsSetup && primary.notice === "";
      if (!primary.detailsPending && !primary.stale && !summary) return;
      stage = primary.detailsPending || primary.stale ? "details" : "summary";
      setBusy(stage);
      const full = await request(trackId, true, false);
      if (!active() || full.trackId !== trackId) return;
      remember(full);
      setData((current) => full.available || !current?.available ? full : current);
    } catch {
      if (!active()) return;
      if (stage === "summary") {
        setData((prev) => prev ? { ...prev, notice: "No se pudo generar el resumen con IA. Se muestra el texto de la fuente." } : prev);
      }
      setFailed(true);
    } finally {
      if (active()) setBusy(null);
    }
  }, [trackId]);

  useEffect(() => {
    void load();
    return () => { generation.current++; };
  }, [load]);

  return (
    <div className="scroll-area h-full space-y-4 pb-6 pr-1" aria-label="Ficha de la canción">
      <TrackHeader track={track} />
      {data ? (
        <AboutContent about={data} loading={busy === "source" || busy === "details"}
          pending={busy === "summary"} onRefresh={() => void load(true)} />
      ) : busy ? (
        <div role="status" aria-label="Buscando fuentes" className="space-y-2 px-1 pt-1">
          <p className="text-[12px] text-muted">Buscando fuentes…</p>
          <div aria-hidden="true" className="space-y-2 motion-safe:animate-pulse">
            <div className="h-2 w-5/6 rounded bg-surface" />
            <div className="h-2 w-2/3 rounded bg-surface" />
          </div>
        </div>
      ) : null}
      {failed && (!data || data.available) && <LoadError onRetry={() => void load(true)} />}
    </div>
  );
}

export function AboutView({ track }: AboutViewProps) {
  if (!track) return <p className="text-[12.5px] text-muted">Reproduce una canción para ver su historia.</p>;
  return <AboutTrackView key={track.id} track={track} />;
}
