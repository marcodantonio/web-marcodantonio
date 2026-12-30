import { bindConsent } from '@/components/consent'
import { bindHeader } from './header'
import { bindDescent } from '@/features/descent/descent'
import { bindStage } from '@/features/stage/stage'
import { bindHome } from '@/features/home/home'
import { bindExplore } from '@/features/explore/explore'
import { getTranslations, type Lang } from '@/i18n'
import { localDestination, writeHistory } from '@/lib/browser-navigation'
import { homePath, missingPath, isExplore } from '@/lib/locale'
import { bindLanguage } from './language'
import { updateHead } from '@/lib/update-head'
import { REDUCED_MOTION } from '@/lib/motion'
import { bindPalette } from './palette'

/** Astro supplies inert, same-document scene templates. Never parse markup from a request. */
export function startSite() {
  const root = document.documentElement
  const scene = document.querySelector<HTMLElement>('[data-scene]')!
  let lang: Lang = root.lang === 'en' ? 'en' : 'it'
  const language = () => lang
  const copy = () => getTranslations(lang)
  let page = scene.dataset.scene!
  let path = page === 'missing' ? missingPath(lang) : location.pathname
  let shown = location.pathname

  const original = scene.cloneNode(true) as HTMLElement
  const initial = lang
  function snapshot(target: string, next: Lang) {
    if (target === original.dataset.scene && next === initial) {
      return original.cloneNode(true) as HTMLElement
    }

    const template = document.querySelector<HTMLTemplateElement>(
      'template[data-view="' + target + '"][data-lang="' + next + '"]'
    )!
    const view = document.createElement('div')
    view.append(document.importNode(template.content, true))

    return view
  }

  let header: ReturnType<typeof bindHeader> | undefined
  const { store } = bindPalette((preference) => header?.(lang, preference))
  const consent = bindConsent(language)
  const transition = bindDescent(path, copy, push)
  let life = new AbortController()
  let translate: (view: HTMLElement) => void
  let tools: typeof import('@/components/webmcp-tools') | undefined
  let stopTools: (() => void) | undefined
  function refresh(head = true) {
    header?.(lang, store.getSnapshot())
    transition(path)
    consent()

    if (head) {
      updateHead(path, lang)
    }

    stopTools?.()
    stopTools = tools?.bindTools(lang, path)
  }

  function mount() {
    const { signal } = life
    header = bindHeader(change, signal)
    refresh()

    if (page === 'explore') {
      translate = bindExplore(scene, language, store.getSnapshot, signal)
    } else {
      const stage = bindStage(scene, copy, signal)
      const home = page === 'home' ? bindHome(scene, language, signal) : undefined
      translate = (next) => {
        if (home) {
          home(next)
        } else {
          scene.querySelector('main')!.replaceChildren(...Array.from(next.querySelector('main')!.childNodes))
        }

        stage()
      }
    }
  }

  function recover() {
    life.abort()
    const failure = document.querySelector<HTMLTemplateElement>('template[data-failure]')!
    scene.replaceChildren(document.importNode(failure.content, true))
    const t = copy().crash
    scene.querySelector('h1')!.textContent = t.title
    scene.querySelector('p')!.textContent = t.sub
    const retry = scene.querySelector<HTMLButtonElement>('[data-retry]')!
    retry.firstChild!.textContent = t.retry
    retry.onclick = () => location.reload()
    document.querySelector<HTMLElement>('[data-part="descent"]')!.hidden = true
    retry.focus()
  }

  function push(href: string) {
    const url = localDestination(href)
    const target = isExplore(url.pathname) ? 'explore' : 'home'

    if (page === 'missing' || (target === 'home' && url.pathname !== homePath(lang))) {
      location.assign(url)
      return
    }

    cancel()
    try {
      const view = snapshot(target, lang)
      const frame = document.querySelector<HTMLTemplateElement>('template[data-frame="' + target + '"]')!
      const chrome = document.importNode(frame.content, true)
      writeHistory(url, 'push')
      path = shown = url.pathname
      life.abort()
      life = new AbortController()
      page = target
      scene.dataset.scene = page
      scene.replaceChildren(...Array.from(view.childNodes))
      document.querySelector('[data-part="site-header"]')!.replaceWith(chrome.querySelector('header')!)
      document.querySelector('[data-part="site-footer"]')?.remove()
      const footer = chrome.querySelector('footer')

      if (footer) {
        scene.after(footer)
      }

      mount()
    } catch {
      recover()
    }
  }

  const { change, cancel } = bindLanguage(
    language,
    () => path,
    (next, destination) => {
      lang = next
      path = destination
      shown = location.pathname
      try {
        translate(snapshot(page, lang))
        refresh(false)
      } catch {
        recover()
      }
    }
  )
  window.addEventListener('popstate', () => {
    cancel()

    if (location.pathname !== shown) {
      location.reload()
    }
  })
  try {
    mount()
    root.dataset.siteReady = ''
  } catch {
    recover()
  }

  function idle() {
    const motion = matchMedia(REDUCED_MOTION)
    let stop: (() => void) | undefined
    async function sync() {
      if (motion.matches) {
        stop?.()
        stop = undefined
        return
      }

      const { startSmoothScroll } = await import('@/lib/scroll-engine')

      if (!motion.matches) {
        stop ??= startSmoothScroll()
      }
    }

    motion.addEventListener('change', () => void sync())
    void sync()
    void import('@/components/webmcp-tools').then((module) => {
      tools = module
      stopTools = tools.bindTools(lang, path)
    })
  }

  if ('requestIdleCallback' in window) {
    requestIdleCallback(idle)
  } else {
    setTimeout(idle, 1200)
  }
}
