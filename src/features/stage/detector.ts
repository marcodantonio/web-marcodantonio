import { isFinePointer } from '@/lib/motion'
import { subscribeScroll } from '@/lib/scroll-signal'
import type { Copy } from '@/i18n/resources'

const TARGETS = 'a, button, input, textarea, [data-skill]'

/** Bind the scene overlay for this canvas lifetime. */
export function bindDetector(box: HTMLElement, copy: () => Copy) {
  const label = box.querySelector('span')!

  if (!box || !label || !isFinePointer()) {
    return
  }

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
    box.style.transform = `translate(${rect.left - 7}px, ${rect.top - 7}px)`
    box.style.width = `${rect.width + 14}px`
    box.style.height = `${rect.height + 14}px`
    box.dataset.on = ''
  }

  const release = () => {
    current = null
    delete box.dataset.on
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
    delete box.dataset.on
  }
}
