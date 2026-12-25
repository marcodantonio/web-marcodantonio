import { type Grouped, noise } from './shapes.ts'

/** A block that belongs to no skill. */
export const NO_SKILL = 99
/** Space that one skill takes, for hover and for its label, and its category. */
export type Box = { x: number; y: number; z: number; w: number; h: number; d: number; group: number }
/** Left, right, low, high, back, front and category of one skill, in cells. */
type Edges = [number, number, number, number, number, number, number]
type Cell = [x: number, y: number, z: number, kind: number, group: number, part: number, size?: number]

const [GREEN, CYAN, PINK, NAVY, STEEL, MANGO] = [0, 1, 2, 3, 4, 5]
const LIVELY = [CYAN, MANGO, PINK, GREEN, STEEL]
/** Cells across the whole scene. */
const ACROSS = 36

/** A screen with code. Each line is one skill. */
function screen(cells: Cell[], group: number, first: number, lines: number, thick: boolean) {
  const tall = lines + 2

  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < 16; x++) {
      const rim = y === 0 || y === tall - 1 || x === 0 || x === 15

      cells.push([x - 16.5, y + 3, -1, rim ? STEEL : NAVY, group, NO_SKILL])

      if (thick) {
        cells.push([x - 16.5, y + 3, -2, STEEL, group, NO_SKILL])
      }
    }
  }

  for (let y = 1; y < 3; y++) {
    for (let x = 0; x < 4; x++) {
      cells.push([x - 10.5, y, -1, STEEL, group, NO_SKILL])
    }
  }

  for (let line = 0; line < lines; line++) {
    const indent = [0, 1, 2, 2, 1, 2, 3, 2, 1, 0, 1, 2, 0][line % 13]!
    const long = 6 + Math.floor(noise(line + 40) * (8 - indent))

    for (let x = 0; x < long; x++) {
      // A gap between words, like real code.
      if (x !== 3) {
        cells.push([
          x + indent - 15.2,
          tall + 1 - line,
          -0.1,
          x < 3 ? LIVELY[line % 5]! : LIVELY[(line + 2) % 5]!,
          group,
          first + line,
          0.78,
        ])
      }
    }
  }
}

/** Two racks. Each unit is one skill. */
function racks(cells: Cell[], group: number, first: number, units: number, deep: number) {
  const left = Math.ceil(units / 2)

  for (let unit = 0; unit < units; unit++) {
    const rack = unit < left ? 0 : 1
    const y = 2 + (rack ? unit - left : unit) * 2.1

    for (let z = 0; z < deep; z++) {
      for (let x = 0; x < 6; x++) {
        const face = z === deep - 1

        cells.push([
          2.5 + rack * 8.5 + x,
          y,
          z - 1.5,
          face ? (x > 3 ? MANGO : x === 0 ? CYAN : LIVELY[(unit * 2 + rack) % 5]!) : NAVY,
          group,
          first + unit,
        ])
      }
    }
  }

  for (let rack = 0; rack < 2; rack++) {
    for (let y = 1; y < 17; y++) {
      for (const x of [-1, 6]) {
        cells.push([2.5 + rack * 8.5 + x, y, -1, NAVY, group, NO_SKILL])
      }
    }
  }
}

/** A neural network. Each neuron is one skill. */
function network(cells: Cell[], group: number, first: number, count: number, links: number) {
  const layers = [3, 4, 3]
  let left = count - 10

  while (left > 0) {
    layers.push(Math.min(4, left))
    left -= 4
  }

  const nodes = layers
    .flatMap((many, layer) =>
      Array.from({ length: many }, (_, i) => ({
        layer,
        x: -16 + layer * (15 / (layers.length - 1)),
        y: -9.5 + ((many - 1) / 2 - i) * 4.1,
      }))
    )
    .slice(0, count)

  nodes.forEach(({ x, y, layer }, i) => {
    for (let at = 0; at < 27; at++) {
      const [a, b, c] = [(at % 3) - 1, (Math.floor(at / 3) % 3) - 1, Math.floor(at / 9) - 1]

      if (Math.abs(a) + Math.abs(b) + Math.abs(c) < 3) {
        cells.push([x + a * 0.9, y + b * 0.9, c * 0.9, [CYAN, PINK, MANGO, GREEN][layer % 4]!, group, first + i, 0.9])
      }
    }

    nodes
      .filter((other) => other.layer === layer + 1)
      .forEach((other) => {
        for (let at = 1; at <= links; at++) {
          const share = 0.2 + (at / (links + 1)) * 0.6

          cells.push([x + (other.x - x) * share, y + (other.y - y) * share, -0.2, STEEL, group, NO_SKILL, 0.36])
        }
      })
  })
}

/** Sorted bars. Each bar is one skill. */
function bars(cells: Cell[], group: number, first: number, count: number) {
  for (let bar = 0; bar < count; bar++) {
    for (let y = 0; y < 2 + bar * 1.5; y++) {
      for (let at = 0; at < 9; at++) {
        cells.push([4 + bar * 3.7 + (at % 3), y - 7, Math.floor(at / 3) - 1, LIVELY[bar % 5]!, group, first + bar])
      }
    }
  }
}

/** Padlocks. Each lock is one skill. */
function locks(cells: Cell[], group: number, first: number, count: number) {
  for (let lock = 0; lock < count; lock++) {
    const x = 2.6 + lock * 3.5

    for (let at = 0; at < 18; at++) {
      const [a, b] = [(at % 3) - 1, Math.floor(at / 3) % 3]

      cells.push([x + a, b - 17, Math.floor(at / 9), a === 0 && b === 1 && at > 8 ? NAVY : MANGO, group, first + lock])
    }

    for (const [a, b] of [
      [-1, 0],
      [-1, 1],
      [0, 2],
      [1, 1],
      [1, 0],
    ] as const) {
      cells.push([x + a * 0.95, b * 0.9 - 14, 0.4, STEEL, group, first + lock, 0.75])
    }
  }
}

/** Center, half width, half depth and most layers of the island under each machine. */
const GROUND = [
  [-9, 0, 9.5, 3.6, 6],
  [9.5, 0, 9.5, 3.6, 2],
  [-9, -18.6, 9, 3.4, 6],
  [10.5, -8, 8, 3, 3],
  [9.6, -18.2, 9.5, 3, 6],
] as const

/**
 * The tech stack as five machines: code on a screen, servers, a neural network,
 * sorted data and locks. Each skill is one part of the machine of its category.
 */
export function stackShape(
  n: number,
  counts: readonly number[],
  span: number
): Grouped & { parts: number[]; boxes: Box[] } {
  const cells: Cell[] = []
  const rich = n > 3000
  const first = counts.map((_, i) => counts.slice(0, i).reduce((sum, value) => sum + value, 0))

  // There is one machine for each of the five categories.
  screen(cells, 0, first[0]!, counts[0]!, rich)
  racks(cells, 1, first[1]!, counts[1]!, rich ? 5 : 3)
  network(cells, 2, first[2]!, counts[2]!, rich ? 7 : 4)
  bars(cells, 3, first[3]!, counts[3]!)
  locks(cells, 4, first[4]!, counts[4]!)

  // The islands use the blocks that are left, layer by layer.
  for (let layer = 0; layer < 6 && cells.length < n; layer++) {
    GROUND.forEach(([x, y, wide, deep, most], group) => {
      if (layer >= most) {
        return
      }

      const shrink = 1 - layer * 0.15

      for (let a = Math.ceil(-wide * shrink); a <= wide * shrink; a++) {
        for (let b = Math.ceil(-deep * shrink); b <= deep * shrink; b++) {
          if ((a / (wide * shrink)) ** 4 + (b / (deep * shrink)) ** 4 <= 1 && cells.length < n) {
            cells.push([
              x + a,
              y - layer,
              b,
              layer ? (noise(cells.length) > 0.3 ? NAVY : STEEL) : GREEN,
              group,
              NO_SKILL,
            ])
          }
        }
      }
    })
  }

  const data = new Float32Array(n * 4)
  const kinds = new Uint8Array(n)
  const groups: number[] = []
  const parts: number[] = []
  const unit = span / ACROSS
  const edges = Array.from({ length: counts.reduce((sum, value) => sum + value, 0) }, (): Edges => [
    Infinity,
    -Infinity,
    Infinity,
    -Infinity,
    Infinity,
    -Infinity,
    0,
  ])

  for (let i = 0; i < n; i++) {
    // Spare blocks hide inside the first island.
    const [x, y, z, kind, group, part, size = 1] = cells[i] ?? [-9, -1, 0, NAVY, 0, NO_SKILL, 0.2]

    data.set([x * unit, y * unit, z * unit, size * unit * 0.95], i * 4)
    kinds[i] = kind
    groups.push(group)
    parts.push(part)

    if (part !== NO_SKILL) {
      const edge = edges[part]!

      edge[0] = Math.min(edge[0], x - size / 2)
      edge[1] = Math.max(edge[1], x + size / 2)
      edge[2] = Math.min(edge[2], y - size / 2)
      edge[3] = Math.max(edge[3], y + size / 2)
      edge[4] = Math.min(edge[4], z - size / 2)
      edge[5] = Math.max(edge[5], z + size / 2)
      edge[6] = group
    }
  }

  return {
    data,
    kinds,
    groups,
    parts,
    boxes: edges.map(([left, right, low, high, back, front, group]) => ({
      x: ((left + right) / 2) * unit,
      y: ((low + high) / 2) * unit,
      z: ((back + front) / 2) * unit,
      w: (right - left) * unit,
      h: (high - low) * unit,
      d: (front - back) * unit,
      group,
    })),
  }
}
