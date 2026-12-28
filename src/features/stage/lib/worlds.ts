import { noise, type Shape } from './shapes.ts'

/**
 * One small world for each project. A world is a floating island of blocks.
 * Blocks with part 0 stand still. The others belong to an agent: a car, a
 * robot, a parcel, a school class. `createWorld` moves the agents. No Three.js here, so
 * Node can test it.
 */
export const WORLDS = 5
/** Agents in one world. Agent 0 is the ground and never moves. */
export const AGENTS = 16
/** Numbers for each agent: x, y, z, scale, turn, light, tilt, spare. */
export const STRIDE = 8
/** Width of an island in cells. */
export const ACROSS = 28
const DEEP = 16

/** Colors that all worlds share. */
export const TOYS = [
  '#57c92f',
  '#2b9438',
  '#2f6f8f',
  '#1d2f52',
  '#465073',
  '#f7fbff',
  '#ffc21a',
  '#ff3f7f',
  '#12c4cf',
  '#c8803a',
  '#ffdf94',
  '#ff6b3d',
  '#7a3ff2',
  '#e9a87c',
  '#123a6b',
  '#0b7fe0',
] as const
const [GRASS, FERN, CIRCUIT, CHASSIS, ROAD, WHITE, YELLOW, PINK, LAGOON, WOOD, SAND, CORAL, PURPLE, SKIN, GLASS, BLUE] =
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const

export type World = Shape & { parts: Uint8Array; spare: number }
type Brick = [x: number, y: number, z: number, size: number, kind: number, part: number]
type Place = readonly [x: number, z: number]

/** Pictures for signs and icons. Each digit is a color of `ink`. */
const PICTURES = {
  note: ['..11111', '..1...1', '..1...1', '..1...1', '.11..11', '111.111', '.1...1.'],
  taco: ['.......', '..222..', '.21212.', '2121212', '1111111', '1111111', '.11111.'],
  plane: ['...1...', '...1...', '.11111.', '1111111', '...1...', '..111..', '.......'],
  bowl: ['..2.2..', '.2.2.2.', '..2.2..', '1111111', '1111111', '.11111.', '..111..'],
  peak: ['...2...', '..222..', '..212..', '.11111.', '.11111.', '1111111', '1111111'],
  heart: ['.11.11.', '1111111', '1111111', '.11111.', '..111..', '...1...'],
  phone: ['.11111.', '1111111', '11...11', '11...11', '.......', '..222..', '.22222.'],
  letter: ['2222222', '1211121', '1121211', '1112111', '1111111'],
  arrow: ['1....', '11...', '111..', '1111.', '11111', '11...', '1.1..'],
} as const

class Yard {
  bricks: Brick[] = []

  put(x: number, y: number, z: number, size: number, kind: number, part = 0) {
    this.bricks.push([x, y, z, size, kind, part])
  }

  /** The visible skin of a box. The corner is its lowest x, y and z. */
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    kind: number | ((i: number, j: number, k: number) => number),
    part = 0,
    cell = 1
  ) {
    for (let j = 0; j < h; j++)
      for (let k = 0; k < d; k++)
        for (let i = 0; i < w; i++) {
          if (j === h - 1 || i === 0 || i === w - 1 || k === 0 || k === d - 1) {
            this.put(
              x + (i + 0.5) * cell,
              y + (j + 0.5) * cell,
              z + (k + 0.5) * cell,
              cell,
              typeof kind === 'number' ? kind : kind(i, j, k),
              part
            )
          }
        }
  }

  /** A flat picture that stands upright. y is its lower edge. */
  picture(
    name: keyof typeof PICTURES,
    x: number,
    y: number,
    z: number,
    cell: number,
    ink: readonly [number, number, number?],
    part = 0
  ) {
    const rows = PICTURES[name]

    for (const [j, row] of rows.entries()) {
      for (const [i, mark] of Array.from(row).entries()) {
        if (mark !== '.') {
          this.put(
            x + (i - (row.length - 1) / 2) * cell,
            y + (rows.length - j - 0.5) * cell,
            z,
            cell,
            ink[Number(mark)] ?? ink[1],
            part
          )
        }
      }
    }
  }

  person(x: number, z: number, shirt: number, part: number, cell = 0.5) {
    for (const [i, j, kind] of [
      [-0.5, 0, CHASSIS],
      [0.5, 0, CHASSIS],
      [-0.5, 1, shirt],
      [0.5, 1, shirt],
      [-0.5, 2, shirt],
      [0.5, 2, shirt],
      [-1.4, 1.8, SKIN],
      [1.4, 1.8, SKIN],
    ] as const) {
      this.put(x + i * cell, (j + 0.5) * cell, z, cell * 0.95, kind, part)
    }

    this.put(x, 3.7 * cell, z, cell * 1.35, SKIN, part)
    this.put(x, 4.35 * cell, z, cell * 1.2, WOOD, part)
  }

  palm(x: number, z: number, tall: number) {
    for (let j = 0; j < tall; j++) {
      this.put(x + j * j * 0.02, j + 0.4, z, 0.7, WOOD)
    }

    for (let i = 0; i < 15; i++) {
      const out = 1 + Math.floor(i / 5) * 0.8
      const angle = (i % 5) * 1.257 + x

      this.put(
        x + tall * tall * 0.02 + Math.cos(angle) * out,
        tall + 0.7 - out * out * 0.17,
        z + Math.sin(angle) * out,
        0.9 - out * 0.12,
        i % 2 ? FERN : GRASS
      )
    }
  }
}

const SHIRTS = [PINK, LAGOON, YELLOW, CORAL, PURPLE]
/** The assistant, its desks, the phone and the gate. x and z in cells. */
const DESKS = [
  [-10.5, -5],
  [-4, -6],
  [4, -6],
  [10.5, -5],
] as const
const PHONE = [-9.5, 5] as const
const GATE = [9.5, 5] as const
const RACKS = [3, 7.5, 12] as const
/** The products on the belt of the second world. Agent 1 is the first one. */
export const PRODUCTS = ['spray', 'pump', 'jar', 'tube', 'spray', 'jar', 'pump'] as const

const onPath = (x: number, z: number, [ax, az]: Place, [bx, bz]: Place) => {
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))

  return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < 0.62
}

/** A core that takes requests by phone and gives them to specialist robots. */
function assistant(yard: Yard) {
  yard.box(-2, 0, -2, 4, 1, 4, CHASSIS)
  yard.box(-1.5, 1, -1.5, 3, 1, 3, LAGOON)
  yard.box(
    -1.8,
    -1.8,
    -1.8,
    4,
    4,
    4,
    (i, j, k) =>
      k === 3 && j === 2 && (i === 0 || i === 3)
        ? LAGOON
        : k === 3 && j === 0 && i > 0 && i < 3
          ? YELLOW
          : k === 3
            ? GLASS
            : PURPLE,
    1,
    0.9
  )

  yard.put(0, 2.2, 0, 0.6, WHITE, 1)
  yard.put(0, 2.9, 0, 0.9, YELLOW, 1)

  for (const [i, [x, z]] of DESKS.entries()) {
    const paint = [PINK, YELLOW, GRASS, CORAL][i]!

    yard.box(x - 2, 0, z + 1.2, 4, 1, 1, WOOD)
    yard.box(-1.2, 0.3, -0.8, 3, 3, 2, paint, i + 2, 0.8)
    yard.box(-0.9, 2.8, -0.7, 3, 2, 2, (u, v, w) => (w === 1 && v === 0 && u !== 1 ? LAGOON : WHITE), i + 2, 0.6)
    yard.put(0, 4.3, 0, 0.4, YELLOW, i + 2)
    yard.put(-1.5, 1.7, 0.3, 0.55, WHITE, i + 2)
    yard.put(1.5, 1.7, 0.3, 0.55, WHITE, i + 2)
  }

  yard.box(PHONE[0] - 1.5, 0, PHONE[1] - 1, 3, 1, 2, WHITE)
  yard.picture('phone', 0, 0, 0, 0.62, [WHITE, PINK, WHITE], 6)

  for (let card = 7; card <= 12; card++) {
    yard.picture('letter', 0, 0, 0, 0.36, [WHITE, WHITE, [PINK, LAGOON, YELLOW][card % 3]!], card)
  }

  yard.box(GATE[0] - 2.4, 0, GATE[1] - 0.5, 1, 4, 1, CHASSIS)
  yard.box(GATE[0] + 1.4, 0, GATE[1] - 0.5, 1, 2, 1, CHASSIS)

  for (let i = 0; i < 5; i++) {
    yard.put(i * 0.8, 0, 0, 0.7, i % 2 ? WHITE : CORAL, 13)
  }

  yard.palm(12.6, 0.4, 6)

  return (x: number, z: number) => {
    if (DESKS.some((desk) => onPath(x, z, desk, [0, 0])) || onPath(x, z, PHONE, [0, 0]) || onPath(x, z, GATE, [0, 0])) {
      return LAGOON
    }

    return Math.hypot(x, z) < 4.5 ? SAND : (x * 7 + z * 3) % 5 ? GRASS : FERN
  }
}

/** Products pass under a camera, and a headset shows them. */
function studio(yard: Yard) {
  yard.box(-14, 0, 1, 28, 1, 4, (i, _, k) => (k === 1 || k === 2 ? CHASSIS : i % 3 ? CIRCUIT : LAGOON))

  for (const [i, name] of PRODUCTS.entries()) {
    const part = i + 1
    const paint = [LAGOON, PINK, YELLOW, PURPLE, CORAL, BLUE, GRASS][i]!

    if (name === 'jar') {
      yard.box(-1.4, 0, -1.4, 4, 2, 4, paint, part, 0.7)
      yard.box(-1.4, 1.4, -1.4, 4, 1, 4, WHITE, part, 0.7)
    } else if (name === 'tube') {
      yard.box(-0.6, 0, -0.6, 2, 1, 2, WHITE, part, 0.6)
      yard.box(-0.9, 0.6, -0.6, 3, 5, 2, (_, j) => (j === 2 ? WHITE : paint), part, 0.6)
    } else {
      yard.box(-1, 0, -1, 3, 4, 3, (_, j, k) => (k === 2 && j > 0 && j < 3 ? WHITE : paint), part, 0.68)
      yard.box(-0.3, 2.7, -0.3, 1, 2, 1, WHITE, part, 0.6)
      yard.box(
        -0.3,
        3.8,
        -0.6,
        name === 'spray' ? 2 : 4,
        name === 'spray' ? 2 : 1,
        2,
        name === 'spray' ? CHASSIS : WHITE,
        part,
        0.6
      )
    }
  }

  // The camera runs on a rail over the belt.
  for (let x = -9; x <= 9; x++) {
    yard.put(x, 9.5, 1, 0.8, x % 3 ? CHASSIS : YELLOW)
  }

  for (const x of [-9, 9]) {
    yard.box(x - 0.5, 0, 0, 1, 10, 1, CHASSIS)
  }

  yard.box(-1, 0, -0.9, 3, 3, 3, CHASSIS, 8, 0.7)
  yard.box(-0.65, 0.35, 1.2, 2, 2, 1, LAGOON, 8, 0.65)
  yard.put(0, 2.5, 0, 0.8, CORAL, 8)

  // The headset on its stand.
  yard.box(-11, 0, -7, 5, 2, 4, SAND)
  yard.box(
    -2.4,
    0,
    -0.6,
    7,
    3,
    2,
    (i, j, k) => (k === 1 && i > 0 && i < 6 ? ((i + j) % 4 ? GLASS : LAGOON) : WHITE),
    9,
    0.7
  )
  yard.box(-2.4, 0.7, -3, 1, 1, 4, WHITE, 9, 0.6)
  yard.box(1.9, 0.7, -3, 1, 1, 4, WHITE, 9, 0.6)

  // A wall of examples that the model learns from.
  for (let i = 0; i < 11; i++)
    for (let j = 0; j < 7; j++) {
      const at = Math.floor(i / 2) + Math.floor(j / 2) * 5

      yard.put(
        i + 1.5,
        j + 0.5,
        -6,
        0.94,
        i % 2 === 0 || j % 2 === 0 ? WHITE : [LAGOON, PINK, YELLOW, PURPLE, CORAL, GRASS][Math.floor(noise(at) * 6)]!
      )
    }

  yard.palm(-13, -2.5, 5)
  yard.palm(12.8, -3, 4)

  return (x: number, z: number) =>
    z > 5 ? ((x + z * 3) % 5 ? GRASS : FERN) : (Math.floor(x) + Math.floor(z)) % 2 ? SAND : WHITE
}

/** A home, a gate, and three racks. Requests travel to the service they need. */
function homelab(yard: Yard) {
  yard.box(-13, 0, -7, 7, 5, 5, (i, j, k) => (k === 4 && i === 3 && j < 3 ? WOOD : WHITE))

  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 9 - j * 2; i++)
      for (let k = 0; k < 6; k++) {
        if (i === 0 || i === 8 - j * 2 || j === 3 || k === 5) {
          yard.put(-13.5 + j + i, 5.5 + j, -7.2 + k, 1, k % 2 ? CORAL : PINK)
        }
      }

  // Windows light up when the home automation says so.
  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ] as const) {
    yard.put(u - 0.5, v, 0, 0.94, YELLOW, 14)
    yard.put(u - 0.5, v, 0, 0.94, YELLOW, 15)
  }

  for (const [r, x] of RACKS.entries()) {
    yard.box(x - 1.5, 0, -7, 3, 9, 3, (i, j, k) => (k === 2 && j % 3 !== 0 ? CIRCUIT : (i + j) % 5 ? CHASSIS : CIRCUIT))

    for (let slot = 0; slot < 3; slot++) {
      yard.box(
        -1.4,
        0,
        -0.5,
        4,
        2,
        2,
        (i, j, k) =>
          k === 1 && j === 1 && i > 1
            ? [YELLOW, WHITE][i % 2]!
            : [
                [PINK, LAGOON, YELLOW],
                [PURPLE, CORAL, GRASS],
                [BLUE, YELLOW, PINK],
              ][r]![slot]!,
        1 + r * 3 + slot,
        0.7
      )
    }
  }

  yard.box(-5.5, 0, 1, 1, 5, 1, PURPLE)
  yard.box(-5.5, 0, 5, 1, 5, 1, PURPLE)
  yard.box(-5.5, 5, 1, 1, 1, 5, (_, __, k) => (k % 2 ? YELLOW : PURPLE))

  for (let packet = 10; packet <= 13; packet++) {
    yard.box(-0.5, 0, -0.5, 2, 2, 2, [YELLOW, LAGOON, PINK, WHITE][packet - 10]!, packet, 0.55)
  }

  yard.palm(-12.6, 5.5, 5)
  yard.palm(12.4, 6, 4)

  return (x: number, z: number) => {
    if (z > 3 && z < 4 && x < 13) {
      return x < -5 ? ROAD : LAGOON
    }

    const lane = RACKS.findIndex((rack) => Math.abs(x - rack) < 0.6)

    if (lane >= 0 && z < 4) {
      return [PINK, YELLOW, BLUE][lane]!
    }

    return (x * 5 + z * 3) % 4 ? GRASS : FERN
  }
}

/** Twelve classrooms. Each agent is the class that fills one room. */
function rooms(yard: Yard) {
  for (let x = -12; x <= 12; x++)
    for (let z = -7; z <= 5; z++) {
      if ((x + 12) % 6 === 0 || (z + 7) % 4 === 0) {
        const door = (z + 7) % 4 === 0 && z > -7 && (x + 12) % 6 === 3

        if (!door) {
          yard.put(x, 0.5, z, 1, WHITE)
        }
      }
    }

  for (let room = 0; room < 12; room++) {
    const x = -9 + (room % 4) * 6
    const z = -5 + Math.floor(room / 4) * 4

    for (const at of [-1.4, 0, 1.4]) {
      yard.put(x + at, 0.35, z + 0.7, 0.75, WOOD)
    }

    for (const at of [-1.4, 0, 1.4]) {
      yard.person(at, -0.3, SHIRTS[(room + Math.round(at) + 5) % 5]!, room + 1, 0.42)
    }

    // A lamp hangs over a room in use.
    yard.put(0, 3.2, 0, 0.8, YELLOW, room + 1)
  }

  yard.picture('arrow', 0.6, 0, 0, 0.6, [PINK, PINK], 13)

  return (x: number, z: number) => {
    const room = Math.floor((x + 12) / 6) + Math.floor((z + 7) / 4) * 4

    return Math.abs(x) < 12 && z > -7 && z < 5
      ? [LAGOON, SAND, BLUE][(room + Math.floor(room / 4)) % 3]!
      : (x * 3 + z) % 4
        ? GRASS
        : FERN
  }
}

/** Five things to do. The best match climbs to the top. */
function podium(yard: Yard) {
  const pictures = ['note', 'plane', 'bowl', 'peak', 'taco'] as const

  for (const [i, name] of pictures.entries()) {
    const paint = [PURPLE, BLUE, PINK, FERN, CORAL][i]!

    yard.box(-1.5, -5, -1.5, 3, 6, 3, (_, j) => (j === 5 ? WHITE : paint), i + 1)
    yard.picture(name, 0, 1.4, 0, 0.62, [WHITE, paint, name === 'peak' ? WHITE : YELLOW], i + 1)
  }

  yard.person(0, 0, YELLOW, 6, 0.95)

  for (let heart = 7; heart <= 10; heart++) {
    yard.picture('heart', 0, 0, 0, 0.3, [PINK, PINK], heart)
  }

  yard.palm(-12.5, -5, 6)
  yard.palm(12.5, -4, 5)

  return (x: number, z: number) =>
    Math.hypot(x / 2, z) < 6 ? (Math.floor(Math.hypot(x / 2, z)) % 2 ? SAND : YELLOW) : (x + z) % 4 ? GRASS : FERN
}

const PLANS = [assistant, studio, homelab, podium, rooms]

/** The island of a project, `span` units wide. `spare` counts the blocks left for the hardware below. */
export function worldShape(world: number, n: number, span: number): World {
  const yard = new Yard()
  const ground = PLANS[world]!(yard)
  const cell = span / ACROSS
  const bricks: Brick[] = []

  for (let z = 0; z < DEEP; z++)
    for (let x = 0; x < ACROSS; x++) {
      const [atX, atZ] = [x - ACROSS / 2 + 0.5, z - DEEP / 2 + 0.5]

      bricks.push([atX, -0.5, atZ, 1, ground(atX, atZ), 0])
    }

  bricks.push(...yard.bricks)
  const spare = n - bricks.length
  const data = new Float32Array(n * 4)
  const kinds = new Uint8Array(n)
  const parts = new Uint8Array(n)

  // The hardware under the ground: layers that shrink to a keel. It never gets deep enough to reach the text.
  for (let layer = 1; layer <= 6; layer++) {
    const w = ACROSS - layer * 2 - Math.max(0, layer - 2) * 2
    const d = DEEP - layer * 2 - Math.floor(layer / 3)

    for (let z = 0; z < d; z++)
      for (let x = 0; x < w; x++) {
        const seed = layer * 997 + z * 41 + x
        const skin = layer === 1 || z === 0 || x === 0 || z === d - 1 || x === w - 1 || layer === 6

        if (skin && bricks.length < n && (layer < 3 || noise(seed) > 0.12)) {
          bricks.push([
            x - w / 2 + 0.5,
            -0.5 - layer,
            z - d / 2 + 0.5,
            1,
            noise(seed + 3) > 0.45 ? CIRCUIT : CHASSIS,
            0,
          ])
        }
      }
  }

  // The rest hides inside the island until the next flight.
  while (bricks.length < n) {
    bricks.push([(noise(bricks.length) - 0.5) * 16, -2, (noise(bricks.length + 5) - 0.5) * 6, 0.3, CIRCUIT, 0])
  }

  for (let i = 0; i < n; i++) {
    const [x, y, z, size, kind, part] = bricks[i]!

    data.set([x * cell, y * cell, z * cell, size * cell * 0.96], i * 4)
    kinds[i] = kind
    parts[i] = part
  }

  return { data, kinds, parts, spare }
}

type Random = () => number
export type Live = { agents: Float32Array; update(delta: number, taste: readonly number[], still?: boolean): void }

const between = (random: Random, low: number, high: number) => low + random() * (high - low)
const near = (rate: number, delta: number) => 1 - Math.exp(-rate * delta)

/** Moves the agents of one world. Nothing here runs on a fixed loop. */
export function createWorld(world: number, random: Random = Math.random): Live {
  const agents = new Float32Array(AGENTS * STRIDE)
  const set = (agent: number, x: number, y: number, z: number, scale = 1, turn = 0, light = 0, tilt = 0) => {
    agents.set([x, y, z, scale, turn, light, tilt, 0], agent * STRIDE)
  }

  set(0, 0, 0, 0)

  return { agents, update: [liveAssistant, liveStudio, liveHomelab, livePodium, liveRooms][world]!(set, random) }
}

type Mover = (
  set: (
    agent: number,
    x: number,
    y: number,
    z: number,
    scale?: number,
    turn?: number,
    light?: number,
    tilt?: number
  ) => void,
  random: Random
) => Live['update']

/** Goes from one point to the next and says when it arrives. */
function walk(at: { x: number; z: number }, [x, z]: Place, step: number) {
  const gap = Math.hypot(x - at.x, z - at.z)
  const part = gap > step ? step / gap : 1

  at.x += (x - at.x) * part
  at.z += (z - at.z) * part

  return part === 1
}

const liveAssistant: Mover = (set, random) => {
  const cards = Array.from({ length: 6 }, (_, i) => ({
    x: PHONE[0],
    z: PHONE[1],
    stage: -1,
    desk: 0,
    wait: i * 1.1 + random() * 2,
    size: 0,
    pace: between(random, 4, 7),
    done: false,
  }))
  const robots = DESKS.map(() => ({ work: 0, turn: 0 }))
  let time = random() * 9
  let ring = 0
  let gate = 0
  let thought = 0

  return (delta) => {
    time += delta
    ring = Math.max(0, ring - delta)
    thought = Math.max(0, thought - delta * 1.6)
    let asks = false

    for (const [i, card] of cards.entries()) {
      card.wait -= delta

      // Stages: call, core, desk, core again, gate. Then a new call.
      if (card.stage < 0 && card.wait < 0) {
        Object.assign(card, {
          x: PHONE[0],
          z: PHONE[1],
          stage: 0,
          desk: Math.floor(random() * 4),
          pace: between(random, 4, 8),
          done: false,
        })
        ring = 1.1
      } else if (card.stage >= 0 && card.wait < 0) {
        const goals: readonly Place[] = [
          [0, 0],
          [DESKS[card.desk]![0], DESKS[card.desk]![1] + 1.6],
          [0, 0],
          GATE,
          [GATE[0] + 5, GATE[1] + 0.2],
        ]
        const goal = goals[card.stage]!

        asks ||= card.stage === 4

        if (walk(card, goal, card.pace * delta)) {
          if (card.stage === 1) {
            robots[card.desk]!.work = card.wait = between(random, 0.8, 3.2)
            card.done = true
          } else if (card.stage === 3) {
            // The gate is the check before an action goes out.
            card.wait = between(random, 0.5, 1.4)
          } else if (card.stage !== 4) {
            thought = 1
            card.wait = 0.25
          }

          card.stage = card.stage === 4 ? -1 : card.stage + 1
          card.wait = card.stage < 0 ? between(random, 0.5, 5) : card.wait
        }
      }

      const inside = Math.hypot(card.x, card.z) < 2.6

      card.size += (Number(card.stage >= 0 && !inside && card.x < 13) - card.size) * near(9, delta)
      set(
        i + 7,
        card.x,
        1.6 + Math.sin(time * 3 + i) * 0.25,
        card.z,
        card.size < 0.02 ? 0 : card.size,
        Math.sin(time * 1.3 + i) * 0.4 - 0.4,
        card.done ? 0.55 : 0.1
      )
    }

    set(
      1,
      0,
      5 + Math.sin(time * 1.1) * 0.35 + thought * 0.7,
      0,
      1 + thought * 0.16,
      Math.sin(time * 0.45) * 0.7 + thought * thought * Math.PI * 2,
      0.1 + thought * 0.35
    )

    for (const [i, robot] of robots.entries()) {
      robot.work -= delta
      const busy = robot.work > 0
      const home = Math.atan2(-DESKS[i]![0], -DESKS[i]![1] + 5)

      robot.turn +=
        ((busy ? Math.sin(time * 9) * 0.25 : home + Math.sin(time * 0.6 + i * 2) * 0.4) - robot.turn) * near(6, delta)
      set(
        i + 2,
        DESKS[i]![0],
        busy ? Math.abs(Math.sin(time * 11 + i)) * 0.55 : Math.sin(time * 1.2 + i) * 0.12 + 0.12,
        DESKS[i]![1],
        1,
        robot.turn,
        busy ? 0.32 : 0
      )
    }

    set(
      6,
      PHONE[0],
      1.4 + Math.min(1, ring) * 0.8,
      PHONE[1],
      1,
      -0.35,
      ring > 0 ? 0.35 : 0,
      Math.sin(time * 42) * 0.28 * Math.min(1, ring)
    )
    gate += (Number(asks) - gate) * near(8, delta)
    set(13, GATE[0] - 1.9, 2.3, GATE[1] + 0.8, 1, 0, 0.15 + gate * 0.3, gate * 1.35)
  }
}

const liveStudio: Mover = (set, random) => {
  const edge = ACROSS / 2 - 1
  const items = PRODUCTS.map((_, i) => ({
    x: edge - i * 4.2,
    turn: random() * 6,
    spin: between(random, -1.6, 1.6),
    size: between(random, 0.85, 1.15),
    hop: 0,
  }))
  const camera = { x: 0, goal: 3, wait: 1, flash: 0 }
  let pace = 2.4
  let wish = 2.4
  let time = random() * 9

  return (delta) => {
    time += delta
    camera.wait -= delta
    camera.flash = Math.max(0, camera.flash - delta * 2.6)
    camera.x += (items[camera.goal]!.x - camera.x) * near(5, delta)

    if (camera.wait < 0) {
      // A picture of one product. Its next turn and size make a new example.
      const shot = items[camera.goal]!

      camera.flash = shot.hop = 1
      shot.spin = between(random, -2.6, 2.6)
      camera.wait = between(random, 0.7, 2.2)
      const inside = items.flatMap((item, i) => (Math.abs(item.x) < 8 && i !== camera.goal ? [i] : []))

      camera.goal = inside[Math.floor(random() * inside.length)] ?? 0
      wish = between(random, 1.2, 4)
    }

    pace += (wish - pace) * near(1.5, delta)

    for (const [i, item] of items.entries()) {
      item.x += pace * delta
      item.turn += item.spin * delta
      item.hop = Math.max(0, item.hop - delta * 1.8)

      if (item.x > edge) {
        item.x = Math.min(-edge, Math.min(...items.map((other) => other.x)) - between(random, 3.7, 5))
        item.size = between(random, 0.8, 1.2)
      }

      const shown = Math.min(1, Math.max(0, (edge - Math.abs(item.x)) / 1.6))

      set(i + 1, item.x, 1.02 + Math.sin(item.hop * Math.PI) * 1.5, 3, shown * item.size, item.turn, item.hop * 0.3)
    }

    set(8, Math.max(-7.6, Math.min(7.6, camera.x)), 7.2 - camera.flash * 0.35, 1.4, 1, 0, camera.flash, 0)
    set(9, -8.5, 3.4 + Math.sin(time * 1.2) * 0.45, -4.4, 1.15, Math.sin(time * 0.7) * 0.8, 0.12)
  }
}

const liveHomelab: Mover = (set, random) => {
  const services = Array.from({ length: 9 }, () => ({
    out: 0,
    wait: between(random, 1, 16),
    hit: 0,
    spin: 0,
    slide: 0,
  }))
  const packets = Array.from({ length: 4 }, (_, i) => ({
    x: -13,
    y: 0.4,
    z: 3.5,
    leg: -1,
    goal: 0,
    wait: i * 0.8 + random(),
    pace: 6,
  }))
  const lights = [
    { on: 1, wait: 2, value: 1 },
    { on: 0, wait: 4, value: 0 },
  ]
  let time = random() * 9

  return (delta) => {
    time += delta

    for (const [i, packet] of packets.entries()) {
      packet.wait -= delta

      if (packet.leg < 0 && packet.wait < 0) {
        Object.assign(packet, {
          x: -13,
          y: 0.4,
          z: 3.5,
          leg: 0,
          goal: Math.floor(random() * 9),
          pace: between(random, 4.5, 9),
        })
      } else if (packet.leg >= 0 && packet.wait < 0) {
        const rack = RACKS[Math.floor(packet.goal / 3)]!
        const top = 1 + (packet.goal % 3) * 2.8

        if (packet.leg === 0 && walk(packet, [-5, 3.5], packet.pace * delta)) {
          // The gate checks who asks.
          packet.leg = 1
          packet.wait = between(random, 0.15, 0.7)
        } else if (packet.leg === 1 && walk(packet, [rack, 3.5], packet.pace * delta)) {
          packet.leg = 2
        } else if (packet.leg === 2 && walk(packet, [rack, -2.6], packet.pace * delta)) {
          packet.leg = 3
        } else if (
          packet.leg === 3 &&
          Math.abs((packet.y += Math.sign(top - packet.y) * packet.pace * delta) - top) < 0.25
        ) {
          services[packet.goal]!.hit = 1
          packet.leg = -1
          packet.wait = between(random, 0.2, 2.6)
        }
      }

      set(
        i + 10,
        packet.x,
        packet.y + Math.sin(time * 5 + i) * 0.1,
        packet.z,
        packet.leg < 0 ? 0 : 1.15,
        time * 1.6 + i,
        0.45
      )
    }

    for (const [i, service] of services.entries()) {
      service.wait -= delta
      service.hit = Math.max(0, service.hit - delta * 1.8)

      if (service.wait < 0) {
        // A container restarts: out of the rack, one turn, back in.
        service.out = service.out ? 0 : 1
        service.spin += service.out ? Math.PI * 2 : 0
        service.wait = service.out ? between(random, 0.7, 1.6) : between(random, 4, 20)
      }

      service.spin *= 1 - near(service.out ? 1.5 : 7, delta)
      service.slide += (service.out * 2.4 - service.slide) * near(7, delta)

      set(
        i + 1,
        RACKS[Math.floor(i / 3)]!,
        0.9 + (i % 3) * 2.8,
        -4 + service.slide + service.hit * 0.5,
        1,
        service.spin,
        0.06 + service.hit * 0.6
      )
    }

    for (const [i, light] of lights.entries()) {
      light.wait -= delta

      if (light.wait < 0) {
        light.on = 1 - light.on
        light.wait = between(random, 1.5, 7)
      }

      light.value += (light.on - light.value) * near(8, delta)
      set(14 + i, i ? -7.5 : -11.5, 1.6, -2.1, 1, 0, light.value * 0.6)
    }
  }
}

const liveRooms: Mover = (set, random) => {
  const rooms = Array.from({ length: 12 }, () => ({ left: random() < 0.45 ? between(random, 2, 9) : 0, size: 0 }))
  const hand = { room: 0, x: 0, z: 0, wait: 1, tap: 0 }
  let time = random() * 9

  return (delta) => {
    time += delta
    hand.wait -= delta
    hand.tap = Math.max(0, hand.tap - delta * 2.4)
    const x = -9 + (hand.room % 4) * 6
    const z = -5 + Math.floor(hand.room / 4) * 4

    hand.x += (x - hand.x) * near(6, delta)
    hand.z += (z - hand.z) * near(6, delta)

    // The arrow books a free room, then looks for another one.
    if (hand.wait < 0) {
      rooms[hand.room]!.left = between(random, 4, 15)
      hand.tap = 1
      hand.wait = between(random, 0.8, 2.4)
      const open = rooms.flatMap((room, i) => (room.left <= 0 ? [i] : []))

      hand.room = open.length ? open[Math.floor(random() * open.length)]! : Math.floor(random() * 12)
    }

    for (const [i, room] of rooms.entries()) {
      room.left -= delta
      room.size += (Number(room.left > 0) - room.size) * near(8, delta)
      const bounce = room.left > 0 ? Math.abs(Math.sin(time * 3 + i)) * 0.12 : 0

      set(
        i + 1,
        -9 + (i % 4) * 6,
        bounce,
        -5 + Math.floor(i / 4) * 4,
        room.size < 0.02 ? 0 : room.size * 1.15,
        0,
        room.size * 0.35
      )
    }

    set(
      13,
      hand.x,
      3.8 + Math.sin(time * 2.6) * 0.35 - Math.sin(hand.tap * Math.PI) * 1.6,
      hand.z,
      1.1,
      Math.sin(time) * 0.4 - 0.5,
      0.5 + hand.tap * 0.5
    )
  }
}

const livePodium: Mover = (set, random) => {
  const spots = Array.from({ length: 5 }, (_, i) => ({ x: (i - 2) * 4.6, y: 0, turn: 0 }))
  const hearts = Array.from({ length: 4 }, () => ({
    age: random() * 2,
    x: 0,
    pace: between(random, 0.4, 0.8),
    sway: random() * 6,
  }))
  /** Places from first to last: the winner is in the middle. */
  const seats = [0, -4.6, 4.6, -9.2, 9.2]
  let time = random() * 9

  return (delta, taste, still = false) => {
    time += delta
    const order = spots.map((_, i) => i).sort((a, b) => (taste[b] ?? 0) - (taste[a] ?? 0) || a - b)

    for (const [rank, item] of order.entries()) {
      const spot = spots[item]!

      if (still) {
        spot.x = seats[rank]!
        spot.y = (taste[item] ?? 0) * 4.2
        spot.turn = 0
        set(item + 1, spot.x, spot.y, -1.5, 1, 0, rank ? 0 : 0.18)
        continue
      }

      const gap = seats[rank]! - spot.x

      spot.x += gap * near(3.4, delta)
      spot.y += ((taste[item] ?? 0) * 4.2 - spot.y) * near(3, delta)
      spot.turn += ((rank ? Math.sin(time * 0.8 + item) * 0.25 : Math.sin(time * 2) * 0.5) - spot.turn) * near(4, delta)
      // Totems that change place pass in front of each other.
      set(
        item + 1,
        spot.x,
        spot.y + Math.sin(time * 1.3 + item * 1.9) * 0.12,
        -1.5 + Math.min(3, Math.abs(gap)) * (item % 2 ? 0.8 : -0.5),
        1,
        spot.turn,
        rank ? 0 : 0.18
      )
    }

    const best = spots[order[0]!]!

    set(6, Math.sin(time * 0.5) * 3, Math.abs(Math.sin(time * 4)) * 0.5, 5.4, 1, Math.PI + Math.sin(time * 0.5) * 0.7)

    for (const [i, heart] of hearts.entries()) {
      heart.age += delta * heart.pace

      if (heart.age > 1) {
        Object.assign(heart, { age: 0, x: between(random, -2.2, 2.2), pace: between(random, 0.35, 0.8) })
      }

      set(
        i + 7,
        best.x + heart.x + Math.sin(heart.age * 5 + heart.sway) * 0.6,
        best.y + 3 + heart.age * 7,
        0,
        Math.sin(heart.age * Math.PI) * 1.2,
        Math.sin(heart.age * 6) * 0.6,
        0.3
      )
    }
  }
}
