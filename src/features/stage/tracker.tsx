import { useEffect, useRef } from 'react'
import { useLanguage } from '@/contexts/language-context'
import { skillGroups } from '@/site'
import { gsap } from '@/lib/gsap'
import { stageSignal } from '@/features/stage/lib/signal'

const BOXES = 12
/** Height of a label in pixels. */
const LABEL = 22
const SKILLS = skillGroups.flatMap(({ skills }) => skills)

/** Detection boxes that follow objects of the 3D stage, with a live confidence. */
export default function Tracker() {
  const ref = useRef<HTMLDivElement>(null)
  const { t } = useLanguage()
  const names = useRef(t.detector)

  useEffect(() => {
    names.current = t.detector
  }, [t])

  useEffect(() => {
    const boxes = Array.from(ref.current?.children ?? []) as HTMLElement[]
    let read = 0

    const follow = (time: number) => {
      const fresh = time - read > 0.35
      /** Labels in view. A label that covers another one stays hidden. */
      const labels: { left: number; right: number; top: number }[] = []

      boxes.forEach((box, i) => {
        const seen = stageSignal.seen[i]

        box.toggleAttribute('data-on', Boolean(seen))

        if (!seen) {
          return
        }

        const { name, x, y, width, height, index = -1 } = seen
        const key = `${name}${index}`

        gsap.set(box, { x: x - width / 2, y: y - height / 2, width, height })

        if (fresh || box.dataset.name !== key) {
          box.dataset.name = key
          box.firstElementChild!.textContent =
            SKILLS[index] ??
            `${name === 'face' ? 'Marco' : names.current[name]} ${(0.93 + Math.random() * 0.06).toFixed(2)}`
        }

        if (fresh) {
          const left = x - width / 2
          const top = y - height / 2
          const right = left + (box.firstElementChild as HTMLElement).offsetWidth
          const covers = labels.some(
            (label) => left < label.right && right > label.left && Math.abs(top - label.top) < LABEL
          )

          box.toggleAttribute('data-mute', covers)

          if (!covers) {
            labels.push({ left, right, top })
          }
        }
      })

      if (fresh) {
        read = time
      }
    }

    gsap.ticker.add(follow)

    return () => gsap.ticker.remove(follow)
  }, [])

  return (
    <div ref={ref} data-part="tracker" aria-hidden="true">
      {Array.from({ length: BOXES }, (_, i) => (
        <div key={i} data-part="detector">
          <span />
        </div>
      ))}
    </div>
  )
}
