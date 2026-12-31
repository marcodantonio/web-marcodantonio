import { type Act, director } from '@/features/descent/lib/director'
import { watchPull } from '@/features/descent/lib/pull'
import { explorePath, homePath, isExplore } from '@/lib/locale'
import { prefersReducedMotion, REDUCED_MOTION } from '@/lib/motion'
import type { Copy } from '@/i18n/resources'
import { documentTheme } from '@/lib/theme-preference'

const isHome = (path: string) => path === homePath('it') || path === homePath('en')

/** Moves the page to the chapter of a link before anybody sees it. */
function showChapter(href: string) {
  const id = href.split('#')[1]
  const target = id && document.getElementById(id)

  if (target) {
    target.scrollIntoView({ behavior: 'instant' })
  } else {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
  }
}

/** The transition canvas stays mounted while the site changes scene. */
export function bindDescent(path: string, copy: () => Copy, push: (href: string) => void) {
  const panel = document.querySelector<HTMLElement>('[data-part="descent"]')!
  const canvas = panel.querySelector('canvas')!
  const metersLabel = panel.querySelector('strong')!
  const bar = panel.querySelector('progress')!
  let href = ''
  let frame = 0
  function setAct(act: Act) {
    panel.dataset.act = act
    panel.querySelector('[role="status"]')!.textContent = act === 'wait' ? copy().explore.loading : ''
  }

  function update(next: string) {
    cancelAnimationFrame(frame)
    const before = path
    path = next
    const text = copy().explore
    panel.querySelector('[data-part="tug"]')!.textContent = text.tug
    panel.querySelector('section')!.setAttribute('aria-label', text.loading)
    bar.setAttribute('aria-label', text.loading)
    setAct(director.act)

    if (isExplore(path) && !isExplore(before) && director.act === 'off') {
      director.cloud()
    }

    if (!isHome(path) || director.act !== 'up') {
      return
    }

    // Two frames: the chapters measure themselves, then the page moves.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        showChapter(href)
        window.history.replaceState(null, '', href)
        director.arrive()
      })
    })
  }

  function mount() {
    const root = document.documentElement
    const still = prefersReducedMotion()
    const unmount = director.mount(
      canvas,
      {
        onAct: setAct,
        // Without the chapter: the page goes there when it is on screen.
        onCover: (href) => push(href.split('#')[0]!),
        onMeters(meters) {
          if (metersLabel && bar) {
            metersLabel.textContent = String(meters)
            bar.value = 1000 - Math.min(1000, meters)
          }
        },
        onLift(pixels) {
          if (pixels) {
            root.style.setProperty('--lift-page', `${-pixels}px`)
            root.dataset.pull = ''
          } else {
            root.style.removeProperty('--lift-page')
            delete root.dataset.pull
          }
        },
      },
      { still, first: isExplore(path) ? 'wait' : 'off' }
    )

    if (still) {
      return unmount
    }

    const stop = watchPull({
      ready: () => isHome(path) && (director.act === 'off' || director.act === 'pull'),
      onPull(part, x) {
        void import('@/features/explore/lib/engine').catch(() => undefined)
        director.pull(part, x)
      },
      onRelease: director.release,
      onTear: (x) => director.dive(explorePath(root.lang === 'en' ? 'en' : 'it'), x),
    })

    /** The links between both pages take the long way. */
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element).closest?.('a')

      if (
        !anchor ||
        event.defaultPrevented ||
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        anchor.origin !== location.origin
      ) {
        return
      }

      const target = anchor.pathname + anchor.hash

      if (isHome(path) && isExplore(anchor.pathname)) {
        event.preventDefault()
        director.dive(target)
      } else if (isExplore(path) && isHome(anchor.pathname)) {
        event.preventDefault()
        href = target
        director.climb(href)
      }
    }

    document.addEventListener('click', onClick)

    return () => {
      document.removeEventListener('click', onClick)
      stop()
      unmount()
    }
  }

  const theme = () => director.setTheme(documentTheme())
  window.addEventListener('portfolio:theme', theme)
  theme()
  let stop = mount()
  matchMedia(REDUCED_MOTION).addEventListener('change', () => {
    stop()
    stop = mount()
  })

  return update
}
