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
  mosaic?: string[];
  variant?: "lady-gaga";
  navigation: ReactNode;
  extra?: ReactNode;
  onPlay?: () => void;
}

/** A sleeve-led header; the compact transport is pinned only once the sleeve scrolls out. */
export function CollectionHeader({ title, kind, art, detail, description, portrait, mosaic, variant, navigation, extra, onPlay }: Props) {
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
      ) : portrait ? (
        <>
          <header className="collection-header stage-artist-banner" data-portrait={Boolean(art) || undefined}
            style={{ "--sleeve-pigment": accent ?? "var(--color-muted)" } as CSSProperties}>
            {art && <img src={hiResArtwork(art)} alt="" onError={(event) => {
              const header = event.currentTarget.parentElement;
              header?.removeAttribute("data-portrait");
              event.currentTarget.hidden = true;
            }} />}
            {art && <span className="stage-artist-shade" aria-hidden="true" />}
            <div className="collection-nav">{navigation}</div>
            <div className="min-w-0">
              <p className="stage-artist-kind text-[13px] font-medium text-body">{kind}</p>
              <h1 className="collection-title">{title}</h1>
              {detail && <p className="collection-detail">{detail}</p>}
              {description && <p className="collection-description">{description}</p>}
            </div>
          </header>
          <div className="stage-content stage-collection-controls">{play()}{extra}</div>
        </>
      ) : (
        <header className="collection-header" style={{ "--sleeve-pigment": accent ?? "var(--color-muted)" } as CSSProperties}>
          <div className="collection-nav">{navigation}</div>
          <div className="collection-layout">
            {mosaic?.length === 4 ? (
              <div className="collection-cover stage-collage rounded-[12px]" aria-hidden="true">
                {mosaic.map((src) => <img key={src} src={src} alt="" loading="lazy" />)}
              </div>
            ) : <Cover title={title} src={hiResArtwork(art ?? "")} size={192} bordered={false}
              rounded="rounded-[12px]" className="collection-cover" />}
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
