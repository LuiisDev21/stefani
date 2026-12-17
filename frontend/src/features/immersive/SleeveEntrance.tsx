import { useEffect, useRef } from "react";

interface Props {
  source?: { url: string; x: number; y: number; size: number } | null;
}

/** Temporary, non-interactive sleeve that bridges the transport and full-screen scene. */
export function SleeveEntrance({ source }: Props) {
  const element = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const node = element.current;
    if (!node || !source || !node.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const target = node.parentElement?.querySelector("[data-sleeve-target]")?.getBoundingClientRect();
    const size = target?.width || Math.min(520, window.innerWidth * .52, window.innerHeight * .68);
    const left = target?.width ? target.left : -size * .1;
    const top = target?.height ? target.top : 0;
    const from = `translate(${source.x}px,${source.y}px) scale(${source.size / size})`;
    const to = `translate(${left}px,${top}px) scale(1)`;
    node.style.width = `${size}px`;
    const animation = node.animate([
      { transform: from, opacity: 1, borderRadius: "14%" },
      { opacity: .75, offset: .42 },
      { transform: to, opacity: 0, borderRadius: "1%" },
    ], { duration: 285, easing: "cubic-bezier(.2,.68,.26,1)" });
    return () => animation.cancel();
  }, [source]);
  return source ? <img ref={element} src={source.url} alt="" className="immersive-sleeve-flight" draggable={false} /> : null;
}
