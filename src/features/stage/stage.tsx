import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/contexts/language-context'
import { useTheme } from '@/contexts/theme-context'
import { skillGroups } from '@/site'
import { useMotionSetting } from '@/hooks/use-motion-setting'
import { hasWebGL2, watchThreeCanvas } from '@/lib/three-lifecycle'
import { subscribeScroll } from '@/lib/scroll-signal'
import type { Stage as Engine } from '@/features/stage/lib/engine'
import { CHAPTERS, INK, PALETTES, type Chapter } from '@/features/stage/lib/palette'
import { stageProgress } from '@/features/stage/lib/progress'
import { stageSignal } from '@/features/stage/lib/signal'
import type { Theme } from '@/lib/theme'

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

/** The 3D body behind the whole page, and the link between scroll and scene. */
export default function Stage({ word: fixed }: { word?: string | undefined }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frontRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const { theme } = useTheme()
  const { t } = useLanguage()
  const word = fixed ?? t.stage.word
  const [flat, setFlat] = useState(false)
  const motionSetting = useMotionSetting()
  const latest = useRef({ theme, word })

  useEffect(() => {
    latest.current = { theme, word }
    paintPage(theme, stageSignal.chapter)
    engineRef.current?.setTheme(theme)
    engineRef.current?.setWord(word)
  }, [theme, word])

  useEffect(() => {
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
        paintPage(latest.current.theme, chapter)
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
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const front = frontRef.current

    if (!canvas || !front) {
      return
    }

    const life = watchThreeCanvas(canvas, () => setFlat(true))
    const tryWebGL = !flat && hasWebGL2()
    const root = document.documentElement

    const start = async () => {
      const [{ createStage }, webgl] = await Promise.all([
        import('@/features/stage/lib/engine'),
        // The engine includes the 2D painter and can start even when the WebGL module fails to load.
        tryWebGL ? import('@/features/stage/lib/scenery').catch(() => null) : null,
        // A space matches several subsets. Load the greeting and let drawWord use the CSS fallback on failure.
        document.fonts
          .load(
            '900 100px ' + (getComputedStyle(root).getPropertyValue('--type-display').trim() || 'sans-serif'),
            latest.current.word
          )
          .catch(() => undefined),
      ])

      if (life.signal.aborted) {
        return
      }

      const engine = await createStage({
        canvas,
        front,
        webgl: webgl?.createScenery,
        ...latest.current,
        skills: skillCounts,
        still: life.motion.matches,
      })

      if (life.signal.aborted) {
        return engine.dispose()
      }

      engineRef.current = engine
      engine.setTheme(latest.current.theme)
      engine.setWord(latest.current.word)
      root.dataset.stage = 'on'
    }

    start().catch(() => {
      if (life.signal.aborted) {
        return
      }

      if (tryWebGL) {
        setFlat(true)
      } else {
        root.dataset.stage = 'off'
      }
    })

    return () => {
      life.dispose()
      engineRef.current?.dispose()
      engineRef.current = null
      delete root.dataset.stage
    }
  }, [motionSetting, flat])

  return (
    <>
      <canvas key={flat ? 'sketch' : 'solid'} ref={canvasRef} data-part="stage" aria-hidden="true" />
      <canvas ref={frontRef} data-part="stage-front" aria-hidden="true" width={0} height={0} />
    </>
  )
}
