import { gsap } from '@/lib/gsap'
import { isFinePointer, prefersReducedMotion } from '@/lib/motion'
import { subscribeScroll } from '@/lib/scroll-signal'
import type { Copy } from '@/i18n'

const TARGETS = 'a, button, input, textarea, [data-skill]'

/** Bind the scene overlay for this canvas lifetime. */
export function bindDetector(box: HTMLElement, copy: () => Copy) {
  const label = box.querySelector('span')!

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

    label.textContent = `${copy().detector[kind]} ${Math.round(rect.width)} × ${Math.round(rect.height)}`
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
}
