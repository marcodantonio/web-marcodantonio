import { getTranslations, type Language } from '@/i18n'
import { documentTheme, type ThemePreference } from '@/lib/theme-preference'
import { REDUCED_MOTION } from '@/lib/motion'
import { director } from '@/features/descent/lib/director'
import type { Sky } from './lib/atmosphere'
import type { Explorer, Hud } from './lib/engine'
import { MISSIONS } from './lib/missions'
import type { Game } from './lib/scores'
import { PLACES, type PlaceId } from './lib/world'
import { bindScores } from './scores'
import { drawHud } from './hud'
import { showResult, showMission, startCamera } from './dialogs'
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

/** The engine owns its canvases and sign positions across language changes. */
export function bindExplore(
  scene: HTMLElement,
  language: () => Language,
  preference: () => ThemePreference,
  signal: AbortSignal
) {
  const main = scene.querySelector('main')!
  const copy = () => getTranslations(language())
  const labels = main.querySelector('ul')!
  const radar = main.querySelector<HTMLElement>('[data-part="radar"]')!
  const stick = main.querySelector<HTMLElement>('[data-part="stick"]')!
  const status = main.querySelector<HTMLElement>('[data-part="status"]')!
  const tall = matchMedia(TALL)
  let engine: Explorer | undefined
  let state: 'loading' | 'on' | 'off' = 'loading'
  let overview = true,
    landed = false,
    open = false
  let place: PlaceId | null = null
  let hud: Hud | null = null
  let sky: Sky | null = null
  let panel = ''
  let stopScores: (() => void) | undefined
  let camera: (() => void) | undefined
  let release: (() => void) | undefined
  const walks = () => state === 'on' && !overview && !camera
  const shown = () => (open && !camera && !hud?.game && (walks() || state === 'off') ? place : null)
  const chart = () => (state === 'off' ? !shown() : overview && (landed || state === 'loading'))
  function paint() {
    const theme = documentTheme()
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
  }

  function light() {
    paint()
    engine?.setLight(preference(), documentTheme())
  }

  function shift() {
    const covers = !!shown() || (chart() && landed)
    engine?.setShift(covers && !tall.matches ? 190 : 0, covers && tall.matches ? innerHeight * -0.19 : 0)
  }

  function updateStatus() {
    const id = shown()
    const key = id ?? (walks() && hud && !hud.game ? 'walking' : 'empty')
    const text = copy().explore

    if (panel !== key) {
      panel = key
      stopScores?.()
      stopScores = undefined
      status.replaceChildren()

      if (id) {
        const template = main.querySelector<HTMLTemplateElement>('template[data-place="' + id + '"]')!
        status.append(document.importNode(template.content, true))
        status.querySelector('button')!.onclick = () => {
          open = false
          draw()
        }

        const scores = status.querySelector<HTMLElement>('[data-game]')

        if (scores) {
          stopScores = bindScores(scores, scores.dataset.game as Game, text.scores)
        }

        status.querySelector('article')!.focus({ preventScroll: true })
      } else if (key === 'walking') {
        status.append(
          document.importNode(main.querySelector<HTMLTemplateElement>('template[data-walk]')!.content, true)
        )
        status.querySelector<HTMLButtonElement>('[data-part="here"]')!.onclick = () => {
          open = true
          draw()
        }

        status.querySelector<HTMLButtonElement>('section button')!.onclick = () => engine?.setMission(null)
      }
    }

    if (key !== 'walking') {
      return
    }

    const here = status.querySelector('button')!
    here.hidden = !place

    if (place && here.dataset.location !== place) {
      here.dataset.location = place
      here.querySelector('strong')!.textContent = text.places[place].name
      here.querySelector('span')!.textContent = text.places[place].spot
    }

    const quest = hud?.quest
    const section = status.querySelector('section')!
    section.hidden = !quest

    if (quest) {
      const data = text.missions.items[quest.id]
      section.querySelector('h2')!.textContent = data.name
      const step = section.querySelector('p')!

      if (step.textContent !== data.steps[quest.step]) {
        step.textContent = data.steps[quest.step]!
      }

      const progress = section.querySelector('progress')!
      progress.max = quest.of
      progress.value = quest.step
      section.querySelector('span')!.textContent = quest.step + 1 + '/' + quest.of
      section.querySelector('strong')!.textContent = quest.far + ' m'
    }
  }

  function draw() {
    const text = copy().explore
    main.dataset.state = state
    main.toggleAttribute('data-photo', !!camera)
    labels.toggleAttribute('data-large', overview)
    radar.toggleAttribute('data-on', walks())
    stick.toggleAttribute('data-on', walks() && !shown())
    const places = main.querySelector<HTMLElement>('[data-part="places"]')!
    places.toggleAttribute('data-shown', chart())
    places.querySelector('button')!.hidden = state === 'off'
    const note = places.querySelector('p')!
    const message = state === 'off' ? text.off : text.sub

    if (note.textContent !== message) {
      note.textContent = message
    }

    places.querySelectorAll('ol button').forEach((button, index) => {
      const id = PLACES[index]!

      if (id === place) {
        button.setAttribute('aria-current', 'location')
      } else {
        button.removeAttribute('aria-current')
      }

      button.querySelector('span')!.textContent = id === place ? text.here : text.places[id].spot
    })
    const toolbar = main.querySelector('menu')!
    toolbar.hidden = state === 'loading'
    const buttons = toolbar.querySelectorAll('button')

    for (const [i, button] of buttons.entries()) {
      button.parentElement!.hidden = state === 'off' && i < 4
    }

    buttons[0]!.setAttribute('aria-pressed', String(overview))
    buttons[3]!.setAttribute('aria-checked', String(engine?.sounds ?? true))
    const missions = main.querySelector<HTMLElement>('#explore-missions')!
    missions.querySelectorAll('ol button').forEach((button, index) => {
      const id = MISSIONS[index]!

      if (id === hud?.quest?.id) {
        button.setAttribute('aria-current', 'true')
      } else {
        button.removeAttribute('aria-current')
      }

      button.querySelector('small')!.hidden = !hud?.done.includes(id)
    })
    missions.querySelector<HTMLButtonElement>(':scope > button')!.hidden = !hud?.quest
    const counts = radar.querySelector('p')!
    counts.hidden = !hud

    if (hud) {
      const [coins, crowd] = counts.querySelectorAll<HTMLElement>(':scope > span')

      for (const [span, value] of [
        [coins!, hud.coins + '/' + hud.whole],
        [crowd!, String(hud.crowd)],
      ] as const) {
        if (span.lastChild?.nodeType === Node.TEXT_NODE) {
          span.lastChild.remove()
        }

        span.append(value)
      }

      crowd!.hidden = hud.crowd <= 1
    }

    updateStatus()
    drawHud(main, walks() ? hud : null, text)
    shift()
    paint()
  }

  function photograph() {
    if (camera || !engine) {
      return
    }

    camera = startCamera(
      main,
      copy().explore.photo,
      () => engine?.photograph() ?? Promise.resolve(null),
      () => {
        camera?.()
        camera = undefined
        engine?.setPhoto(false)
        draw()
      },
      signal
    )
    engine.setPhoto(true)
    draw()
  }

  function hint(id: PlaceId | null) {
    Array.from(labels.children).forEach((li, index) => li.toggleAttribute('data-lit', id === PLACES[index]))
  }

  function go(id: PlaceId) {
    hint(null)

    if (engine) {
      engine.go(id)
    } else {
      place = id
      open = true
      draw()
    }
  }

  labels.querySelectorAll('button').forEach((button, i) => {
    button.onclick = () => go(PLACES[i]!)
  })
  radar.querySelector('button')!.onclick = () => engine?.setOverview(true)
  function controls() {
    const places = main.querySelector<HTMLElement>('[data-part="places"]')!
    places.querySelector('button')!.onclick = () => engine?.setOverview(false)
    places.querySelectorAll<HTMLButtonElement>('ol button').forEach((button, i) => {
      const id = PLACES[i]!
      button.onclick = () => go(id)
      button.onpointerenter = button.onfocus = () => hint(id)
      button.onpointerleave = button.onblur = () => hint(null)
    })
    const buttons = main.querySelectorAll<HTMLButtonElement>('menu button')
    buttons[0]!.onclick = () => engine?.setOverview(!overview)
    buttons[2]!.onclick = photograph
    buttons[3]!.onclick = () => {
      engine?.toggleSound()
      draw()
    }

    main.querySelector<HTMLButtonElement>('[data-part="act"]')!.onclick = () => engine?.act()
    main.querySelectorAll<HTMLButtonElement>('#explore-missions ol button').forEach((button, i) => {
      button.onclick = () => engine?.setMission(MISSIONS[i]!)
    })
    main.querySelector<HTMLButtonElement>('#explore-missions > button')!.onclick = () => engine?.setMission(null)
    main.querySelector<HTMLButtonElement>('#explore-help footer button')!.onclick = () =>
      main.querySelector<HTMLElement>('#explore-help')!.hidePopover()
  }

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

    if (code === 'KeyI' && walks()) {
      open = !open
      draw()
    } else if (code === 'Escape' && shown()) {
      open = false
      draw()
    } else if (code === 'Escape' && chart() && landed) {
      engine?.setOverview(false)
    }
  }

  window.addEventListener('keydown', onKey, { signal })
  window.addEventListener('portfolio:theme', light, { signal })
  tall.addEventListener('change', shift, { signal })
  function start() {
    release?.()
    const canvas = main.querySelector('canvas')!
    main.querySelector(':scope > img')?.remove()
    state = 'loading'
    overview = true
    landed = open = false
    sky = place = hud = null
    draw()
    const fallback = () => {
      director.onLeave(null)
      engine?.dispose()
      engine = undefined
      state = 'off'
      main.append(document.importNode(main.querySelector<HTMLTemplateElement>('template[data-map]')!.content, true))
      draw()
      director.open(() => undefined)
    }

    const life = watchThreeCanvas(canvas, fallback)
    release = () => {
      life.dispose()
      director.onLeave(null)
      engine?.dispose()
      engine = undefined
      camera?.()
      camera = undefined
    }

    void import('./lib/engine')
      .then(async ({ createExplorer }) => {
        if (life.signal.aborted) {
          return
        }

        const active = await createExplorer({
          canvas,
          stick,
          chart: radar.querySelector('canvas')!,
          arrow: radar.querySelector('i')!,
          flag: radar.querySelector('b')!,
          labels: Array.from(labels.children) as HTMLElement[],
          still: life.motion.matches,
          onLoad: (part) => {
            if (!life.signal.aborted) {
              director.report(part * 0.92)
            }
          },
          quiet: director.quiet,
          onHud: (next) => {
            if (!life.signal.aborted) {
              hud = next
              draw()
            }
          },
          onEnd: (game, value) => {
            if (!life.signal.aborted) {
              showResult(main, copy().explore, game, value, () => engine?.act(), signal)
            }
          },
          onDone: (id) => {
            if (!life.signal.aborted) {
              showMission(main, copy(), language(), id, signal)
            }
          },
          onSky: (next) => {
            if (!life.signal.aborted) {
              sky = next
              paint()
            }
          },
          onPhoto: photograph,
          onPlace: (next, chosen) => {
            if (!life.signal.aborted) {
              place = next
              open = chosen
              draw()
            }
          },
          onOverview: (on) => {
            if (!life.signal.aborted) {
              overview = on
              landed = true
              draw()
            }
          },
        })
        if (life.signal.aborted) {
          return active.dispose()
        }

        engine = active
        state = 'on'
        light()
        draw()
        director.onLeave(engine.leave)
        director.open(engine.start)
      })
      .catch(() => {
        if (!life.signal.aborted) {
          life.dispose()
          fallback()
        }
      })
  }

  signal.addEventListener(
    'abort',
    () => {
      stopScores?.()
      release?.()
    },
    { once: true }
  )
  matchMedia(REDUCED_MOTION).addEventListener('change', start, { signal })
  controls()
  start()

  return (next: HTMLElement) => {
    const text = copy().explore
    const image = main.querySelector<HTMLImageElement>(':scope > img')

    if (image) {
      image.alt = text.picture
    }

    labels.querySelectorAll('button').forEach((button, i) => {
      button.textContent = text.places[PLACES[i]!].name
    })
    radar.setAttribute('aria-label', text.map)
    radar.querySelector('button')!.setAttribute('aria-label', text.enlarge)
    radar.querySelector('p')!.replaceWith(next.querySelector('[data-part="radar"] p')!)

    for (const selector of [
      '[data-part="places"]',
      'menu',
      '[data-part="prompt"]',
      '#explore-help',
      '#explore-missions',
    ]) {
      const old = main.querySelector<HTMLElement>(selector)!
      const openPanel = old.matches(':popover-open')
      const replacement = next.querySelector<HTMLElement>(selector)!
      old.replaceWith(replacement)

      if (openPanel) {
        replacement.showPopover()
      }
    }

    main.querySelectorAll('template').forEach((node) => node.remove())
    main.append(...next.querySelectorAll('template'))
    panel = ''
    controls()
    draw()
  }
}
