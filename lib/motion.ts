import { useEffect, useState } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";

const matches = (query: string) => typeof window !== "undefined" && window.matchMedia(query).matches;

/** True when the visitor asked the system for less motion. */
export const prefersReducedMotion = () => matches(REDUCED);

/** True with a mouse or a trackpad. */
export const isFinePointer = () => matches("(hover: hover) and (pointer: fine)");

/** A number that changes with the motion setting of the system. An effect that depends on it starts again. */
export function useMotionSetting(): number {
  const [changes, setChanges] = useState(0);

  useEffect(() => {
    const query = window.matchMedia(REDUCED);
    const onChange = () => setChanges((now) => now + 1);

    query.addEventListener("change", onChange);

    return () => query.removeEventListener("change", onChange);
  }, []);

  return changes;
}
