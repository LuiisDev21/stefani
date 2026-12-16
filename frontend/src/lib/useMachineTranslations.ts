import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import {
  DEFAULT_TRANSLATION_PROVIDERS,
  DEFAULT_TRANSLATION_TARGET,
  normalizeTranslationProviders,
  type TranslationProvider,
  type TranslationTarget,
} from "./lyricPrefs";

interface TranslationAnswer {
  key: string;
  trackId: string;
  lines: Record<string, string>;
  notice: string;
}

const answers = new Map<string, TranslationAnswer>();
const inflight = new Map<string, Promise<TranslationAnswer>>();

function translationKey(
  trackId: string,
  target: TranslationTarget,
  providers: TranslationProvider[],
): string {
  return `${trackId}|${target}|${providers.join(",")}`;
}

function fetchTranslations(
  key: string,
  trackId: string,
  target: TranslationTarget,
  providers: TranslationProvider[],
): Promise<TranslationAnswer> {
  const ready = answers.get(key);
  if (ready) return Promise.resolve(ready);
  const running = inflight.get(key);
  if (running) return running;
  const request = api
    .translateLyrics(trackId, target, providers)
    .then((result) => {
      const answer: TranslationAnswer = {
        key,
        trackId,
        lines: result.lines ?? {},
        notice: result.notice ?? "",
      };
      answers.set(key, answer);
      return answer;
    })
    .catch(() => ({ key, trackId, lines: {}, notice: "" }))
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, request);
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
 * answer cached for the session. The cache key includes the target language
 * and provider order: changing either discards the old answer and asks again.
 * Nothing is asked while translation is hidden or while AI annotations already
 * supply a translation.
 */
export function useMachineTranslations(
  trackId: string | undefined,
  enabled: boolean,
  hasAIAnnotations: boolean,
  target: TranslationTarget = DEFAULT_TRANSLATION_TARGET,
  providers: TranslationProvider[] = DEFAULT_TRANSLATION_PROVIDERS,
): { translations: Record<string, string>; notice: string } {
  const providersKey = providers.join(",");
  const providerList = useMemo(
    () => normalizeTranslationProviders(providersKey ? providersKey.split(",") : []),
    [providersKey],
  );
  const key = trackId ? translationKey(trackId, target, providerList) : "";
  const active = Boolean(trackId && enabled && !hasAIAnnotations);
  const [answer, setAnswer] = useState<TranslationAnswer | null>(() => {
    if (!active || !key) return null;
    return answers.get(key) ?? null;
  });

  useEffect(() => {
    if (!active || !trackId || !key) return;
    // Changing language or provider order invalidates the translations kept
    // in memory for this track, so no stale language is painted.
    for (const stored of [...answers.keys()]) {
      if (stored.startsWith(`${trackId}|`) && stored !== key) answers.delete(stored);
    }
    const cached = answers.get(key);
    if (cached) {
      setAnswer(cached);
      return;
    }
    let cancelled = false;
    setAnswer(null);
    void fetchTranslations(key, trackId, target, providerList).then((next) => {
      if (!cancelled) setAnswer(next);
    });
    return () => {
      cancelled = true;
    };
  }, [active, key, providerList, target, trackId]);

  if (!active || !key || !answer || answer.key !== key) {
    return { translations: {}, notice: "" };
  }
  return { translations: answer.lines, notice: answer.notice };
}
