import { everyFrame } from '@/lib/every-frame'
import { stageSignal } from '@/features/stage/lib/signal'
import { skillGroups } from '@/site'
import type { Copy } from '@/i18n/resources'

/** Height of a label in pixels. */
const LABEL = 22
const SKILLS = skillGroups.flatMap(({ skills }) => skills)

/** Bind the scene overlay for this canvas lifetime. */
export function bindTracker(box: HTMLElement, copy: () => Copy) {
  const boxes = Array.from(box.children) as HTMLElement[]
  let read = 0

  const follow = (time: number) => {
    const fresh = time - read > 0.35
    /** Labels in view. A label that covers another one stays hidden. */
    const labels: { left: number; right: number; top: number }[] = []

    for (const [i, box] of boxes.entries()) {
      const seen = stageSignal.seen[i]

      box.toggleAttribute('data-on', Boolean(seen))

      if (!seen) {
        continue
      }

      const { name, x, y, width, height, index = -1 } = seen
      const key = `${name}${index}`

      box.style.transform = `translate(${x - width / 2}px, ${y - height / 2}px)`
      box.style.width = `${width}px`
      box.style.height = `${height}px`

      if (fresh || box.dataset.name !== key) {
        box.dataset.name = key
        box.firstElementChild!.textContent =
          SKILLS[index] ??
          `${name === 'face' ? 'Marco' : copy().detector[name]} ${(0.93 + Math.random() * 0.06).toFixed(2)}`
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
    }

    if (fresh) {
      read = time
    }
  }

  return everyFrame(follow)
}
