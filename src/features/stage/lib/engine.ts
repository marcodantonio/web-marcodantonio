import * as THREE from 'three'
import { createArm } from '@/features/stage/lib/arm'
import { createCarrier } from '@/features/stage/lib/carrier'
import { DISTANCE, TIME, VISION, WORD, WORLD } from '@/features/stage/lib/config'
import { createCrate } from '@/features/stage/lib/crate'
import { createMoods } from '@/features/stage/lib/moods'
import { drawWord, readPortrait } from '@/features/stage/lib/pictures'
import { createPointer } from '@/features/stage/lib/pointer'
import { createSightings } from '@/features/stage/lib/sightings'
import { COIN_EVENT, GOLD, PULSE_EVENT, stageSignal, WORD_EVENT } from '@/features/stage/lib/signal'
import { createSketch } from '@/features/stage/lib/sketch'
import { createSpace } from '@/features/stage/lib/space'
import { activeAt, TRACKS, xOf } from '@/features/stage/lib/timeline'
import { createTurns } from '@/features/stage/lib/turns'
import { createVisitors } from '@/features/stage/lib/visitors'
import { createWords } from '@/features/stage/lib/words'
import { AGENTS, createWorld, STRIDE, WORLDS } from '@/features/stage/lib/worlds'
import type { ExplicitTheme as Theme } from '@/lib/theme-preference'

type Options = {
  canvas: HTMLCanvasElement
  /** A clear canvas in front of the text. */ front: HTMLCanvasElement
  webgl: typeof import('@/features/stage/lib/scenery').createScenery | undefined
  theme: Theme
  word: string
  skills: readonly number[]
  still: boolean
}

export type Stage = { setTheme(theme: Theme): void; setWord(word: string): void; dispose(): void }

/** Builds the parts of the stage, connects them, and draws them in each frame. Without WebGL, a flat sketch takes the place of the 3D scenery. */
export async function createStage({ canvas, front, webgl, theme, word, skills, still }: Options): Promise<Stage> {
  const touch = !window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const loading = new AbortController()
  const { signal: pending } = loading

  canvas.addEventListener('webglcontextlost', () => loading.abort(), { signal: pending })
  window.addEventListener(
    'pagehide',
    (event) => {
      if (!event.persisted) {
        loading.abort()
      }
    },
    { signal: pending }
  )

  const face = await readPortrait(pending)
    .catch(() => {
      pending.throwIfAborted()

      return { side: 1, colors: new Float32Array(3).fill(0.5), data: new Float32Array(1) }
    })
    .finally(() => loading.abort())

  const space = createSpace({ theme, mask: drawWord(word), skills, face, touch, flat: !webgl, still })
  const scenery = (webgl ?? createSketch)(canvas, front, space)
  const { scene } = scenery
  const { uniforms, route, camera, view, fit, today } = space
  const crate = still ? null : createCrate(scene, onCoin)
  const visitors = still ? null : createVisitors(scene)
  const arm = visitors && createArm(scene, space, visitors)

  /** A coin reached the counter. Every fifth one turns the scene to gold. */
  function onCoin() {
    stageSignal.coins++
    window.dispatchEvent(new Event(COIN_EVENT))

    if (stageSignal.coins % GOLD === 0) {
      uniforms.uGold.value.set(crate!.goal.x, crate!.goal.y, 0)
      visitors?.release(crate!.goal)
    }
  }

  const podium = 3
  let displayedTaste: readonly number[] | undefined
  const worlds = Array.from({ length: WORLDS }, (_, i) => createWorld(i))

  // A world is already busy when the visitor meets it.
  for (const world of worlds) {
    for (let i = 0; i < 400; i++) {
      world.update(1 / 30, stageSignal.taste)
    }
  }

  const layout = () => {
    const { width, height } = scenery.resize()

    space.layout(width, height)
    view.below = Math.max(0, window.innerHeight - height)
  }

  const words = createWords(word, uniforms, still, (next) => {
    space.mask = drawWord(next)
    layout()
  })
  const turns = createTurns(space)
  const updateMoods = createMoods(space)
  const sightings = createSightings({ space, crate, visitors, products: () => worlds[VISION]!.agents })
  const carrier = crate && createCarrier(space, crate, words)
  const hand = createPointer({ space, turns, sightings, crate, visitors, arm })

  /** Sends the agents of one world to the shader. Slot 1 holds the world that arrives. */
  function sendAgents(slot: number, world: number) {
    const { agents } = worlds[world]!

    for (let i = 0; i < AGENTS; i++) {
      const at = i * STRIDE

      uniforms.uAgents.value[(slot * AGENTS + i) * 2]!.set(
        agents[at]! * fit.cell,
        agents[at + 1]! * fit.cell,
        agents[at + 2]! * fit.cell,
        agents[at + 3]!
      )
      uniforms.uAgents.value[(slot * AGENTS + i) * 2 + 1]!.set(agents[at + 4]!, agents[at + 5]!, agents[at + 6]!, 0)
    }
  }

  let waveFrom = 60

  /** The new theme spreads from the hand.at. */
  function relight(next: Theme) {
    const value = Number(next === 'dark')
    const { uNight, uWave } = uniforms

    if (value === uNight.value.y) {
      return
    }

    uNight.value.set(uNight.value.y, value)
    waveFrom = still ? 60 : 0
    uWave.value.set(hand.at.x, hand.at.y, waveFrom)
  }

  /** The timeline follows the scroll. On a phone it moves, so the gate stays in the middle. */
  function moveTime(ease: number) {
    const { uNow, uLive, uCenters, uHold } = uniforms
    const live = activeAt(stageSignal.when, today)

    uHold.value += (Number(stageSignal.hold === 'anchor') - uHold.value) * ease
    uNow.value += (xOf(stageSignal.when, today, fit.time) - uNow.value) * ease

    for (let i = 0; i < TRACKS.length; i++) {
      uLive.value[i]! += (Number(live.includes(i)) - uLive.value[i]!) * ease
    }

    uCenters.value[TIME]!.set(view.tall ? -uNow.value : 0, fit.timeY, -1)
  }

  const look = new THREE.Vector2()
  let project = stageSignal.project
  let frame = 0
  let last = performance.now()
  let lastScroll = window.scrollY

  /** Without motion, each value goes to its end at once. */
  function show() {
    const { uGroup, uSkill, uSkillLift, uWorld } = uniforms

    route.set(Math.round(stageSignal.progress))
    uGroup.value = stageSignal.group
    uSkill.value = stageSignal.skill
    uSkillLift.value = Number(stageSignal.skill >= 0)
    uWorld.value.setScalar(stageSignal.project)

    if (displayedTaste !== stageSignal.taste) {
      displayedTaste = stageSignal.taste
      worlds[podium]!.update(0, displayedTaste, true)
    }

    turns.settle(1)
    moveTime(1)
  }

  /** The scroll makes wind, and the head looks at the pointer. Alone, it watches who flies by. */
  function follow(delta: number, ease: (rate: number) => number) {
    const { uWind, uPointer } = uniforms
    const { x, y, strength } = hand.at
    const scroll = window.scrollY
    const wind = THREE.MathUtils.clamp((scroll - lastScroll) / (delta * 2600 || 1), -2.4, 2.4)

    lastScroll = scroll
    uWind.value += (wind - uWind.value) * ease(5)
    const p = uPointer.value

    p.x += (x - p.x) * ease(8)
    p.y += (y - p.y) * ease(8)
    p.z += (strength - p.z) * ease(4)
    const guest = strength ? null : visitors?.lead
    const lookX = guest ? guest.x : x * strength
    const lookY = guest ? guest.y : y * strength
    const from = (strength || guest) && !view.tall ? 0.23 : 0

    look.x += ((-lookY / view.h) * 0.42 - look.x) * ease(guest ? 2.5 : 5)
    look.y += (THREE.MathUtils.clamp((lookX / view.w - from) * 1.1, -0.8, 0.8) - look.y) * ease(guest ? 2.5 : 5)
    camera.position.set(p.x * 0.05 * p.z, p.y * 0.05 * p.z, DISTANCE)
    camera.lookAt(0, 0, 0)
  }

  /** Clocks of the shader. */
  function tick(delta: number, ease: (rate: number) => number) {
    const { uTime, uIntro, uPulse, uTap, uGold, uBusy, uStir, uWave } = uniforms

    uTime.value += delta
    uIntro.value = Math.min(1, uIntro.value + delta / 1.7)
    uPulse.value = Math.min(2, uPulse.value + delta / 1.5)
    uTap.value.z = Math.min(60, uTap.value.z + delta)
    uGold.value.z = Math.min(60, uGold.value.z + delta)
    uBusy.value += (Number(stageSignal.busy) - uBusy.value) * ease(3)
    uStir.value += delta * (1 + uBusy.value * 3)
    waveFrom += delta * 22
    uWave.value.z = Math.min(60, waveFrom)
  }

  /** The skill that the visitor points at comes forward. */
  function liftSkill(ease: (rate: number) => number) {
    const { uGroup, uSkill, uSkillLift } = uniforms

    uGroup.value += (stageSignal.group - uGroup.value) * ease(9)

    if (stageSignal.skill >= 0 && stageSignal.skill !== uSkill.value) {
      uSkill.value = stageSignal.skill
      uSkillLift.value *= 0.3
    }

    uSkillLift.value += (Number(stageSignal.skill >= 0) - uSkillLift.value) * ease(9)
  }

  /** One world flies out and the next one in. A change during a flight waits for its end. */
  function flyWorlds(delta: number) {
    const { uFly, uWorld } = uniforms

    if (stageSignal.project !== project && !uFly.value) {
      project = stageSignal.project
      uWorld.value.y = project
      uFly.value = 0.001
    }

    if (uFly.value > 0) {
      uFly.value += delta / 1.25

      if (uFly.value >= 1) {
        uFly.value = 0
        uWorld.value.x = uWorld.value.y
      }
    }
  }

  /** Only the worlds on screen work. */
  function runWorlds(delta: number) {
    const { uFly, uWorld } = uniforms

    if (Math.abs(route.at - WORLD) < 1 || (route.leap && route.goal === WORLD)) {
      worlds[uWorld.value.x]!.update(delta, stageSignal.taste)

      if (uFly.value) {
        worlds[uWorld.value.y]!.update(delta, stageSignal.taste)
      }
    }
  }

  function animate(delta: number) {
    const { chapter } = stageSignal
    const ease = (rate: number) => 1 - Math.exp(-rate * delta)

    tick(delta, ease)
    route.update(delta, stageSignal.progress)
    follow(delta, ease)
    moveTime(ease(stageSignal.hold ? 11 : 5))
    // Coins fly to the counter under the header.
    crate?.goal.set(0, view.h * (0.5 - 96 / view.height), 0)
    crate?.update(delta)
    liftSkill(ease)
    flyWorlds(delta)
    turns.settle(ease(3.4))
    turns.jump(delta)
    updateMoods(delta)

    if (chapter === 'contact' && !space.busy(WORD) && !carrier?.uses(WORD)) {
      words.greet(delta)
    }

    visitors?.update(delta, view.w, view.h, space.freeSide(), view.tall)
    arm?.update(delta)
    runWorlds(delta)
    words.update(delta)
  }

  function render(time: number) {
    frame = requestAnimationFrame(render)
    const elapsed = time - last

    if (elapsed < scenery.pause) {
      return
    }

    const delta = Math.min(elapsed, 50) / 1000
    const { uProgress, uGoal, uLeap, uSkill, uPivot, uWorld } = uniforms

    last = time
    carrier?.update()

    if (still) {
      show()
    } else {
      animate(delta)
    }

    uProgress.value = route.at
    uGoal.value = route.goal
    uLeap.value = route.leap
    const { x, y, z } = fit.boxes[Math.max(0, uSkill.value)]!

    uPivot.value.set(x, y, z)
    turns.update(delta, look)
    sendAgents(0, uWorld.value.x)
    sendAgents(1, uWorld.value.y)
    scenery.draw(elapsed, Boolean(arm?.shows))
    sightings.report()
  }

  const onVisible = () => {
    cancelAnimationFrame(frame)
    last = performance.now()

    if (!document.hidden) {
      frame = requestAnimationFrame(render)
    }
  }

  layout()
  const resize = new ResizeObserver(layout)
  const listeners = new AbortController()
  const { signal } = listeners

  resize.observe(canvas)
  window.addEventListener(
    PULSE_EVENT,
    () => {
      uniforms.uPulse.value = 0
    },
    { signal }
  )
  window.addEventListener(WORD_EVENT, (event) => words.thank((event as CustomEvent<string>).detail), { signal })
  document.addEventListener('visibilitychange', onVisible, { signal })
  onVisible()

  return {
    setTheme: relight,
    setWord: words.setHome,
    dispose() {
      cancelAnimationFrame(frame)
      resize.disconnect()
      listeners.abort()

      for (const part of [hand, crate, visitors, arm, space, scenery]) {
        part?.dispose()
      }
    },
  }
}
