import { useEffect, useState } from "react";

export function useReducedMotion(): boolean {
  const read = () => typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
  const [reduced, setReduced] = useState(read);

  useEffect(() => {
    const media = typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    const update = () => setReduced(read());
    media?.addEventListener?.("change", update);
    update();
    return () => media?.removeEventListener?.("change", update);
  }, []);

  return reduced;
}
