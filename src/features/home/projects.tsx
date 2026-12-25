import { useEffect, useRef, useState } from 'react'
import TasteDemo from '@/features/home/taste-demo'
import ElasticTitle from '@/features/stage/elastic-title'
import { useLanguage } from '@/contexts/language-context'
import { projectTags } from '@/site'
import { subscribeScroll } from '@/lib/scroll-signal'
import { type Side, TEXT_SIDE } from '@/features/stage/lib/palette'
import { stageSignal } from '@/features/stage/lib/signal'

/** The project whose world follows the taste of the visitor. */
const TASTE = 3

/** Each project puts its text on the other side. The engine turns the worlds in the same order. */
const sideOf = (index: number): Side => (index % 2 ? 'left' : TEXT_SIDE.projects)

/** One small world for each project. Scrolling or the list below changes the world. */
export default function Projects() {
  const { lang, t } = useLanguage()
  const sectionRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const [active, setActive] = useState(0)
  const count = t.projects.items.length

  useEffect(
    () =>
      subscribeScroll(() => {
        const section = sectionRef.current
        const list = listRef.current

        if (!section || !list) {
          return
        }

        if (getComputedStyle(list.firstElementChild!).position === 'absolute') {
          const box = section.getBoundingClientRect()
          const at = -box.top / Math.max(1, box.height - window.innerHeight)

          setActive(Math.min(count - 1, Math.max(0, Math.floor(at * count))))

          return
        }

        // The world changes halfway between two texts, also when one text is much longer.
        const middle = window.innerHeight / 2
        const gaps = Array.from(list.children, (node) => {
          const box = node.getBoundingClientRect()

          return Math.max(box.top - middle, middle - box.bottom, 0)
        })

        setActive(gaps.indexOf(Math.min(...gaps)))
      }),
    [count]
  )

  useEffect(() => {
    stageSignal.project = active
  }, [active])

  const visit = (index: number) => {
    // The page moves at once, so only one world flies in.
    const section = sectionRef.current!
    const top = section.getBoundingClientRect().top + window.scrollY

    window.scrollTo({
      top: top + ((index + 0.5) / count) * (section.offsetHeight - window.innerHeight),
      behavior: 'instant',
    })
  }

  return (
    <section ref={sectionRef} data-chapter="projects" id="projects" aria-labelledby="projects-title">
      <div data-part="pin" data-side={sideOf(active)}>
        <ElasticTitle id="projects-title" text={t.projects.title} />
        <ol ref={listRef} data-part="projects">
          {t.projects.items.map((project, index) => {
            const state = index === active ? 'active' : index < active ? 'past' : 'next'

            return (
              <li key={index} data-part="project" data-state={state} data-side={sideOf(index)}>
                <h3>{project.title}</h3>
                <div key={lang} data-part="copy">
                  <p>{project.description}</p>
                  {index === TASTE ? (
                    <TasteDemo live={state === 'active'} />
                  ) : (
                    <dl>
                      <dt>{t.projects.role}</dt>
                      <dd>{project.role}</dd>
                      <dt>{t.projects.output}</dt>
                      <dd>{project.output}</dd>
                    </dl>
                  )}
                </div>
                <ul data-part="tags">
                  {projectTags[index]?.map((tag) => (
                    <li key={tag}>{tag}</li>
                  ))}
                </ul>
              </li>
            )
          })}
        </ol>
        <nav data-part="stops" aria-label={t.projects.title}>
          {t.projects.items.map(({ short }, index) => (
            <button
              key={index}
              type="button"
              aria-label={short}
              aria-current={index === active ? 'step' : undefined}
              onClick={() => visit(index)}
            >
              <span>{short}</span>
            </button>
          ))}
        </nav>
      </div>
    </section>
  )
}
