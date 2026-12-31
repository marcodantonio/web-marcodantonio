import { skillGroups } from '@/site'
import { hasWebGL2, watchThreeCanvas } from '@/lib/three-lifecycle'
import { subscribeScroll } from '@/lib/scroll-signal'
import type { Stage as Engine } from '@/features/stage/lib/engine'
import { CHAPTERS, INK, PALETTES, type Chapter } from '@/features/stage/lib/palette'
import { stageProgress } from '@/features/stage/lib/progress'
import { COIN_EVENT, GOLD, stageSignal } from '@/features/stage/lib/signal'
import { documentTheme, type ExplicitTheme as Theme } from '@/lib/theme-preference'
import { REDUCED_MOTION } from '@/lib/motion'
import type { Copy } from '@/i18n/resources'
import { bindTracker } from './tracker'
import { bindDetector } from './detector'

/** Skills in each category. */
const skillCounts = skillGroups.map((group) => group.skills.length)

function paintPage(theme: Theme, chapter: Chapter) {
  const root = document.documentElement
  const { ground, signal } = PALETTES[theme][chapter]

  root.style.setProperty('--ground', ground)
  root.style.setProperty('--signal', signal)
  root.style.setProperty('--ink', INK[theme])
  document.querySelectorAll("meta[name='theme-color']").forEach((meta) => meta.setAttribute('content', ground))
}

function trackChapters() {
  const chapters = Array.from(document.querySelectorAll<HTMLElement>('main [data-chapter]'))
  const [opening] = chapters

  if (!opening) {
    return
  }

  // A page can show one chapter alone, for example the 404 page.
  const first = CHAPTERS.indexOf(opening.dataset.chapter as Chapter)

  const measure = () => {
    const middle = window.innerHeight / 2
    const boxes = chapters.map((node) => node.getBoundingClientRect())

    stageSignal.progress =
      first +
      stageProgress(
        0,
        window.innerHeight,
        boxes.map((box) => box.top)
      )
    const at = Math.max(
      0,
      boxes.findLastIndex((box) => box.top <= middle)
    )
    const chapter = chapters[at]!.dataset.chapter as Chapter

    if (chapter !== stageSignal.chapter) {
      stageSignal.chapter = chapter
      paintPage(documentTheme(), chapter)
    }

    let group = -1
    let nearest = Infinity

    for (const node of chapters[at]!.querySelectorAll<HTMLElement>('[data-group]')) {
      const box = node.getBoundingClientRect()
      const gap = Math.abs(box.top + box.height / 2 - middle)

      if (gap < nearest) {
        ;[nearest, group] = [gap, Number(node.dataset.group)]
      }
    }

    stageSignal.group = group
  }

  const unsubscribe = subscribeScroll(measure)
  const resize = new ResizeObserver(measure)

  resize.observe(document.body)

  // A hovered category wins until the next scroll.
  const onOver = (event: PointerEvent) => {
    const node = (event.target as Element).closest?.<HTMLElement>('[data-group]')

    if (node) {
      stageSignal.group = Number(node.dataset.group)
    }
  }

  document.addEventListener('pointerover', onOver)

  return () => {
    unsubscribe()
    resize.disconnect()
    document.removeEventListener('pointerover', onOver)
  }
}
/** One live stage, including the 2D fallback for devices that lose WebGL. */
export function bindStage(scene: HTMLElement, copy: () => Copy, signal: AbortSignal) {
  const latest = { theme: documentTheme(), word: scene.dataset.scene === 'missing' ? '404' : copy().stage.word }
  let engine: Engine | undefined
  let flat = false
  let release: (() => void) | undefined
  const root = document.documentElement
  const stopTracking = trackChapters()
  const stopBoxes = bindTracker(scene.querySelector('[data-part="tracker"]')!, copy)
  const stopPointer = bindDetector(scene.querySelector(':scope > [data-part="detector"]')!, copy)
  const purse = scene.querySelector<HTMLElement>('[data-part="purse"]')!
  let timer = 0
  let coins = 0
  function showCoins() {
    if (!coins) {
      return
    }

    const strong = document.createElement('strong')
    strong.textContent = coins + '/' + GOLD
    purse.replaceChildren(strong, coins === GOLD ? copy().coins.done : copy().coins.goal)
  }

  window.addEventListener(
    COIN_EVENT,
    () => {
      coins = ((stageSignal.coins - 1) % GOLD) + 1
      showCoins()
      purse.dataset.on = 'true'
      clearTimeout(timer)
      timer = window.setTimeout(() => delete purse.dataset.on, 4500)
    },
    { signal }
  )
  function update() {
    latest.theme = documentTheme()
    latest.word = scene.dataset.scene === 'missing' ? '404' : copy().stage.word
    paintPage(latest.theme, stageSignal.chapter)
    engine?.setTheme(latest.theme)
    engine?.setWord(latest.word)
    showCoins()
  }

  function fallback() {
    if (signal.aborted) {
      return
    }

    if (flat) {
      root.dataset.stage = 'off'
      return
    }

    flat = true
    restart()
  }

  function restart() {
    release?.()
    const previous = scene.querySelector<HTMLCanvasElement>('[data-part="stage"]')!
    const canvas = previous.cloneNode(false) as HTMLCanvasElement

    if (release) {
      previous.replaceWith(canvas)
    }

    const front = scene.querySelector<HTMLCanvasElement>('[data-part="stage-front"]')!
    const releaseCanvas = release ? canvas : previous
    const life = watchThreeCanvas(releaseCanvas, fallback)
    const tryWebGL = !flat && hasWebGL2()
    release = () => {
      life.dispose()
      engine?.dispose()
      engine = undefined
      delete root.dataset.stage
    }

    const start = async () => {
      const [{ createStage }, webgl] = await Promise.all([
        import('@/features/stage/lib/engine'),
        // The engine includes the 2D painter and can start even when the WebGL module fails to load.
        tryWebGL ? import('@/features/stage/lib/scenery').catch(() => null) : null,
        // A space matches several subsets. Load the greeting and let drawWord use the CSS fallback on failure.
        document.fonts
          .load(
            '900 100px ' + (getComputedStyle(root).getPropertyValue('--type-display').trim() || 'sans-serif'),
            latest.word
          )
          .catch(() => undefined),
      ])

      if (life.signal.aborted) {
        return
      }

      const instance = await createStage({
        canvas: releaseCanvas,
        front,
        webgl: webgl?.createScenery,
        ...latest,
        skills: skillCounts,
        still: life.motion.matches,
      })

      if (life.signal.aborted) {
        return instance.dispose()
      }

      engine = instance
      engine.setTheme(latest.theme)
      engine.setWord(latest.word)
      root.dataset.stage = 'on'
    }

    start().catch(() => {
      if (life.signal.aborted) {
        return
      }

      if (tryWebGL) {
        fallback()
      } else {
        root.dataset.stage = 'off'
      }
    })
  }

  update()
  restart()
  window.addEventListener('portfolio:theme', update, { signal })
  matchMedia(REDUCED_MOTION).addEventListener('change', restart, { signal })
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(timer)
      stopTracking?.()
      stopBoxes()
      stopPointer?.()
      release?.()
    },
    { once: true }
  )

  return update
}
