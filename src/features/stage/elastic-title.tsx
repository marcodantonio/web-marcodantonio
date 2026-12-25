import { useLayoutEffect, useRef } from 'react'
import { gsap } from '@/lib/gsap'
import { useMotionSetting } from '@/hooks/use-motion-setting'
import { prefersReducedMotion } from '@/lib/motion'

/**
 * A chapter title whose letters stretch open while it scrolls into view. Each
 * word keeps the width of its final letters, so the lines never change.
 */
export default function ElasticTitle({ text, id }: { text: string; id?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const motionSetting = useMotionSetting()

  useLayoutEffect(() => {
    const title = ref.current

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

      words.forEach((word, i) => {
        word.style.width = `${widths[i]!.toFixed(3)}em`
      })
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

    let cancelled = false

    if (document.fonts.status === 'loaded') {
      start()
    } else {
      void document.fonts.ready.then(() => {
        if (!cancelled) {
          start()
        }
      })
    }

    return () => {
      cancelled = true
      context?.revert()
    }
  }, [text, motionSetting])

  return (
    <h2 ref={ref} id={id} data-part="title" aria-label={text}>
      {text.split(' ').map((word, w) => (
        <span key={`${text}-${w}`} data-part="word" aria-hidden="true">
          {Array.from(word).map((glyph, i) => (
            <span key={i} data-part="glyph">
              {glyph}
            </span>
          ))}
        </span>
      ))}
    </h2>
  )
}
