import { gsap } from '@/lib/gsap'
import { prefersReducedMotion } from '@/lib/motion'
/** Measure after font loading and cancel pending animation on language changes. */
export function bindTitle(title: HTMLElement) {
  if (!title || prefersReducedMotion()) {
    return
  }

  let context: gsap.Context | undefined
  // A pinned title moves with the scroll, so its section gives the stable position.
  const trigger = title.closest("[data-part='pin']")?.parentElement ?? title

  const start = () => {
    const size = parseFloat(getComputedStyle(title).fontSize)
    const words = Array.from(title.querySelectorAll<HTMLElement>("[data-part='word']"))
    const widths = words.map((word) => word.getBoundingClientRect().width / size)

    for (const [i, word] of words.entries()) {
      word.style.width = `${widths[i]!.toFixed(3)}em`
    }

    context = gsap.context(() => {
      gsap.fromTo(
        "[data-part='glyph']",
        { fontVariationSettings: '"wdth" 50, "wght" 200' },
        {
          fontVariationSettings: '"wdth" 112, "wght" 800',
          stagger: { each: 0.12, from: 'start' },
          ease: 'power2.out',
          scrollTrigger: { trigger, start: 'top 96%', end: 'top 42%', scrub: 0.6 },
        }
      )
    }, title)
  }

  let canceled = false

  if (document.fonts.status === 'loaded') {
    start()
  } else {
    void document.fonts.ready.then(() => {
      if (!canceled) {
        start()
      }
    })
  }

  return () => {
    canceled = true
    context?.revert()
    title.querySelectorAll<HTMLElement>('[data-part="word"]').forEach((word) => word.style.removeProperty('width'))
  }
}
