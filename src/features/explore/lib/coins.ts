import type { Puffs } from '@/features/explore/lib/puffs'
import type { Scene } from '@/features/explore/lib/scene'
import { load, save } from '@/features/explore/lib/store'
import type { World } from '@/features/explore/lib/world'

/** Meters where a coin jumps to the visitor. */
const REACH = 2.2
const GOLD = ['#ffc21a', '#ffe9a0', '#ffffff']

/** The golden blocks. The browser remembers the ones that the visitor found. */
export function createCoins(world: World, scene: Scene, puffs: Puffs) {
  const { coins } = world.plan
  const set = scene.flock('coin', coins.length)
  // A new map has other places, so the place is the name.
  const nameOf = ([x, , z]: (typeof coins)[number]) => `${x},${z}`
  const names = new Set(coins.map(nameOf))
  const found = new Set(load<string[]>('coins', []).filter((name) => names.has(name)))

  return {
    whole: coins.length,
    get found() {
      return found.size
    },
    /** Turns the coins. True when the visitor took one. */
    update(time: number, x: number, y: number, z: number) {
      let took = false

      coins.forEach((coin, i) => {
        const name = nameOf(coin)

        if (!found.has(name) && Math.hypot(coin[0] - x, coin[2] - z) < REACH && Math.abs(coin[1] - y) < 3.5) {
          found.add(name)
          took = true
          puffs.burst({ x: coin[0], y: coin[1] + 1, z: coin[2], colors: GOLD, count: 22, speed: 5, up: 9, size: 0.25 })
        }

        set(
          {
            x: coin[0],
            y: coin[1] + 0.7 + Math.sin(time * 2 + i) * 0.15,
            z: coin[2],
            turn: time * 1.8 + i,
            cell: found.has(name) ? 0 : 0.2,
          },
          i
        )
      })

      if (took) {
        save('coins', [...found])
      }

      return took
    },
  }
}
