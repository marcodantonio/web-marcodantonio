import { useEffect, useLayoutEffect, useRef } from 'react'
import ElasticTitle from '@/features/stage/elastic-title'
import { useLanguage } from '@/contexts/language-context'
import { usePortfolioImages } from '@/contexts/portfolio-images'
import { TEXT_SIDE } from '@/features/stage/lib/palette'
import { SKILL_EVENT, stageSignal } from '@/features/stage/lib/signal'

/** Each category is a machine on the canvas, and each skill is one part of it. Hover works both ways. */
export default function Skills() {
  const { t } = useLanguage()
  const { skills } = usePortfolioImages()
  const listRef = useRef<HTMLDivElement>(null)

  // Keep the original chips and their Three.js hover state when the language changes.
  useLayoutEffect(() => {
    listRef.current?.querySelectorAll<HTMLElement>('[data-category]').forEach((heading) => {
      const category = heading.dataset.category!
      const label = t.skills.categories[category] ?? category

      if (heading.textContent !== label) {
        heading.textContent = label
      }
    })
  }, [t.skills.categories])

  useEffect(() => {
    const light = () => {
      listRef.current?.querySelectorAll<HTMLElement>('[data-skill]').forEach((chip) => {
        chip.toggleAttribute('data-lit', Number(chip.dataset.skill) === stageSignal.skill)
      })
    }

    window.addEventListener(SKILL_EVENT, light)

    return () => window.removeEventListener(SKILL_EVENT, light)
  }, [])

  return (
    <section data-chapter="skills" id="skills" aria-labelledby="skills-title">
      <div ref={listRef} data-part="sheet" data-side={TEXT_SIDE.skills}>
        <ElasticTitle id="skills-title" text={t.skills.title} />
        {skills}
      </div>
    </section>
  )
}
