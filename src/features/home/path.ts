import { subscribeScroll } from '@/lib/scroll-signal'
import { type Hold, stageSignal, TIME_EVENT } from '@/features/stage/lib/signal'
import { activeAt, playheadAt, yearOf } from '@/features/stage/lib/timeline'

/** Hold the gate across translations without resetting its scroll origin. */
export function bindTimeline(section: HTMLElement) {
  const year = section.querySelector<HTMLElement>('[data-part="year"]')!
  let active = '0,1'
  function refresh() {
    const shown = active.split(',').map(Number)

    section.querySelectorAll<HTMLElement>('[data-part="moment"]').forEach((moment, index) => {
      moment.toggleAttribute('data-brief', shown.length > 2 && index === shown[0])
      moment.dataset.state = shown.includes(index) ? 'active' : index < Math.min(...shown) ? 'past' : 'next'
    })
  }

  const now = yearOf(new Date())
  // The same condition as in site.css.
  const listed = window.matchMedia('(prefers-reduced-motion: reduce), (max-height: 599px)')
  const room = () => Math.max(1, section.offsetHeight - window.innerHeight)

  /** Scroll position when the pointer took the gate. */
  let from = 0
  let last = window.scrollY
  let scrolled = 0

  const show = (date: number, hold: Hold) => {
    // The stage reads the clock at another moment, so its last date can be a little later.
    const when = Math.min(date, now)

    stageSignal.when = when
    stageSignal.hold = hold
    year.textContent = String(Math.floor(when))
    const next = activeAt(when, now).join()

    if (next !== active) {
      active = next
      refresh()
    }

    year.toggleAttribute('data-anchored', hold === 'anchor')
  }

  const unsubscribe = subscribeScroll(() => {
    const box = section.getBoundingClientRect()

    if (!box) {
      return
    }

    if (window.scrollY !== last) {
      last = window.scrollY
      scrolled = performance.now()
    }

    // The scroll takes the gate back. A fixed gate needs a clear scroll, not a touch of the wheel.
    if (stageSignal.hold && Math.abs(last - from) <= (stageSignal.hold === 'anchor' ? window.innerHeight * 0.15 : 2)) {
      return
    }

    show(listed.matches ? now : playheadAt(Math.min(1, Math.max(0, -box.top / room())), now), '')
  })

  const onTime = (event: Event) => {
    const { when, hold } = (event as CustomEvent<{ when: number; hold: Hold }>).detail

    // The hand often shakes while it scrolls. That is not a wish to move the gate.
    if (listed.matches || (hold === 'follow' && performance.now() - scrolled < 250)) {
      return
    }

    from = window.scrollY
    show(when, hold)
  }

  window.addEventListener(TIME_EVENT, onTime)

  refresh()

  return {
    refresh,
    dispose() {
      unsubscribe()
      window.removeEventListener(TIME_EVENT, onTime)
    },
  }
}
