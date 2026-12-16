import { useEffect, useState } from "react";
import { api } from "./api";

interface TranslationAnswer {
  trackId: string;
  lines: Record<string, string>;
  notice: string;
}

const answers = new Map<string, TranslationAnswer>();
const inflight = new Map<string, Promise<TranslationAnswer>>();

function fetchTranslations(trackId: string): Promise<TranslationAnswer> {
  const ready = answers.get(trackId);
  if (ready) return Promise.resolve(ready);
  const running = inflight.get(trackId);
  if (running) return running;
  const request = api
    .translateLyrics(trackId)
    .then((result) => {
      const answer: TranslationAnswer = {
        trackId,
        lines: result.lines ?? {},
        notice: result.notice ?? "",
      };
      answers.set(trackId, answer);
      return answer;
    })
    .catch(() => ({ trackId, lines: {}, notice: "" }))
    .finally(() => {
      inflight.delete(trackId);
    });
  inflight.set(trackId, request);
  return request;
}

/** Forgets the in-memory answers; tests start from a clean cache. */
export function resetMachineTranslationsForTests(): void {
  answers.clear();
  inflight.clear();
}

/**
 * Machine translation for a track. The lyric panel and the immersive view ask
 * for the same document at the same time, so the request is shared and the
 * answer cached for the session. Nothing is asked while translation is hidden
 * or while AI annotations already supply a translation.
 */
export function useMachineTranslations(
  trackId: string | undefined,
  enabled: boolean,
  hasAIAnnotations: boolean,
): { translations: Record<string, string>; notice: string } {
  const active = Boolean(trackId && enabled && !hasAIAnnotations);
  const [answer, setAnswer] = useState<TranslationAnswer | null>(() =>
    active && trackId ? (answers.get(trackId) ?? null) : null,
  );

  useEffect(() => {
    if (!active || !trackId) return;
    const cached = answers.get(trackId);
    if (cached) {
      setAnswer(cached);
      return;
    }
    let cancelled = false;
    setAnswer(null);
    void fetchTranslations(trackId).then((next) => {
      if (!cancelled) setAnswer(next);
    });
    return () => {
      cancelled = true;
    };
  }, [active, trackId]);

  if (!active || !trackId || !answer || answer.trackId !== trackId) {
    return { translations: {}, notice: "" };
  }
  return { translations: answer.lines, notice: answer.notice };
}
