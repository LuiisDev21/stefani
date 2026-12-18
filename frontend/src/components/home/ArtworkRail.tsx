import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SectionTitle } from "../ui/SectionTitle";

export function ArtworkRail({ title, children, headed = true, layout }: {
  title: string;
  children: ReactNode;
  headed?: boolean;
  layout?: "collections";
}) {
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ back: false, forward: false });
  useEffect(() => {
    const node = list.current;
    if (!node) return;
    const measure = () => {
      const back = node.scrollLeft > 2;
      const forward = node.scrollLeft + node.clientWidth < node.scrollWidth - 2;
      setEdges((prev) => prev.back === back && prev.forward === forward ? prev : { back, forward });
    };
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(node);
    node.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      resize?.disconnect();
      node.removeEventListener("scroll", measure);
    };
  }, [children]);
  const overflow = edges.back || edges.forward;
  const scroll = (direction: number, edge = false) => {
    const node = list.current;
    if (!node) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const behavior = reduced ? "instant" : "smooth";
    if (edge) {
      node.scrollTo({ left: direction > 0 ? node.scrollWidth - node.clientWidth : 0, behavior });
      return;
    }
    const cards = node.children;
    const pitch = cards.length > 1
      ? (cards[1] as HTMLElement).offsetLeft - (cards[0] as HTMLElement).offsetLeft
      : node.clientWidth;
    const step = pitch > 0 ? Math.max(1, Math.floor(node.clientWidth / pitch)) * pitch : node.clientWidth;
    node.scrollBy({ left: direction * step, behavior });
  };
  const controls = overflow ? (
    <div className="stage-rail-controls" role="group" aria-label={"Desplazar " + title}>
      <button type="button" aria-controls={id} aria-label={"Anterior: " + title} disabled={!edges.back}
        onClick={() => scroll(-1)}><ChevronLeft size={16} /></button>
      <button type="button" aria-controls={id} aria-label={"Siguiente: " + title} disabled={!edges.forward}
        onClick={() => scroll(1)}><ChevronRight size={16} /></button>
    </div>
  ) : null;
  return (
    <div className="min-w-0">
      {headed ? <SectionTitle title={title} action={controls} /> : controls && <div className="mb-2 flex justify-end">{controls}</div>}
      <ul ref={list} id={id} aria-label={title} data-shelf-layout={layout} className="stage-artwork-rail"
        tabIndex={overflow ? 0 : undefined}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || !overflow) return;
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          scroll(event.key === "ArrowLeft" || event.key === "Home" ? -1 : 1, event.key === "Home" || event.key === "End");
        }}>
        {children}
      </ul>
    </div>
  );
}
