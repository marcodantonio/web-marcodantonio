import { everyFrame } from '@/lib/every-frame'
import { prefersReducedMotion } from '@/lib/motion'
import { subscribeScroll } from '@/lib/scroll-signal'

/** Milliseconds for one letter, and between two letters. The scroll moves this clock. */
const LETTER = 500
const STEP = 120
/** Milliseconds in which the title covers most of the way to the scroll position. */
const LAG = 150
/** Places of the title in the window, from the bottom, where the letters start and end to open. */
const FROM = 0.96
const TO = 0.42

/** Measure after font loading and cancel pending animation on language changes. */
export function bindTitle(title: HTMLElement) {
  if (prefersReducedMotion()) {
    return
  }

  // A pinned title moves with the scroll, so its section gives the stable position.
  const trigger = title.closest("[data-part='pin']")?.parentElement ?? title
  const words = Array.from(title.querySelectorAll<HTMLElement>("[data-part='word']"))
  let letters: Animation[] = []
  let unsubscribe: (() => void) | undefined
  let rest: (() => void) | undefined

  const start = () => {
    const size = parseFloat(getComputedStyle(title).fontSize)
    const widths = words.map((word) => word.getBoundingClientRect().width / size)

    for (const [i, word] of words.entries()) {
      word.style.width = `${widths[i]!.toFixed(3)}em`
    }

    letters = Array.from(title.querySelectorAll<HTMLElement>("[data-part='glyph']"), (glyph, i) => {
      const letter = glyph.animate(
        { fontVariationSettings: ['"wdth" 50, "wght" 200', '"wdth" 112, "wght" 800'] },
        { duration: LETTER, delay: i * STEP, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)', fill: 'both' }
      )
      letter.pause()

      return letter
    })

    const whole = LETTER + STEP * (letters.length - 1)
    let shown = 0
    let target = 0

    const draw = (_time: number, elapsed: number) => {
      shown += (target - shown) * (1 - Math.exp(-elapsed / LAG))

      if (Math.abs(target - shown) < 1) {
        shown = target
        rest?.()
        rest = undefined
      }

      for (const letter of letters) {
        letter.currentTime = shown
      }
    }

    unsubscribe = subscribeScroll(() => {
      const top = trigger.getBoundingClientRect().top / window.innerHeight

      target = Math.min(1, Math.max(0, (FROM - top) / (FROM - TO))) * whole

      if (target !== shown) {
        rest ??= everyFrame(draw)
      }
    })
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
    unsubscribe?.()
    rest?.()

    for (const letter of letters) {
      letter.cancel()
    }

    for (const word of words) {
      word.style.removeProperty('width')
    }
  }
}
