import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/contexts/language-context'
import { useNavigation } from '@/contexts/navigation-context'
import { useTheme } from '@/contexts/theme-context'
import { type Act, director } from '@/features/descent/lib/director'
import { watchPull } from '@/features/descent/lib/pull'
import { explorePath, homePath, isExplore } from '@/lib/locale'
import { useMotionSetting } from '@/hooks/use-motion-setting'
import { prefersReducedMotion } from '@/lib/motion'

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

/** The long way between the site and the map below it. It lives above both pages, so a change of page does not stop it. */
export default function Descent() {
  const { t } = useLanguage()
  const { theme } = useTheme()
  const { path, navigation } = useNavigation()
  const motionSetting = useMotionSetting()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const metersRef = useRef<HTMLElement>(null)
  const barRef = useRef<HTMLProgressElement>(null)
  const pathRef = useRef(path)
  const hrefRef = useRef('')
  // A visitor can open the map directly: then the clouds are the first thing.
  const [act, setAct] = useState<Act>(isExplore(path) ? 'wait' : 'off')

  useEffect(() => {
    director.setTheme(theme)
  }, [theme])

  useEffect(() => {
    const before = pathRef.current

    pathRef.current = path

    if (isExplore(path) && !isExplore(before) && director.act === 'off') {
      director.cloud()
    }

    if (!isHome(path) || director.act !== 'up') {
      return
    }

    // Two frames: the chapters measure themselves, then the page moves.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        showChapter(hrefRef.current)
        window.history.replaceState(null, '', hrefRef.current)
        director.arrive()
      })
    })

    return () => cancelAnimationFrame(frame)
  }, [path])

  useEffect(() => {
    const canvas = canvasRef.current
    const root = document.documentElement

    if (!canvas) {
      return
    }

    const still = prefersReducedMotion()
    const unmount = director.mount(
      canvas,
      {
        onAct: setAct,
        // Without the chapter: the page goes there when it is on screen.
        onCover: (href) => navigation.push(href.split('#')[0]!),
        onMeters(meters) {
          if (metersRef.current && barRef.current) {
            metersRef.current.textContent = String(meters)
            barRef.current.value = 1000 - Math.min(1000, meters)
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
      { still, first: isExplore(pathRef.current) ? 'wait' : 'off' }
    )

    if (still) {
      return unmount
    }

    const stop = watchPull({
      ready: () => isHome(pathRef.current) && (director.act === 'off' || director.act === 'pull'),
      onPull(part, x) {
        navigation.prefetch(explorePath(root.lang === 'en' ? 'en' : 'it'))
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

      const href = anchor.pathname + anchor.hash

      if (isHome(pathRef.current) && isExplore(anchor.pathname)) {
        event.preventDefault()
        director.dive(href)
      } else if (isExplore(pathRef.current) && isHome(anchor.pathname)) {
        event.preventDefault()
        hrefRef.current = href
        director.climb(href)
      }
    }

    document.addEventListener('click', onClick)

    return () => {
      document.removeEventListener('click', onClick)
      stop()
      unmount()
    }
  }, [navigation, motionSetting])

  return (
    <div data-part="descent" data-act={act}>
      <canvas ref={canvasRef} aria-hidden="true" />
      <p data-part="tug" aria-hidden="true">
        {t.explore.tug}
      </p>
      <section data-part="altitude" aria-label={t.explore.loading}>
        <p aria-hidden="true">
          <strong ref={metersRef}>1000</strong> m
        </p>
        <progress ref={barRef} max={1000} defaultValue={0} aria-label={t.explore.loading} />
        <p role="status">{act === 'wait' ? t.explore.loading : ''}</p>
      </section>
    </div>
  )
}
