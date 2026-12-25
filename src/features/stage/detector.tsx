import { useEffect, useRef } from 'react'
import { useLanguage } from '@/contexts/language-context'
import { gsap } from '@/lib/gsap'
import { isFinePointer, prefersReducedMotion } from '@/lib/motion'
import { subscribeScroll } from '@/lib/scroll-signal'

const TARGETS = 'a, button, input, textarea, [data-skill]'

/**
 * A detection box, like the ones in Marco's computer vision work. It locks on
 * the control under the pointer and reads out its kind and real size.
 */
export default function Detector() {
  const boxRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)
  const { t } = useLanguage()
  const names = useRef(t.detector)

  useEffect(() => {
    names.current = t.detector
  }, [t])

  useEffect(() => {
    const box = boxRef.current
    const label = labelRef.current

    if (!box || !label || !isFinePointer()) {
      return
    }

    const seconds = () => (prefersReducedMotion() ? 0 : 0.42)
    let current: Element | null = null

    const lock = (target: Element) => {
      const rect = target.getBoundingClientRect()
      const kind = target.matches('[data-skill]')
        ? 'skill'
        : target.matches('a')
          ? 'link'
          : target.matches('button')
            ? 'button'
            : 'field'

      label.textContent = `${names.current[kind]} ${Math.round(rect.width)} × ${Math.round(rect.height)}`
      box.dataset.edge = rect.top < 40 ? 'below' : 'above'
      gsap.to(box, {
        x: rect.left - 7,
        y: rect.top - 7,
        width: rect.width + 14,
        height: rect.height + 14,
        opacity: 1,
        duration: seconds(),
        ease: 'expo.out',
        overwrite: true,
      })
    }

    const release = () => {
      current = null
      gsap.to(box, { opacity: 0, duration: seconds() / 2, overwrite: 'auto' })
    }

    const onOver = (event: PointerEvent) => {
      const target = (event.target as Element).closest?.(TARGETS) ?? null

      if (target === current) {
        return
      }

      current = target

      if (target) {
        lock(target)
      } else {
        release()
      }
    }

    document.addEventListener('pointerover', onOver)
    document.documentElement.addEventListener('pointerleave', release)
    const unsubscribe = subscribeScroll(() => {
      if (current) {
        release()
      }
    })

    return () => {
      document.removeEventListener('pointerover', onOver)
      document.documentElement.removeEventListener('pointerleave', release)
      unsubscribe()
      gsap.killTweensOf(box)
    }
  }, [])

  return (
    <div ref={boxRef} data-part="detector" aria-hidden="true">
      <span ref={labelRef} />
    </div>
  )
}
