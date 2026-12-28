import { ranking } from '@/features/home/taste-ranking'
import { stageSignal } from '@/features/stage/lib/signal'
import { flip, spring } from '@/lib/flip'
import { REDUCED_MOTION } from '@/lib/motion'

const REORDER = spring(380, 34, 570)

export type TasteSelection = { liked: number[]; touched: boolean }

/** Keep the podium in item order while the visible rows follow their scores. */
export function bindTaste(root: HTMLElement, selection: TasteSelection) {
  const list = root.querySelector('ol')!
  const rows = Array.from(list.querySelectorAll('li')).sort((a, b) => Number(a.dataset.item) - Number(b.dataset.item))
  const buttons = root.querySelectorAll('button')
  const motion = window.matchMedia(REDUCED_MOTION)
  const events = new AbortController()
  let onStage = false
  let timer: number | undefined
  let animations: Array<() => void> = []

  function cancelMoves() {
    for (const cancel of animations) {
      cancel()
    }

    animations = []
  }

  function choose(liked: number[]) {
    selection.liked = liked

    for (const [tag, button] of buttons.entries()) {
      button.setAttribute('aria-pressed', String(liked.includes(tag)))
    }

    // Measure relative to the list while the project slides into view.
    const top = list.getBoundingClientRect().top
    const before = rows.map((row) => row.getBoundingClientRect().top - top)
    cancelMoves()
    const scores: number[] = []
    let previous: HTMLLIElement | undefined

    for (const { id, score } of ranking(liked)) {
      scores[id] = score
      const row = rows[id]!

      // Leave advancing rows attached so their SVG transitions continue.
      if (previous && previous.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_PRECEDING) {
        list.insertBefore(row, previous.nextSibling)
      }

      previous = row
      row.querySelector('svg')!.setAttribute('transform', `scale(${score} 1)`)
    }

    stageSignal.taste = scores

    if (motion.matches) {
      return
    }

    const after = list.getBoundingClientRect().top

    for (const [id, row] of rows.entries()) {
      const delta = before[id]! - (row.getBoundingClientRect().top - after)
      const cancel = delta ? flip(row, `translateY(${delta}px)`, REORDER) : undefined

      if (cancel) {
        animations.push(cancel)
      }
    }
  }

  function schedule() {
    window.clearTimeout(timer)

    if (!onStage || selection.touched || motion.matches) {
      return
    }

    timer = window.setTimeout(
      () => {
        const first = Math.floor(Math.random() * buttons.length)
        const second = Math.floor(Math.random() * buttons.length)

        choose(first === second ? [first] : [first, second])
        schedule()
      },
      2200 + Math.random() * 2600
    )
  }

  for (const [tag, button] of buttons.entries()) {
    const toggle = () => {
      const { liked } = selection
      selection.touched = true
      window.clearTimeout(timer)
      choose(liked.includes(tag) ? liked.filter((value) => value !== tag) : [...liked, tag])
    }

    button.addEventListener('click', toggle, { signal: events.signal })
  }

  function onMotionChange() {
    cancelMoves()
    schedule()
  }

  motion.addEventListener('change', onMotionChange, { signal: events.signal })
  choose(selection.liked)

  return {
    setLive(live: boolean, pinned: boolean) {
      onStage = live
      root.inert = pinned && !live
      schedule()
    },
    dispose() {
      events.abort()
      window.clearTimeout(timer)
      cancelMoves()
    },
  }
}
