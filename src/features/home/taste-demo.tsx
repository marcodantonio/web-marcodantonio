import { useCallback, useEffect, useLayoutEffect, useRef, useState, type SetStateAction } from 'react'
import { preinit } from 'react-dom'
import { useLanguage } from '@/contexts/language-context'
import { useMotionSetting } from '@/hooks/use-motion-setting'
import { flip, spring } from '@/lib/flip'
import { prefersReducedMotion } from '@/lib/motion'
import { stageSignal } from '@/features/stage/lib/signal'
import motionStyles from '@/styles/interface-motion.css?url&no-inline'

const REORDER = spring(380, 34, 570)

/** How much each item matches music, travel, food and sport. */
const WEIGHTS = [
  [1, 0.2, 0, 0],
  [0.2, 1, 0.5, 0],
  [0, 0.2, 1, 0],
  [0, 0.8, 0.1, 1],
  [0.6, 0.3, 0.9, 0],
]

const scoreOf = (id: number, liked: readonly number[]) =>
  liked.reduce((sum, tag) => sum + (WEIGHTS[id]?.[tag] ?? 0), 0) / Math.max(1, liked.length)

/** A small recommender the visitor can steer. The podium of the stage follows it. */
export default function TasteDemo({ live }: { live: boolean }) {
  preinit(motionStyles, { as: 'style' })
  const { t } = useLanguage()
  const [liked, setLiked] = useState<readonly number[]>([0])
  const [touched, setTouched] = useState(false)
  const motionSetting = useMotionSetting()
  const list = useRef<HTMLOListElement>(null)
  const positions = useRef(new Map<Element, number>())
  const ranked = t.taste.items
    .map((name, id) => ({ id, name, score: scoreOf(id, liked) }))
    .sort((a, b) => b.score - a.score || a.id - b.id)

  // Measure relative to the list: the project itself may still be sliding into view.
  const choose = useCallback((next: SetStateAction<readonly number[]>) => {
    const root = list.current

    if (root && !prefersReducedMotion()) {
      const top = root.getBoundingClientRect().top

      for (const row of root.children) {
        positions.current.set(row, row.getBoundingClientRect().top - top)
      }
    }

    setLiked(next)
  }, [])

  useLayoutEffect(() => {
    if (!list.current || !positions.current.size) {
      return
    }

    const top = list.current.getBoundingClientRect().top
    const moves = Array.from(positions.current, ([row, before]) => ({
      row,
      delta: before - (row.getBoundingClientRect().top - top),
    }))
    positions.current.clear()
    const animations = moves.map(({ row, delta }) => (delta ? flip(row, `translateY(${delta}px)`, REORDER) : undefined))

    return () => {
      for (const cancel of animations) {
        cancel?.()
      }
    }
  }, [liked])

  const toggle = (tag: number) => {
    setTouched(true)
    choose((now) => (now.includes(tag) ? now.filter((value) => value !== tag) : [...now, tag]))
  }

  useEffect(() => {
    stageSignal.taste = WEIGHTS.map((_, id) => scoreOf(id, liked))
  }, [liked])

  // Until the visitor chooses, the taste changes by itself.
  useEffect(() => {
    if (!live || touched || prefersReducedMotion()) {
      return
    }

    const timer = setTimeout(
      () => {
        const first = Math.floor(Math.random() * WEIGHTS[0]!.length)
        const second = Math.floor(Math.random() * WEIGHTS[0]!.length)

        choose(first === second ? [first] : [first, second])
      },
      2200 + Math.random() * 2600
    )

    return () => clearTimeout(timer)
  }, [live, touched, liked, motionSetting, choose])

  return (
    <div data-part="taste" inert={!live}>
      <fieldset>
        <legend>{t.taste.title}</legend>
        {t.taste.tags.map((name, tag) => (
          <button key={name} type="button" aria-pressed={liked.includes(tag)} onClick={() => toggle(tag)}>
            {name}
          </button>
        ))}
      </fieldset>
      <ol ref={list}>
        {ranked.map(({ id, name, score }) => (
          <li key={id}>
            <svg aria-hidden="true" width="100%" height="100%" transform={`scale(${score} 1)`} />
            <span>{name}</span>
          </li>
        ))}
      </ol>
      <small>{t.taste.note}</small>
    </div>
  )
}
