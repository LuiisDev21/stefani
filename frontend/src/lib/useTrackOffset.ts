import { useEffect, useState } from "react";
import { api } from "./api";
import { clamp } from "./format";

/** The panel offers three seconds either way; the service clamps to the same. */
export const MAX_TRACK_OFFSET_MS = 3000;

/**
 * Manual lyric offset for the track being played.
 *
 * It belongs to the track, not to the session: the saved value is read when the
 * track changes and every correction is written straight away, so closing the
 * app no longer throws the tuning away.
 */
export function useTrackOffset(trackID: string | undefined) {
  const [offsetMs, setOffsetMs] = useState(0);

  useEffect(() => {
    if (!trackID) {
      setOffsetMs(0);
      return;
    }
    let cancelled = false;
    void api
      .trackOffset(trackID)
      .then((saved) => {
        if (!cancelled) setOffsetMs(saved);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [trackID]);

  const change = (next: number) => {
    if (!trackID) return;
    const value = clamp(next, -MAX_TRACK_OFFSET_MS, MAX_TRACK_OFFSET_MS);
    setOffsetMs(value);
    void api.saveTrackOffset(trackID, value).catch(() => {});
  };

  const reset = () => change(0);

  return { offsetMs, change, reset };
}
