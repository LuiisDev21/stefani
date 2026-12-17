import { useEffect, useState } from "react";
import { Cover } from "../ui/Cover";

/** Hold the last decoded sleeve until the next can be painted. */
export function TransportCover({ src, title }: { src?: string; title: string }) {
  const [art, setArt] = useState<{ src?: string; previous?: string }>({});
  useEffect(() => {
    if (!src) { setArt({}); return; }
    let active = true;
    const image = new Image();
    const show = () => {
      if (active) setArt((last) => last.src === src ? last : { src, previous: last.src });
    };
    image.onload = () => {
      if (typeof image.decode === "function") void image.decode().then(show, show);
      else show();
    };
    image.onerror = () => { if (active) setArt({}); };
    image.src = src;
    return () => { active = false; image.onload = null; image.onerror = null; };
  }, [src]);

  return (
    <div className="transport-sleeve" data-player-cover aria-hidden="true">
      {!art.src && <Cover title={title} size={46} bordered={false} />}
      {art.previous && <img src={art.previous} alt="" data-player-cover-old />}
      {art.src && <img key={art.src} src={art.src} alt="" data-player-cover-image
        onAnimationEnd={() => setArt((last) => last.src === art.src ? { src: last.src } : last)} />}
    </div>
  );
}
