import { useEffect, useState } from "react";
import { Check, ListEnd } from "lucide-react";
import { usePlayer } from "../../stores/playerStore";
import { useApp } from "../../stores/appStore";
import type { Track } from "../../lib/types";
import { IconButton } from "../ui/IconButton";

/** A short confirmation at the button, plus the existing screen-reader status. */
export function QueueAddButton({ track }: { track: Track }) {
  const enqueue = usePlayer((state) => state.enqueue);
  const notify = useApp((state) => state.notify);
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), 1100);
    return () => window.clearTimeout(timer);
  }, [added]);
  if (!track.playable || track.unavailable) return null;

  return (
    <IconButton label={`Añadir ${track.title} a la cola`} size="sm" active={added}
      className="queue-add-action opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
      onClick={() => {
        if (enqueue(track)) {
          setAdded(true);
          notify("ok", "Añadida a la cola");
        } else {
          notify("info", "Reproduce una canción primero para iniciar la cola");
        }
      }}>
      {added ? <Check className="queue-check h-3.5 w-3.5" /> : <ListEnd className="h-3.5 w-3.5" />}
    </IconButton>
  );
}
