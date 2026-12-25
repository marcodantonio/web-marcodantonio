import { useEffect, useRef, useState } from 'react'
import ElasticTitle from '@/features/stage/elastic-title'
import { useLanguage } from '@/contexts/language-context'
import { subscribeScroll } from '@/lib/scroll-signal'
import { type Hold, stageSignal, TIME_EVENT } from '@/features/stage/lib/signal'
import { activeAt, playheadAt, TRACKS, yearOf } from '@/features/stage/lib/timeline'

/** Studies and work on one timeline. The page shows everything that runs at the date of the gate. */
export default function Path() {
  const { t } = useLanguage()
  const sectionRef = useRef<HTMLElement>(null)
  const [year, setYear] = useState(2023)
  const [active, setActive] = useState('0,1')
  const [anchored, setAnchored] = useState(false)

  useEffect(() => {
    const now = yearOf(new Date())
    // The same condition as in site.css.
    const listed = window.matchMedia('(prefers-reduced-motion: reduce), (max-height: 599px)')
    const room = () => Math.max(1, sectionRef.current!.offsetHeight - window.innerHeight)

    /** Scroll position when the pointer took the gate. */
    let from = 0
    let last = window.scrollY
    let scrolled = 0

    const show = (date: number, hold: Hold) => {
      // The stage reads the clock at another moment, so its last date can be a little later.
      const when = Math.min(date, now)

      stageSignal.when = when
      stageSignal.hold = hold
      setYear(Math.floor(when))
      setActive(activeAt(when, now).join())
      setAnchored(hold === 'anchor')
    }

    const unsubscribe = subscribeScroll(() => {
      const box = sectionRef.current?.getBoundingClientRect()

      if (!box) {
        return
      }

      if (window.scrollY !== last) {
        last = window.scrollY
        scrolled = performance.now()
      }

      // The scroll takes the gate back. A fixed gate needs a clear scroll, not a touch of the wheel.
      if (
        stageSignal.hold &&
        Math.abs(last - from) <= (stageSignal.hold === 'anchor' ? window.innerHeight * 0.15 : 2)
      ) {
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

    return () => {
      unsubscribe()
      window.removeEventListener(TIME_EVENT, onTime)
    }
  }, [])

  const shown = active.split(',').map(Number)

  return (
    <section ref={sectionRef} data-chapter="path" id="experience" aria-labelledby="path-title">
      <div data-part="pin">
        <ElasticTitle id="path-title" text={t.path.title} />
        <p data-part="year" data-anchored={anchored || undefined} aria-hidden="true">
          {year}
        </p>
        <ol data-part="moments">
          {TRACKS.map(({ id, slot, tone }, index) => {
            const item = t.path.items[id]

            return (
              <li
                key={id}
                data-part="moment"
                data-slot={slot}
                data-tone={tone}
                data-brief={shown.length > 2 && index === shown[0] ? '' : undefined}
                data-state={shown.includes(index) ? 'active' : index < Math.min(...shown) ? 'past' : 'next'}
              >
                <p data-part="when">{item.when}</p>
                <h3>{item.title}</h3>
                <p data-part="where">{item.where}</p>
                <p data-part="detail">{item.text}</p>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
