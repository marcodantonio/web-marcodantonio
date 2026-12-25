/** What the page and the server say to each other about the visitors on the map. */

export const CROWD_PATH = '/api/crowd'
/** Visitors that one map shows. */
export const MOST = 16
/** Milliseconds: between two steps of one visitor, between two signs of a visitor who is alone, and until a silent one is gone. */
export const PACE = { step: 200, alive: 25_000, gone: 70_000 }
/** How a visitor moves. */
export const KINDS = ['foot', 'board', 'boat', 'car', 'air', 'away'] as const

/** Where a visitor is: place in meters, direction, number of the kind, and 1 for a wave of the hand. */
export type Step = [x: number, y: number, z: number, turn: number, kind: number, waves: number]
/** The server says where somebody is, or that somebody left. */
export type News = [id: string, step: Step | null]

const LIMITS: Array<[least: number, most: number]> = [
  [-200, 900],
  [-40, 200],
  [-200, 700],
  [-1000, 1000],
  [0, KINDS.length - 1],
  [0, 1],
]

/** Reads a step from a visitor. Null when it is not possible. */
export function readStep(text: unknown): Step | null {
  if (typeof text !== 'string' || text.length > 90) {
    return null
  }

  try {
    const step: unknown = JSON.parse(text)
    const right =
      Array.isArray(step) &&
      step.length === LIMITS.length &&
      step.every(
        (value, i) =>
          typeof value === 'number' &&
          value >= LIMITS[i]![0] &&
          value <= LIMITS[i]![1] &&
          (i < 4 || Number.isInteger(value))
      )

    return right ? (step as Step) : null
  } catch {
    return null
  }
}
