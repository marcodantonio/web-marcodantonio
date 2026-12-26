/** Register the scroll plugin once in the browser. Shared imports remain safe during SSR. */
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger)

  // Webfonts swap in after first paint and can shift heading metrics; recompute
  // every trigger's start/end once fonts settle so cached positions stay exact.
  void document.fonts?.ready.then(() => ScrollTrigger.refresh())
}

/** Shared animation engine and scroll triggers for client components. */
export { gsap, ScrollTrigger }
