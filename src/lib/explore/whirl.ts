import { canSail, type Point, type World } from './world.ts'

/** The part of the depth that is a narrow throat in the middle, and its width in meters. */
export const THROAT = { part: 0.3, wide: 3.4 }
/** How the funnel gets steeper to the middle. */
export const STEEP = 1.9
/** The current starts at this many times the radius. Nearer than `caught`, nobody gets out. */
export const PULL = { reach: 1.7, caught: 0.55 }
/** Meters in one second at the rim: around the funnel, and to its middle. */
const [AROUND, INTO] = [9, 4.5]
/** The wind throws a boat to this distance, in times the radius. */
const THROW = 1.9

/** Meters from the middle of the funnel. */
export const farFrom = (
  {
    plan: {
      whirl: [x, z],
    },
  }: World,
  [a, b]: Point
) => Math.hypot(a - x, b - z)

/** Height of the water, in meters: 0 at the rim and outside, and deep in the middle. The shader of the funnel has the same line. */
export function waterAt(
  {
    plan: {
      whirl: [, , radius, deep],
    },
  }: World,
  far: number
): number {
  const inside = Math.max(0, 1 - far / radius)

  return inside && -deep * ((1 - THROAT.part) * inside ** STEEP + THROAT.part * Math.exp(-((far / THROAT.wide) ** 2)))
}

/** The current at a point, in meters in one second. */
export function currentAt(world: World, at: Point): Point {
  const [x, z, radius] = world.plan.whirl
  const far = Math.max(0.1, farFrom(world, at))
  const force = Math.max(0, 1 - far / (radius * PULL.reach)) ** 1.4 * 2.6
  const [a, b] = [(at[0] - x) / far, (at[1] - z) / far]

  return [(-b * AROUND - a * INTO) * force, (a * AROUND - b * INTO) * force]
}

/** Where a boat falls that came in with this angle: calm water outside, as near as possible to its way. */
export function calmWater(
  world: World,
  angle: number,
  fits: (x: number, z: number, turn: number) => boolean
): { at: Point; turn: number } | null {
  const [x, z, radius] = world.plan.whirl

  for (let n = 0; n < 32; n++) {
    const side = angle + Math.ceil(n / 2) * (n % 2 ? 1 : -1) * (Math.PI / 16)
    const at: Point = [x + Math.cos(side) * radius * THROW, z + Math.sin(side) * radius * THROW]
    // It looks away from the funnel.
    const turn = Math.PI / 2 - side

    if (canSail(world, ...at) && fits(...at, turn)) {
      return { at, turn }
    }
  }

  return null
}
