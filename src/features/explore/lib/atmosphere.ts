import { createEruption } from '@/features/explore/lib/eruption'
import type { Puffs } from '@/features/explore/lib/puffs'
import type { Scene } from '@/features/explore/lib/scene'
import { skyAt, START } from '@/features/explore/lib/sky'
import type { Levels, Sound } from '@/features/explore/lib/sound'
import { createWeather } from '@/features/explore/lib/weather'
import type { World } from '@/features/explore/lib/world'
import type { ExplicitTheme as Theme, ThemePreference } from '@/lib/theme-preference'

/** Meters where the visitor hears the waltz, the wind of the funnel and the volcano. */
const [HALL, WIND, ROAR] = [70, 110, 260]
/** The page gets the sky in this many steps, so its colors do not change in each frame. */
const STEPS = 8

/** What the page needs for its own colors. `dusk` and `ember` go from 0 to 1. The theme is null when the page decides it. */
export type Sky = { theme: Theme | null; dusk: number; ember: number }
/** The visitor: place, meters to the camera, and the motor. */
export type Listener = { x: number; z: number; far: number; motor: Levels['motor'] }
type AtmosphereOptions = {
  world: World
  scene: Scene
  puffs: Puffs
  sound: Sound
  still: boolean
  onShake: (force: number) => void
  onSky: (sky: Sky) => void
}

/** Everything around the visitor: day and night, rain, the volcano, and the sounds that never stop. */
export function createAtmosphere({ world, scene, puffs, sound, still, onShake, onSky }: AtmosphereOptions) {
  const { crater, floor, whirl } = world.plan
  const { uNight, uDusk, uRain, uEmber } = scene.uniforms
  const here = { x: 0, z: 0 }
  /** From 1 at a point to 0 at the end of its reach. */
  const near = (x: number, z: number, reach: number) => Math.max(0, 1 - Math.hypot(here.x - x, here.z - z) / reach)
  const weather = createWeather({
    scene,
    onThunder: (far) => window.setTimeout(() => sound.play('thunder', 1.1 - far / 300), far * 5),
  })
  const eruption = createEruption({
    world,
    scene,
    puffs,
    onShake,
    onSplash: ([x, z]) => sound.play('splash', near(x, z, 90)),
  })
  /** Seconds since the visitor came, and the clock of the day. Null: the visitor chose one light. */
  let lived = 0
  let day: number | null = null
  let night = 0
  let told = ''

  function tell() {
    const step = (value: number) => Math.round(value * STEPS) / STEPS
    const sky: Sky = {
      theme: day === null ? null : night > 0.5 ? 'dark' : 'light',
      dusk: step(uDusk.value),
      ember: step(uEmber.value),
    }
    const text = JSON.stringify(sky)

    if (text !== told) {
      told = text
      onSky(sky)
    }
  }

  return {
    /** With "auto" the day goes on, and it starts near the light of the page. */
    setLight(preference: ThemePreference, theme: Theme) {
      if (preference === 'system' && !still) {
        day ??= START[theme]
      } else {
        day = null
        night = Number(theme === 'dark')
      }
    },
    update(seconds: number, time: number, { x, z, far, motor }: Listener) {
      Object.assign(here, { x, z })

      if (!still) {
        lived += seconds
        weather.update(seconds, lived, far)
        eruption.update(seconds, lived, time, x, z)
      }

      if (day !== null) {
        const sky = skyAt((day += seconds))

        night = sky.night
        uDusk.value = sky.dusk
      } else {
        uDusk.value *= Math.exp(-seconds * 4)
      }

      uNight.value += (night - uNight.value) * (still ? 1 : Math.min(1, seconds * 4))
      tell()
      sound.set({
        sea: 0.55 + uRain.value * 0.45,
        rain: uRain.value,
        rumble: uEmber.value * (0.25 + near(crater[0], crater[1], ROAR)),
        wind: 0.05 + uRain.value * 0.2 + near(whirl[0], whirl[1], WIND) * 0.7,
        waltz: near(floor.x, floor.z, HALL) ** 1.5,
        motor,
      })
    },
    dispose: weather.dispose,
  }
}
