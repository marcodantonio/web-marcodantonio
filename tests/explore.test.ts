import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { gunzipSync } from 'node:zlib'
import { findBerth } from '../src/features/explore/lib/dock.ts'
import { MISSIONS, STEPS } from '../src/features/explore/lib/missions.ts'
import { DAY, ERUPTION, eruptionAt, RAIN, rainAt, skyAt, START } from '../src/features/explore/lib/sky.ts'
import { readStep } from '../src/features/explore/lib/steps.ts'
import { NAME, readScore, timeOf } from '../src/features/explore/lib/scores.ts'
import { calmWater, waterAt } from '../src/features/explore/lib/whirl.ts'
import { createLaps, trackAt } from '../src/features/explore/lib/track.ts'
import {
  canSail,
  canStep,
  COLUMN,
  fallFrom,
  findWay,
  FIRST_PART,
  heightAt,
  isSteep,
  nearestFree,
  PARTS,
  type PlaceId,
  PLACES,
  type Point,
  readWorld,
} from '../src/features/explore/lib/world.ts'

const file = readFileSync(new URL('../public/explore/world.bin', import.meta.url))
const world = readWorld(new Uint8Array(gunzipSync(file)).buffer)
const { places, cannons, mooring, track, coins, race } = world.plan

function standOf(id: PlaceId): Point {
  const stand = nearestFree(world, ...places[id].stand)

  if (!stand) {
    throw new Error(`${id} has no free ground`)
  }

  return stand
}

const joined = (from: Point, to: Point | null) =>
  to !== null && findWay(world, from, to).length > 0 && findWay(world, to, from).length > 0

test('the map file is complete and stays small', () => {
  const colors = world.colors.length / 3

  expect(
    world.chunks.every(
      ({ spots, looks }) => looks.length === spots.length * 4 && looks.every((value, i) => i % 4 || value < colors)
    )
  ).toBeTruthy()
  expect(world.chunks.map(({ id }) => id - FIRST_PART).filter((part) => part >= 0)).toStrictEqual([...PARTS.keys()])
  expect(file.length < 5_500_000, `${file.length} bytes`).toBeTruthy()
})

test('bridges join every place, but not the flying island and the race island', { timeout: 60_000 }, () => {
  const apart = PLACES.filter((id) => id !== 'welcome' && !joined(standOf('welcome'), standOf(id)))

  expect(apart).toStrictEqual(['projects', 'tesla'])
})

test('the cliff around the contact island is a fall on the way down and a wall on the way up', () => {
  const [x, z] = places.contact.stand
  let falls = 0

  for (let side = 0; side < 64; side++) {
    const angle = (side / 64) * Math.PI * 2
    const [aheadX, aheadZ] = [Math.sin(angle) * COLUMN, Math.cos(angle) * COLUMN]

    for (let far = 0; far < 120; far++) {
      const at: Point = [x + aheadX * far, z + aheadZ * far]
      const land = heightAt(world, ...at) < 0 ? null : fallFrom(world, at, angle)

      if (land) {
        falls += 1
        expect(!canStep(world, land, at), `${land} goes up to ${at}`).toBeTruthy()
      }
    }
  }

  expect(falls > 0).toBeTruthy()
  // No step is as high as a knee, also on a long slope: half a meter up in one meter is already a lot.
  const way = findWay(world, standOf('welcome'), standOf('contact')).map((at) => heightAt(world, ...at))

  expect(way.every((high, i) => i === 0 || high - way[i - 1] <= 2)).toBeTruthy()
})

test('the walker always finds a way back from below a cliff', () => {
  const { wide, deep, walk } = world
  const middle = (n: number): Point => [((n % wide) + 0.5) * COLUMN, (Math.floor(n / wide) + 0.5) * COLUMN]
  const columnAt = ([x, z]: Point) => Math.floor(z / COLUMN) * wide + Math.floor(x / COLUMN)
  const starts = PLACES.map((id) => columnAt(standOf(id)))
  const [there, back] = [new Set(starts), new Set(starts)]
  const before = new Map<number, number[]>()
  const open = [...starts]

  for (let now = open.pop(); now !== undefined; now = open.pop()) {
    const from = middle(now)

    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const to: Point = [from[0] + a * COLUMN, from[1] + b * COLUMN]
      const end = canStep(world, from, to) ? to : fallFrom(world, from, Math.atan2(a, b))

      if (end) {
        const next = columnAt(end)

        before.set(next, [...(before.get(next) ?? []), now])

        if (!there.has(next)) {
          there.add(next)
          open.push(next)
        }
      }
    }
  }

  open.push(...starts)

  for (let end = open.pop(); end !== undefined; end = open.pop()) {
    for (const now of before.get(end) ?? []) {
      if (!back.has(now)) {
        back.add(now)
        open.push(now)
      }
    }
  }

  // A few single columns on top of stones are left. From there he slides down.
  expect(there.size > 100_000 && walk.length === wide * deep).toBeTruthy()
  expect(there.size - back.size < 120, `${there.size - back.size} columns without a way back`).toBeTruthy()
})

test('each cannon stands on a way and shoots to free ground on the other side', { timeout: 60_000 }, () => {
  const [up, down] = cannons
  // Free ground beside the wheels
  const beside = ([x, z]: Point) =>
    [
      [3, 0],
      [-3, 0],
      [0, 3],
      [0, -3],
    ]
      .map(([a, b]) => nearestFree(world, x + a, z + b))
      .filter(Boolean)

  expect(beside(up.at).some((at) => joined(standOf('welcome'), at))).toBeTruthy()
  expect(beside(down.at).some((at) => joined(standOf('projects'), at))).toBeTruthy()
  expect(joined(standOf('projects'), nearestFree(world, ...up.to))).toBeTruthy()
  expect(joined(standOf('welcome'), nearestFree(world, ...down.to))).toBeTruthy()
})

test('the boat finds a place beside each island, and the gangway reaches the land', () => {
  const PROBES = [
    [0, 4],
    [-1.5, 2.4],
    [1.5, 2.4],
    [-1.5, -3.8],
    [1.5, -3.8],
  ]
  const fits = (x: number, z: number, turn: number) =>
    PROBES.every(([side, far]) =>
      canSail(world, x + Math.sin(turn) * far + Math.cos(turn) * side, z + Math.cos(turn) * far - Math.sin(turn) * side)
    )

  for (const id of PLACES.filter((name) => !['projects', 'tesla'].includes(name))) {
    const [standX, standZ] = places[id].stand
    // From each side the boat comes from the sea to the shore.
    const berths = Array.from({ length: 12 }, (_, n) => (n / 12) * Math.PI * 2)
      .map((side) => {
        for (let far = 90; far > 5; far -= 1) {
          const [x, z] = [standX + Math.sin(side) * far, standZ + Math.cos(side) * far]

          if (canSail(world, x, z) && !canSail(world, x - Math.sin(side) * 6, z - Math.cos(side) * 6)) {
            const berth = findBerth(world, [x, z], side + Math.PI, fits)

            if (berth) {
              return berth
            }
          }
        }

        return null
      })
      .filter((berth) => berth !== null)

    expect(berths.length >= 4, `${id}: ${berths.length}`).toBeTruthy()
    expect(
      berths.every(
        ({ at, angle, edge, land }) =>
          fits(...at, angle) &&
          heightAt(world, ...land) >= 0 &&
          Math.hypot(edge[0] - land[0], edge[1] - land[1]) <= 7.5 &&
          !isSteep(world, ...land)
      )
    ).toBeTruthy()
  }

  expect(findBerth(world, [-50, 200], 0, fits)).toBe(null)
})

test('the funnel is in open sea, and the wind can throw a boat to calm water from each side', () => {
  const [x, z, radius, deep] = world.plan.whirl

  expect(waterAt(world, radius)).toBe(0)
  expect(Math.abs(waterAt(world, 0) + deep) < 0.01).toBeTruthy()

  for (let a = -radius; a <= radius; a++) {
    for (let b = -radius; b <= radius; b++) {
      if (Math.hypot(a, b) < radius) {
        expect(canSail(world, x + a, z + b), `${a} ${b}`).toBeTruthy()
      }
    }
  }

  for (let side = 0; side < 6; side++) {
    const calm = calmWater(world, side, (...at) => canSail(world, at[0], at[1]))

    expect(calm && Math.hypot(calm.at[0] - x, calm.at[1] - z) > radius * 1.5).toBeTruthy()
  }
})

test('the boat can sail from the pier to the beach of the race island', () => {
  const STEP = 2
  const free = (x: number, z: number) =>
    [
      [0, 0],
      [2, 2],
      [2, -2],
      [-2, 2],
      [-2, -2],
    ].every(([a, b]) => canSail(world, x + a, z + b))
  const start = [mooring[0] + 4, mooring[1] + 8]
  const seen = new Set([String(start)])
  const open = [start]
  let near = Infinity

  for (const [x, z] of open) {
    near = Math.min(near, Math.hypot((x - race[0]) / race[2], (z - race[1]) / race[3]))

    for (const next of [
      [x + STEP, z],
      [x - STEP, z],
      [x, z + STEP],
      [x, z - STEP],
    ] satisfies Point[]) {
      if (!seen.has(String(next)) && free(...next)) {
        seen.add(String(next))
        open.push(next)
      }
    }
  }

  expect(near < 1.15, `${near}`).toBeTruthy()
})

test('nothing stands on the race track, and its hills are soft', () => {
  const { line, lane } = track

  for (const [i, [x, z]] of line.entries()) {
    const [a, b] = line[(i + 1) % line.length]
    const far = Math.hypot(a - x, b - z)

    expect(Math.abs(heightAt(world, a, b) - heightAt(world, x, z)) <= 2, `step at ${i}`).toBeTruthy()

    for (let side = 1 - lane; side < lane; side += 0.5) {
      expect(
        heightAt(world, x - ((b - z) / far) * side, z + ((a - x) / far) * side) > 0,
        `something at ${i}, ${side}`
      ).toBeTruthy()
    }
  }
})

test('the sea is open around the map, up to an edge', () => {
  expect(
    [
      [-60, 200],
      [680, 200],
      [300, -60],
      [300, 500],
    ].every(([x, z]) => canSail(world, x, z))
  ).toBeTruthy()
  expect(!canSail(world, -200, 200)).toBeTruthy()
})

test('every golden block has free ground', () => {
  expect(coins.length).toBe(50)
  expect(coins.every(([x, , z]) => heightAt(world, x, z) >= 0)).toBeTruthy()
})

test('a tap on the sea finds the shore only when it is near', () => {
  expect(nearestFree(world, ...standOf('welcome'))).toStrictEqual(standOf('welcome'))
  expect(nearestFree(world, 0, 0)).toBe(null)
  expect(heightAt(world, -1, 5)).toBe(-1)
})

test('a lap needs the whole track in order', () => {
  const whole = createLaps(track, 1)
  const cheat = createLaps(track, 1)
  const at = (step: number) => (track.start + step) % track.line.length

  for (let step = 0; step <= track.line.length; step++) {
    whole.pass(at(step))
  }

  // To and fro over the start line, and a jump over the middle
  for (const step of [0, 5, track.line.length - 5, 0, 5, 90, 5, 0]) {
    cheat.pass(at(step))
  }

  expect(whole.done).toBe(true)
  expect(cheat.done).toBe(false)
  expect(trackAt(track, ...track.line[7]).index).toBe(7)
})

test('the server takes only possible scores with three letters', () => {
  const read = (body: unknown) => readScore(JSON.stringify(body))

  expect(read({ game: 'race', name: 'MDA', value: 45_000, more: 1 })).toStrictEqual({
    game: 'race',
    name: 'MDA',
    value: 45_000,
  })
  expect(read({ game: 'dance', name: 'AB1', value: 7 })).toStrictEqual({ game: 'dance', name: 'AB1', value: 7 })

  for (const wrong of [
    null,
    { game: 'chess', name: 'MDA', value: 5 },
    { game: 'toString', name: 'MDA', value: 5 },
    { game: 'race', name: 'MDA', value: 100 },
    { game: 'dance', name: 'MDA', value: 1.5 },
    { game: 'dance', name: 'mda', value: 5 },
    { game: 'dance', name: 'MARCO', value: 5 },
    { game: 'dance', name: 'KKK', value: 5 },
    { game: 'dance', name: ['MDA'], value: 5 },
  ]) {
    expect(read(wrong), JSON.stringify(wrong)).toBe(null)
  }

  expect(readScore('{')).toBe(null)
  expect(!NAME.test('AB\n')).toBeTruthy()
  expect(timeOf(83_456)).toBe('1:23.45')
})

test(
  'the light of each mission stands on ground that the visitor can reach, or on the sea',
  { timeout: 60_000 },
  () => {
    expect(Object.keys(STEPS)).toStrictEqual([...MISSIONS])

    for (const [x, z] of Object.values(STEPS).flat()) {
      const ground = nearestFree(world, x, z)

      expect(
        heightAt(world, x, z) < 0 ? canSail(world, x, z) : joined(standOf('welcome'), ground),
        `${x},${z}`
      ).toBeTruthy()
    }
  }
)

test('a day has one night, and the change is soft', () => {
  const whole = Object.values(DAY).reduce((sum, part) => sum + part, 0)
  const days = Array.from({ length: whole * 2 }, (_, second) => skyAt(second))

  expect(skyAt(START.light).night).toBe(0)
  expect(skyAt(START.dark).night).toBe(1)
  expect(days.every(({ night, dusk }) => night >= 0 && night <= 1 && dusk >= 0 && dusk <= 1)).toBeTruthy()
  expect(days.every(({ night }, i) => !i || Math.abs(night - days[i - 1].night) < 0.15)).toBeTruthy()
})

test('the rain and the volcano come again and again, and they end', () => {
  expect(rainAt(RAIN.first - 1).rain).toBe(0)
  expect([0, 1, 2].map((n) => rainAt(RAIN.first + RAIN.every * n + 20))).toStrictEqual([
    { rain: 1, storm: true },
    { rain: 1, storm: false },
    { rain: 1, storm: true },
  ])
  expect(rainAt(RAIN.first + RAIN.lasts).rain).toBe(0)
  expect(eruptionAt(ERUPTION.first - 1)).toBe(null)
  expect(eruptionAt(ERUPTION.first + ERUPTION.every + 3)).toBe(3)
  expect(eruptionAt(ERUPTION.first + ERUPTION.lasts)).toBe(null)
})

test('the server passes only possible steps to the other visitors', () => {
  expect(readStep('[235,2.4,366,3.1,0,1]')).toStrictEqual([235, 2.4, 366, 3.1, 0, 1])

  for (const wrong of [
    '',
    '{}',
    '[1,2,3]',
    '[9999,0,0,0,0,0]',
    '[1,1,1,1,9,0]',
    '[1,1,1,1,0.5,0]',
    '["1",1,1,1,0,0]',
    '[1,1,1,1,0,null]',
    `[1,1,1,1,0,0${' '.repeat(90)}]`,
    null,
    new ArrayBuffer(2),
  ]) {
    expect(readStep(wrong), String(wrong)).toBe(null)
  }
})
