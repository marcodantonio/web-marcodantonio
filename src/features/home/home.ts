import { bindAsk } from './ask'
import { bindContact } from './contact'
import { bindName } from './hero'
import { bindTimeline } from './path'
import { bindProjects } from './projects'
import { bindTitle } from '@/features/stage/elastic-title'
import { stageSignal, SKILL_EVENT } from '@/features/stage/lib/signal'
import { REDUCED_MOTION } from '@/lib/motion'
import { getTranslations, type Language } from '@/i18n'

/** Change localized fragments while keeping the form controls, timeline and stage alive. */
export function bindHome(scene: HTMLElement, language: () => Language, signal: AbortSignal) {
  const copy = () => getTranslations(language())
  const selection = { liked: [0], touched: false }
  const timeline = bindTimeline(scene.querySelector('#experience')!)
  const projects = () => bindProjects(scene.querySelector('#projects')!, selection)
  let stopProjects = projects()
  const animate = () => Array.from(scene.querySelectorAll<HTMLElement>('h2[data-part="title"]'), bindTitle)
  let titles = animate()
  const name = scene.querySelector<HTMLElement>('#home h1')!
  let stopName = bindName(name)
  const question = scene.querySelector<HTMLInputElement>('#ask input')!
  const contact = bindContact(scene.querySelector('#contact form')!, copy, signal)
  bindAsk(scene.querySelector('#ask')!, language, signal)
  window.addEventListener(
    SKILL_EVENT,
    () => {
      scene
        .querySelectorAll<HTMLElement>('[data-skill]')
        .forEach((chip) => chip.toggleAttribute('data-lit', Number(chip.dataset.skill) === stageSignal.skill))
    },
    { signal }
  )
  function stopTitles() {
    for (const stop of titles) {
      stop?.()
    }
  }

  matchMedia(REDUCED_MOTION).addEventListener(
    'change',
    () => {
      stopName?.()
      stopTitles()
      stopName = bindName(name)
      titles = animate()
    },
    { signal }
  )
  signal.addEventListener(
    'abort',
    () => {
      stopName?.()
      stopTitles()
      stopProjects()
      timeline.dispose()
    },
    { once: true }
  )

  return (next: HTMLElement) => {
    stopProjects()
    stopTitles()
    const selectors = [
      '#home [data-part="hero-foot"]',
      '#about [data-part="copy"]',
      '#projects [data-part="projects"]',
      '#projects nav',
      '#experience ol',
      '#contact [data-part="copy"]',
      '#ask [data-part="copy"]',
    ]

    for (const selector of selectors) {
      scene.querySelector(selector)!.replaceWith(next.querySelector(selector)!)
    }

    for (const title of scene.querySelectorAll('h2[data-part="title"]')) {
      title.replaceWith(next.querySelector('#' + title.id)!)
    }

    const t = copy()
    scene.querySelectorAll<HTMLElement>('[data-category]').forEach((node) => {
      const category = node.dataset.category!
      node.textContent = t.skills.categories[category] ?? category
    })
    scene.querySelectorAll('#ask li button').forEach((button, index) => {
      button.textContent = t.ask.chips[index]!
    })
    question.placeholder = t.ask.placeholder
    question.setAttribute('aria-label', t.ask.placeholder)
    scene.querySelector('#ask form button')!.setAttribute('aria-label', t.ask.send)
    scene.querySelector('label[for="contact-email"]')!.textContent = t.contact.email
    scene.querySelector('label[for="contact-message"]')!.textContent = t.contact.message
    contact()
    timeline.refresh()
    stopProjects = projects()
    titles = animate()
  }
}
