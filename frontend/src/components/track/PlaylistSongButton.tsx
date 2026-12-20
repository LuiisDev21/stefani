import { ListPlus } from "lucide-react";
import type { KeyboardEvent, MouseEvent } from "react";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { IconButton } from "../ui/IconButton";

export function playlistContext(open: () => void) {
  return {
    onContextMenu: (event: MouseEvent) => { event.preventDefault(); open(); },
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        event.preventDefault();
        open();
      }
    },
  };
}

export function PlaylistSongButton({ track, onOpen, className }: { track?: Track; onOpen?: () => void; className?: string }) {
  const open = useApp((s) => s.openPicker);
  if (!track?.id && !onOpen) return null;
  return <IconButton size="sm" tooltip={false} label="Agregar a una lista" title="Agregar a una lista" className={className}
    onClick={() => { if (onOpen) onOpen(); else if (track) open(track); }}><ListPlus size={15} /></IconButton>;
}
