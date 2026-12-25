export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

const matches = (query: string) => typeof window !== 'undefined' && window.matchMedia(query).matches

/** True when the visitor asked the system for less motion. */
export const prefersReducedMotion = () => matches(REDUCED_MOTION)

/** True with a mouse or a trackpad. */
export const isFinePointer = () => matches('(hover: hover) and (pointer: fine)')
