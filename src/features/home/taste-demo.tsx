import { useEffect, useState } from 'react'
import { motion, MotionConfig } from 'motion/react'
import { useLanguage } from '@/contexts/language-context'
import { useMotionSetting } from '@/hooks/use-motion-setting'
import { prefersReducedMotion } from '@/lib/motion'
import { stageSignal } from '@/features/stage/lib/signal'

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
  const { t } = useLanguage()
  const [liked, setLiked] = useState<readonly number[]>([0])
  const [touched, setTouched] = useState(false)
  const motionSetting = useMotionSetting()
  const ranked = t.taste.items
    .map((name, id) => ({ id, name, score: scoreOf(id, liked) }))
    .sort((a, b) => b.score - a.score || a.id - b.id)

  const toggle = (tag: number) => {
    setTouched(true)
    setLiked((now) => (now.includes(tag) ? now.filter((value) => value !== tag) : [...now, tag]))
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

        setLiked(first === second ? [first] : [first, second])
      },
      2200 + Math.random() * 2600
    )

    return () => clearTimeout(timer)
  }, [live, touched, liked, motionSetting])

  return (
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
      <div data-part="taste" inert={!live}>
        <fieldset>
          <legend>{t.taste.title}</legend>
          {t.taste.tags.map((name, tag) => (
            <button key={name} type="button" aria-pressed={liked.includes(tag)} onClick={() => toggle(tag)}>
              {name}
            </button>
          ))}
        </fieldset>
        <ol>
          {ranked.map(({ id, name, score }) => (
            <motion.li layout key={id}>
              <motion.i aria-hidden="true" initial={false} animate={{ scaleX: score }} />
              <span>{name}</span>
            </motion.li>
          ))}
        </ol>
        <small>{t.taste.note}</small>
      </div>
    </MotionConfig>
  )
}
