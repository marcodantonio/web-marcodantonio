import type { Puffs } from '@/features/explore/lib/puffs'
import { newLook, type Scene } from '@/features/explore/lib/scene'
import { ERUPTION, eruptionAt } from '@/features/explore/lib/sky'
import { canSail, type Point, type World } from '@/features/explore/lib/world'

/** Stones in the air at the same time, and seconds between two of them. */
const [STONES, RATE] = [12, 0.5]
/** Meters from the crater where the stones fall, and how high they go above a straight line. */
const [LEAST, MOST, HIGH] = [58, 100, 46]
/** Height of the crater in meters. */
const TOP = 19
/** Meters from the crater where nobody feels the ground shake. */
const CALM = 210
const FIRE = ['#fff3c4', '#ffc21a', '#ff7a1a', '#f0383e']
const SMOKE = ['#3a3f52', '#5d5a6b', '#2a2638']
const FOAM = ['#ffffff', '#d8fbff', '#ff9a4c']

type Stone = { seconds: number; lasts: number; to: Point }
type EruptionOptions = {
  world: World
  scene: Scene
  puffs: Puffs
  onShake: (force: number) => void
  onSplash: (at: Point) => void
}

/** Sometimes the volcano throws fire and stones. The stones fall in the sea, never on the roads. */
export function createEruption({ world, scene, puffs, onShake, onSplash }: EruptionOptions) {
  const [x, z] = world.plan.crater
  const look = newLook()
  const set = scene.flock('rock', STONES, look)
  const stones: Array<Stone | null> = Array.from({ length: STONES }, () => null)
  const { uEmber } = scene.uniforms
  let next = 0

  // The gold of the shader is the color of hot stone too.
  look.uGold.value = 1

  function seaNear(): Point | null {
    for (let tries = 0; tries < 12; tries++) {
      const side = Math.random() * Math.PI * 2
      const far = LEAST + Math.random() * (MOST - LEAST)
      const at: Point = [x + Math.cos(side) * far, z + Math.sin(side) * far]

      if (canSail(world, ...at)) {
        return at
      }
    }

    return null
  }

  function moveStones(seconds: number, time: number) {
    stones.forEach((stone, i) => {
      if (!stone) {
        return set({ x: 0, y: 0, z: 0, cell: 0 }, i)
      }

      stone.seconds += seconds
      const part = stone.seconds / stone.lasts
      const at = {
        x: x + (stone.to[0] - x) * part,
        y: TOP * (1 - part) + 4 * HIGH * part * (1 - part),
        z: z + (stone.to[1] - z) * part,
      }

      if (part >= 1) {
        stones[i] = null
        puffs.burst({
          x: stone.to[0],
          y: 0.4,
          z: stone.to[1],
          colors: FOAM,
          count: 16,
          speed: 5,
          up: 15,
          size: 0.6,
          seconds: 1.1,
        })
        onSplash(stone.to)
      } else if (Math.random() < seconds * 14) {
        puffs.burst({ ...at, colors: FIRE, count: 1, speed: 1, up: 1, size: 0.7, seconds: 0.6, falls: false })
      }

      set({ ...at, turn: time * 4 + i, lean: time * 3, cell: 0.24 }, i)
    })
  }

  return {
    /** How strong it is now, from 0 to 1. */
    get force() {
      return uEmber.value
    },
    /** `clock` is the time since the visitor came. The last two are the place of the visitor. */
    update(seconds: number, clock: number, time: number, hereX: number, hereZ: number) {
      const since = eruptionAt(clock)
      const on = since !== null

      uEmber.value += (Number(on) - uEmber.value) * Math.min(1, seconds * 1.4)

      if (on) {
        const near = Math.max(0, 1 - Math.hypot(hereX - x, hereZ - z) / CALM)

        onShake(near * 0.32 * uEmber.value)

        if (Math.random() < seconds * 34) {
          puffs.burst({ x, y: TOP, z, colors: FIRE, count: 2, speed: 9, up: 34, size: 1.1, seconds: 2.4 })
        }

        if (Math.random() < seconds * 6) {
          puffs.burst({
            x,
            y: TOP + 6,
            z,
            colors: SMOKE,
            count: 2,
            speed: 9,
            up: 15,
            size: 3.6,
            seconds: 3,
            falls: false,
          })
        }

        const free = stones.indexOf(null)

        if ((next -= seconds) < 0 && free >= 0 && since < ERUPTION.lasts - 1) {
          const to = seaNear()

          next = RATE
          stones[free] = to && { seconds: 0, lasts: 3 + Math.random(), to }
        }
      }

      moveStones(seconds, time)
    },
  }
}
