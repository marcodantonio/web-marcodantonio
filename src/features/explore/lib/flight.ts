import type { Puffs } from '@/features/explore/lib/puffs'
import type { Walker } from '@/features/explore/lib/walker'
import { type Cannon, CELL, heightAt, type Spot, type World } from '@/features/explore/lib/world'

/** Seconds with the fuse, and seconds in the air. */
const [FUSE, AIR] = [1.1, 2.9]
/** Meters above the straight line, in the middle of the flight. */
const ARC = 24
/** Meters from the cannon where the visitor can climb in. */
const NEAR = 7.5
const SMOKE = ['#f7fbff', '#c9d6e6', '#5d5a6b']
const FIRE = ['#ffc21a', '#ff7a1a', '#f0383e']

type FlightOptions = { world: World; walker: Walker; puffs: Puffs; still: boolean; onShot: (force: number) => void }

/** The cannons: a fuse, a shot, and a long flight with some turns. */
export function createFlight({ world, walker, puffs, still, onShot }: FlightOptions) {
  let trip: { seconds: number; from: Spot; to: Spot; side: number } | null = null

  const floorOf = ([x, z]: Cannon['at']) => Math.max(0, heightAt(world, x, z)) * CELL

  return {
    /** The cannon near a point, if there is one. */
    near: (x: number, z: number) => world.plan.cannons.find(({ at }) => Math.hypot(at[0] - x, at[1] - z) < NEAR),
    get on() {
      return trip !== null
    },
    fire({ at, to }: Cannon) {
      const side = Math.atan2(to[0] - at[0], to[1] - at[1])
      // The mouth of the barrel
      const from: Spot = [at[0] + Math.sin(side) * 2.4, walker.at.y + 3.2, at[1] + Math.cos(side) * 2.4]

      trip = { seconds: still ? FUSE + AIR : 0, from, to: [to[0], floorOf(to), to[1]], side }
    },
    /** Moves for one frame. True when the walker lands. */
    update(seconds: number, time: number) {
      if (!trip) {
        return false
      }

      const { from, to, side } = trip
      const before = trip.seconds

      trip.seconds += seconds

      if (trip.seconds < FUSE) {
        walker.carry(seconds, time, from[0], from[1] - 1.6, from[2], side)

        if (Math.random() < seconds * 20) {
          puffs.burst({
            x: from[0] - Math.sin(side) * 4,
            y: from[1] - 1,
            z: from[2] - Math.cos(side) * 4,
            colors: FIRE,
            count: 1,
            speed: 1.5,
            up: 3,
            size: 0.2,
            seconds: 0.5,
          })
        }

        return false
      }

      if (before < FUSE) {
        puffs.burst({
          x: from[0],
          y: from[1],
          z: from[2],
          colors: SMOKE,
          count: 46,
          speed: 9,
          up: 7,
          size: 0.9,
          seconds: 1.5,
          falls: false,
        })
        puffs.burst({ x: from[0], y: from[1], z: from[2], colors: FIRE, count: 24, speed: 10, up: 12, size: 0.4 })
        onShot(2.4)
      }

      const part = Math.min(1, (trip.seconds - FUSE) / AIR)
      const x = from[0] + (to[0] - from[0]) * part
      const y = from[1] + (to[1] - from[1]) * part
      const z = from[2] + (to[2] - from[2]) * part

      walker.carry(seconds, time, x, y + 4 * ARC * part * (1 - part), z, side, part * Math.PI * 6)

      if (part < 1) {
        if (part < 0.6) {
          puffs.burst({
            x,
            y: y + 4 * ARC * part * (1 - part),
            z,
            colors: SMOKE,
            count: 1,
            speed: 0.6,
            up: 0.6,
            size: 0.5,
            seconds: 0.9,
            falls: false,
          })
        }

        return false
      }

      trip = null
      walker.put(to[0], to[2], side)
      puffs.burst({
        x: to[0],
        y: to[1],
        z: to[2],
        colors: ['#a5ec7a', '#2fd6b4', '#ffffff'],
        count: 36,
        speed: 8,
        up: 6,
        size: 0.4,
      })
      onShot(1)

      return true
    },
  }
}
