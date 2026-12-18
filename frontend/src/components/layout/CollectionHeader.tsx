import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Play } from "lucide-react";
import { dominantAccent } from "../../lib/theme";
import { hiResArtwork } from "../../lib/artwork";
import { Cover } from "../ui/Cover";
import { GagaSleeve } from "./GagaSleeve";
import { Button } from "../ui/Button";

interface Props {
  title: string;
  kind: string;
  art?: string;
  detail?: string;
  description?: string;
  portrait?: boolean;
  variant?: "lady-gaga";
  navigation: ReactNode;
  extra?: ReactNode;
  onPlay?: () => void;
}

/** A sleeve-led header; the compact transport is pinned only once the sleeve scrolls out. */
export function CollectionHeader({ title, kind, art, detail, description, portrait, variant, navigation, extra, onPlay }: Props) {
  const [palette, setPalette] = useState<{ art: string; color: string | null }>();
  const [pinned, setPinned] = useState(false);
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!art || variant) return;
    let active = true;
    void dominantAccent(art).then((color) => { if (active) setPalette({ art, color }); });
    return () => { active = false; };
  }, [art, variant]);

  useEffect(() => {
    const node = marker.current;
    const root = node?.closest("#main-content");
    if (!node || !root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setPinned(!entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0));
    }, { root });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const play = (compact = false) => (
    <Button size={compact ? "sm" : undefined} onClick={onPlay} disabled={!onPlay}>
      <Play size={14} className="fill-current" />
      Reproducir
    </Button>
  );
  const accent = palette?.art === art ? palette?.color : null;

  return (
    <>
      <div className="collection-pin" data-pinned={pinned}>
        <div className="collection-mini" inert={!pinned}>
          <Cover title={title} src={art} size={30} bordered={false} />
          <span className="min-w-0 flex-1 truncate font-semibold">{title}</span>
          {play(true)}
        </div>
      </div>
      {variant === "lady-gaga" ? (
        <GagaSleeve title={title} art={art} navigation={navigation} actions={<>{play()}{extra}</>} />
      ) : (
        <header className="collection-header" style={{ "--sleeve-pigment": accent ?? "var(--color-muted)" } as CSSProperties}>
          <div className="collection-nav">{navigation}</div>
          <div className="collection-layout">
            <Cover title={title} src={hiResArtwork(art ?? "")} size={192} bordered={false}
              rounded={portrait ? "rounded-full" : "rounded-[8px]"} className="collection-cover" />
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-body">{kind}</p>
              <h1 className="collection-title">{title}</h1>
              {detail && <p className="collection-detail">{detail}</p>}
              {description && <p className="collection-description">{description}</p>}
              <div className="collection-actions">
                {play()}
                {extra}
              </div>
            </div>
          </div>
        </header>
      )}
      <span ref={marker} className="block h-px" aria-hidden="true" />
    </>
  );
}
