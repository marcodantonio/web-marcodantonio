import { Fragment, useLayoutEffect, useRef } from 'react'
import { preinit } from 'react-dom'
import { useLanguage } from '@/contexts/language-context'
import { usePortfolioImages } from '@/contexts/portfolio-images'
import { bindTaste, type TasteSelection } from '@/features/home/taste-demo'
import ElasticTitle from '@/features/stage/elastic-title'
import { TEXT_SIDE } from '@/features/stage/lib/palette'
import { stageSignal } from '@/features/stage/lib/signal'
import { REDUCED_MOTION } from '@/lib/motion'
import { subscribeScroll } from '@/lib/scroll-signal'
import motionStyles from '@/styles/interface-motion.css?url&no-inline'

/** Pinned worlds take equal scroll distances. Listed worlds follow the closest text. */
function currentProject(section: HTMLElement, items: HTMLElement[], pinned: boolean) {
  if (pinned) {
    const box = section.getBoundingClientRect()
    const at = -box.top / Math.max(1, box.height - window.innerHeight)

    return Math.min(items.length - 1, Math.max(0, Math.floor(at * items.length)))
  }

  const middle = window.innerHeight / 2
  const gaps = items.map((item) => {
    const box = item.getBoundingClientRect()

    return Math.max(box.top - middle, middle - box.bottom, 0)
  })

  return gaps.indexOf(Math.min(...gaps))
}

/** Bind only the currently mounted translation, including after a return from Explore. */
function bindProjects(section: HTMLElement, selection: TasteSelection) {
  const pin = section.querySelector<HTMLElement>('[data-part="pin"]')!
  const items = Array.from(pin.querySelectorAll<HTMLElement>('[data-part="project"]'))
  const stops = pin.querySelectorAll<HTMLButtonElement>('[data-part="stops"] button')
  const demo = pin.querySelector<HTMLElement>('[data-part="taste"]')!
  const taste = bindTaste(demo, selection)
  const events = new AbortController()
  let active = -1

  for (const [index, button] of stops.entries()) {
    const visit = () => {
      const top = section.getBoundingClientRect().top + window.scrollY

      window.scrollTo({
        top: top + ((index + 0.5) / items.length) * (section.offsetHeight - window.innerHeight),
        behavior: 'instant',
      })
    }

    button.addEventListener('click', visit, { signal: events.signal })
  }

  let wasPinned: boolean | undefined
  function sync() {
    const pinned = getComputedStyle(items[0]!).position === 'absolute'
    const next = currentProject(section, items, pinned)

    if (active === next && pinned === wasPinned) {
      return
    }

    wasPinned = pinned
    active = next
    stageSignal.project = active
    pin.dataset.side = items[active]!.dataset.side!

    for (const [index, item] of items.entries()) {
      item.dataset.state = index === active ? 'active' : index < active ? 'past' : 'next'
      const button = stops[index]!

      if (index === active) {
        button.setAttribute('aria-current', 'step')
      } else {
        button.removeAttribute('aria-current')
      }
    }

    taste.setLive(items[active]!.contains(demo), pinned)
  }

  window.matchMedia(REDUCED_MOTION).addEventListener('change', sync, { signal: events.signal })
  const unsubscribe = subscribeScroll(sync)

  return () => {
    unsubscribe()
    events.abort()
    taste.dispose()
  }
}

/** Keep the elastic heading in the shared scene and the project content in Astro. */
export default function Projects() {
  preinit(motionStyles, { as: 'style' })
  const { lang, t } = useLanguage()
  const { projectsIt, projectsEn } = usePortfolioImages()
  const sectionRef = useRef<HTMLElement>(null)

  // The translated slot remounts, but the visitor's selection belongs to the project.
  const selection = useRef<TasteSelection>({ liked: [0], touched: false })
  useLayoutEffect(() => bindProjects(sectionRef.current!, selection.current), [lang])

  return (
    <section ref={sectionRef} data-chapter="projects" id="projects" aria-labelledby="projects-title">
      <div data-part="pin" data-side={TEXT_SIDE.projects}>
        <ElasticTitle id="projects-title" text={t.projects.title} />
        <Fragment key={lang}>{lang === 'it' ? projectsIt : projectsEn}</Fragment>
      </div>
    </section>
  )
}
