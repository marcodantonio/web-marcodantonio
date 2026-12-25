import { useEffect, useRef } from 'react'
import ElasticTitle from '@/features/stage/elastic-title'
import { useLanguage } from '@/contexts/language-context'
import { skillGroups } from '@/site'
import { TEXT_SIDE } from '@/features/stage/lib/palette'
import { SKILL_EVENT, stageSignal } from '@/features/stage/lib/signal'

/** Position of the first skill of each category among all skills. */
const starts = skillGroups.map((_, at) => skillGroups.slice(0, at).reduce((sum, group) => sum + group.skills.length, 0))

/** Each category is a machine on the canvas, and each skill is one part of it. Hover works both ways. */
export default function Skills() {
  const { t } = useLanguage()
  const listRef = useRef<HTMLUListElement>(null)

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
      <div data-part="sheet" data-side={TEXT_SIDE.skills}>
        <ElasticTitle id="skills-title" text={t.skills.title} />
        <ul ref={listRef} data-part="skills">
          {skillGroups.map((group, index) => (
            <li key={group.category} data-group={index}>
              <h3>{t.skills.categories[group.category] ?? group.category}</h3>
              <ul data-part="skill-list">
                {group.skills.map((skill, at) => (
                  <li key={skill} data-skill={starts[index]! + at}>
                    {skill}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
