import { canSail, canStep, COLUMN, heightAt, isSteep, type Point, type World } from './world.ts'

/** Blocks: from the boat nobody climbs higher than this. */
const LOW = 8
/** Meters from the middle of the boat to its side. */
export const SIDE = 1.6
/** Meters from the sea to the gangway at the boat. */
export const GANGWAY = 0.7
/** Meters that the boat moves to its place, and the longest way over the gangway. */
const [NEAR, GAP] = [7, 5.5]
/** Turns that the search tries. */
const TURNS = 16
/** Meters: the gangway goes this far over the land, so nobody steps into the waves. */
const DRY = 2

/** A place beside the land: where the boat lies, where the gangway starts, and where it ends. */
export type Berth = { at: Point; angle: number; edge: Point; land: Point }

const nearTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

/** The nearest low land that a visitor can walk on, or null. Bridges and cliffs are too high. */
export function landNear(world: World, [x, z]: Point, reach: number): Point | null {
  let best: Point | null = null
  let least = reach

  for (let a = -reach; a <= reach; a += COLUMN) {
    for (let b = -reach; b <= reach; b += COLUMN) {
      const far = Math.hypot(a, b)

      if (far < least) {
        const height = heightAt(world, x + a, z + b)

        if (height >= 0 && height <= LOW && !isSteep(world, x + a, z + b)) {
          ;[least, best] = [far, [x + a, z + b]]
        }
      }
    }
  }

  return best
}

/** The dry end of the gangway: from the shore straight on, as far as the ground is low and flat enough. */
function dryEnd(world: World, { edge, land }: Berth): Point {
  const far = Math.max(0.1, Math.hypot(land[0] - edge[0], land[1] - edge[1]))
  let end = land

  for (let more = COLUMN; more <= DRY; more += COLUMN) {
    const next: Point = [land[0] + ((land[0] - edge[0]) / far) * more, land[1] + ((land[1] - edge[1]) / far) * more]

    if (!canStep(world, end, next) || heightAt(world, ...next) > LOW) {
      break
    }

    end = next
  }

  return end
}

/** Finds the best place beside the land. `fits` tells if the boat has space at a point with a turn. */
export function findBerth(
  world: World,
  from: Point,
  angle: number,
  fits: (x: number, z: number, turn: number) => boolean
): Berth | null {
  const land = landNear(world, from, NEAR + GAP)
  let best: Berth | null = null
  let least = Infinity

  if (!land) {
    return null
  }

  for (let a = -NEAR; a <= NEAR; a++) {
    for (let b = -NEAR; b <= NEAR; b++) {
      const at: Point = [from[0] + a, from[1] + b]

      // Not through a rock, and not farther than the land.
      if (
        !canSail(world, ...at) ||
        !canSail(world, from[0] + a / 2, from[1] + b / 2) ||
        Math.hypot(land[0] - at[0], land[1] - at[1]) > GAP + SIDE
      ) {
        continue
      }

      for (let n = 0; n < TURNS; n++) {
        const turn = angle + (n / TURNS) * Math.PI * 2

        for (const side of [SIDE, -SIDE]) {
          const edge: Point = [at[0] + Math.cos(turn) * side, at[1] - Math.sin(turn) * side]
          const gap = Math.hypot(land[0] - edge[0], land[1] - edge[1])
          const price = gap * 1.6 + Math.hypot(a, b) * 0.5 + Math.abs(nearTurn(turn - angle)) * 1.2

          if (price < least && gap < GAP && fits(...at, turn)) {
            ;[least, best] = [price, { at, angle: turn, edge, land }]
          }
        }
      }
    }
  }

  return best && { ...best, land: dryEnd(world, best) }
}
