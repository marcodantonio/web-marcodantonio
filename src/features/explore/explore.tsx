import { useCallback, useEffect, useRef, useState } from 'react'
import { Users } from '@/components/ui/icons'
import Help from '@/features/explore/help'
import Hud from '@/features/explore/hud'
import MissionEnd from '@/features/explore/mission-end'
import Missions from '@/features/explore/missions'
import Photo from '@/features/explore/photo'
import PlaceCard from '@/features/explore/place-card'
import Places from '@/features/explore/places'
import Result from '@/features/explore/result'
import Status from '@/features/explore/status'
import Toolbar from '@/features/explore/toolbar'
import { useLanguage } from '@/contexts/language-context'
import { usePortfolioImages } from '@/contexts/portfolio-images'
import { useTheme } from '@/contexts/theme-context'
import { director } from '@/features/descent/lib/director'
import type { Sky } from '@/features/explore/lib/atmosphere'
import type { Explorer, Hud as HudState } from '@/features/explore/lib/engine'
import type { MissionId } from '@/features/explore/lib/missions'
import type { Game } from '@/features/explore/lib/scores'
import { PLACES, type PlaceId } from '@/features/explore/lib/world'
import { useMotionSetting } from '@/hooks/use-motion-setting'
import { watchThreeCanvas } from '@/lib/three-lifecycle'
import { INK, PALETTES, type Chapter } from '@/features/stage/lib/palette'

/** Each place has the page colors of a chapter. */
const COLORS: Record<PlaceId, Chapter> = {
  welcome: 'home',
  about: 'about',
  projects: 'projects',
  path: 'path',
  education: 'ask',
  skills: 'skills',
  tesla: 'home',
  dance: 'path',
  contact: 'contact',
}

/** The page takes this much of the red of the evening and of the volcano, in percent. White words need a darker page. */
const RED = { light: { evening: 64, fire: 74 }, dark: { evening: 30, fire: 26 } }

/** On a tall window the cards come from the lower edge. The style sheet has the same line. */
const TALL = '(max-width: 899px) and (orientation: portrait)'

/** The map of blocks, with a small Marco who walks on it. Without 3D, a picture and the same texts stay. */
export default function Explore() {
  const { t } = useLanguage()
  const { map } = usePortfolioImages()
  const { theme, preference, lend } = useTheme()
  const motionSetting = useMotionSetting()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const labelsRef = useRef<HTMLUListElement>(null)
  const stickRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<HTMLCanvasElement>(null)
  const arrowRef = useRef<HTMLElement>(null)
  const flagRef = useRef<HTMLElement>(null)
  const engineRef = useRef<Explorer | null>(null)
  const [state, setState] = useState<'loading' | 'on' | 'off'>('loading')
  const [hud, setHud] = useState<HudState | null>(null)
  const [result, setResult] = useState<{ game: Game; value: number } | null>(null)
  const [place, setPlace] = useState<PlaceId | null>(null)
  const [overview, setOverview] = useState(true)
  const [open, setOpen] = useState(false)
  /** False until the first fall from the clouds ends. */
  const [landed, setLanded] = useState(false)
  const [hint, setHint] = useState<PlaceId | null>(null)
  const [sky, setSky] = useState<Sky | null>(null)
  const [mission, setMission] = useState<MissionId | null>(null)
  const [photo, setPhoto] = useState(false)
  const [sounds, setSounds] = useState(true)
  const walks = state === 'on' && !overview && !photo
  const shown = open && !photo && !hud?.game && (walks || state === 'off') ? place : null
  const chart = state === 'off' ? !shown : overview && (landed || state === 'loading')

  useEffect(() => {
    const canvas = canvasRef.current
    const labels = labelsRef.current
    const stick = stickRef.current
    const radar = chartRef.current
    const arrow = arrowRef.current
    const flag = flagRef.current

    if (!canvas || !labels || !stick || !radar || !arrow || !flag) {
      return
    }

    const fallback = () => {
      director.onLeave(null)
      engineRef.current?.dispose()
      engineRef.current = null
      setState('off')
      director.open(() => undefined)
    }

    const life = watchThreeCanvas(canvas, fallback)

    import('@/features/explore/lib/engine')
      .then(({ createExplorer }) =>
        createExplorer({
          canvas,
          stick,
          chart: radar,
          arrow,
          flag,
          labels: Array.from(labels.children) as HTMLElement[],
          still: life.motion.matches,
          // The last part is for the first drawing.
          onLoad: (part) => director.report(part * 0.92),
          quiet: director.quiet,
          onHud: setHud,
          onEnd: (game, value) => setResult({ game, value }),
          onDone: setMission,
          onSky: setSky,
          onPhoto: () => setPhoto(true),
          onPlace: (next, chosen) => {
            setPlace(next)
            setOpen(chosen)
          },
          onOverview: (on) => {
            setOverview(on)
            setLanded(true)
          },
        })
      )
      .then((engine) => {
        if (life.signal.aborted) {
          return engine.dispose()
        }

        engineRef.current = engine
        setSounds(engine.sounds)
        setState('on')
        director.onLeave(engine.leave)
        director.open(engine.start)
      })
      .catch(() => {
        if (!life.signal.aborted) {
          life.dispose()
          fallback()
        }
      })

    return () => {
      life.dispose()
      director.onLeave(null)
      engineRef.current?.dispose()
      engineRef.current = null
      setState('loading')
      setHud(null)
      setPlace(null)
      setOverview(true)
      setLanded(false)
      setSky(null)
      setPhoto(false)
    }
  }, [motionSetting])

  useEffect(() => {
    const root = document.documentElement
    const { ground, signal } = PALETTES[theme][COLORS[(!overview && place) || 'welcome']]

    // The page has the color of the sky, so the end of the sea is never a line.
    root.style.setProperty(
      '--ground',
      `color-mix(in oklab, color-mix(in oklab, ${ground}, #ffa06e ${(sky?.dusk ?? 0) * RED[theme].evening}%), #ff7048 ${(sky?.ember ?? 0) * RED[theme].fire}%)`
    )
    root.style.setProperty('--signal', signal)
    root.style.setProperty('--ink', INK[theme])
    document.querySelectorAll("meta[name='theme-color']").forEach((meta) => meta.setAttribute('content', ground))
  }, [theme, place, overview, sky])

  useEffect(() => {
    engineRef.current?.setLight(preference, theme)
  }, [preference, theme, state])

  // At night the page is dark too, but a visitor who chose a theme keeps it.
  useEffect(() => lend(sky?.theme ?? null), [sky?.theme, lend])
  useEffect(() => () => lend(null), [lend])

  useEffect(() => {
    engineRef.current?.setPhoto(photo)
  }, [photo])

  const leavePhoto = useCallback(() => setPhoto(false), [])

  useEffect(() => {
    const tall = window.matchMedia(TALL)
    /** Moves the middle of the drawing to the part that stays free. */
    const shift = () => {
      const covers = shown !== null || (chart && landed)

      engineRef.current?.setShift(
        covers && !tall.matches ? 190 : 0,
        covers && tall.matches ? window.innerHeight * -0.19 : 0
      )
    }

    shift()
    tall.addEventListener('change', shift)

    return () => tall.removeEventListener('change', shift)
  }, [shown, chart, landed, state])

  useEffect(() => {
    const onKey = ({ code, target, repeat, metaKey, ctrlKey, altKey }: KeyboardEvent) => {
      // Fields and open dialogs keep their keys.
      if (
        repeat ||
        metaKey ||
        ctrlKey ||
        altKey ||
        (target as Element).closest?.('input, dialog') ||
        document.querySelector(':popover-open, dialog[open]')
      ) {
        return
      }

      if (code === 'KeyI' && walks) {
        setOpen(!open)
      } else if (code === 'Escape' && shown) {
        setOpen(false)
      } else if (code === 'Escape' && chart && landed) {
        engineRef.current?.setOverview(false)
      }
    }

    window.addEventListener('keydown', onKey)

    return () => window.removeEventListener('keydown', onKey)
  }, [walks, open, shown, chart, landed])

  const go = (id: PlaceId) => {
    setHint(null)

    if (engineRef.current) {
      engineRef.current.go(id)
    } else {
      setPlace(id)
      setOpen(true)
    }
  }

  return (
    <main id="content" data-part="explore" data-state={state} data-photo={photo || undefined} tabIndex={-1}>
      <canvas ref={canvasRef} aria-hidden="true" />
      {state === 'off' && <img {...map} alt={t.explore.picture} decoding="async" />}
      {/* The list of the places does the same, so these are for the pointer only. */}
      <ul ref={labelsRef} data-part="signs" data-large={overview || undefined} aria-hidden="true">
        {PLACES.map((id) => (
          <li key={id} hidden data-lit={hint === id || undefined}>
            <button type="button" tabIndex={-1} onClick={() => go(id)}>
              {t.explore.places[id].name}
            </button>
          </li>
        ))}
      </ul>
      <Places
        shown={chart}
        off={state === 'off'}
        here={place}
        onGo={go}
        onHint={setHint}
        onClose={() => engineRef.current?.setOverview(false)}
      />
      <div data-part="status">
        {shown ? (
          <PlaceCard key={shown} id={shown} onClose={() => setOpen(false)} />
        ) : (
          walks &&
          hud &&
          !hud.game && (
            <Status
              place={place}
              quest={hud.quest}
              onRead={() => setOpen(true)}
              onStop={() => engineRef.current?.setMission(null)}
            />
          )
        )}
      </div>
      <aside data-part="radar" data-on={walks || undefined} aria-label={t.explore.map}>
        <button type="button" aria-label={t.explore.enlarge} onClick={() => engineRef.current?.setOverview(true)}>
          <canvas ref={chartRef} />
          <b ref={flagRef} hidden />
          <i ref={arrowRef} />
        </button>
        {hud && (
          <p>
            <span title={t.explore.coins}>
              <i data-part="coin" aria-hidden="true" />
              <span>{t.explore.coins}</span>
              {hud.coins}/{hud.whole}
            </span>
            {hud.crowd > 1 && (
              <span title={t.explore.crowd}>
                <Users aria-hidden="true" />
                <span>{t.explore.crowd}</span>
                {hud.crowd}
              </span>
            )}
          </p>
        )}
      </aside>
      <div ref={stickRef} data-part="stick" data-on={(walks && !shown) || undefined} aria-hidden="true">
        <i />
      </div>
      {hud && walks && <Hud hud={hud} onAct={() => engineRef.current?.act()} />}
      {state !== 'loading' && (
        <Toolbar
          plays={state === 'on'}
          overview={overview}
          sounds={sounds}
          onMap={() => engineRef.current?.setOverview(!overview)}
          onPhoto={() => setPhoto(true)}
          onSound={() => {
            engineRef.current?.toggleSound()
            setSounds(!sounds)
          }}
        />
      )}
      <Missions
        now={hud?.quest?.id ?? null}
        done={hud?.done ?? []}
        onPick={(id) => engineRef.current?.setMission(id)}
      />
      <Help />
      {photo && <Photo onTake={() => engineRef.current?.photograph() ?? Promise.resolve(null)} onLeave={leavePhoto} />}
      {result && (
        <Result
          {...result}
          onClose={() => setResult(null)}
          onAgain={() => {
            setResult(null)
            engineRef.current?.act()
          }}
        />
      )}
      {mission && <MissionEnd id={mission} onClose={() => setMission(null)} />}
    </main>
  )
}
