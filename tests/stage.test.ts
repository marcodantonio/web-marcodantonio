import { expect, test } from 'vitest'
import { maskShape, PHOTO, planetShape, portraitShape } from '../src/features/stage/lib/shapes.ts'
import { createRoute } from '../src/features/stage/lib/route.ts'
import { freeSpot } from '../src/features/stage/lib/ledges.ts'
import { stackShape } from '../src/features/stage/lib/stack.ts'
import { activeAt, FIRST, playheadAt, snapTime, TRACKS, trackShape } from '../src/features/stage/lib/timeline.ts'
import { scramble } from '../src/lib/scramble.ts'
import { stageProgress } from '../src/features/stage/lib/progress.ts'
import { CHAPTERS, PAINTS, PALETTES, INK, TEXT_SIDE } from '../src/features/stage/lib/palette.ts'
import { resolveTheme } from '../src/lib/theme-preference.ts'

const luminance = (hex: string) => {
  const channel = (at: number) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255

    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }

  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

function contrast(a: string, b: string): number {
  const [one, two] = [luminance(a), luminance(b)]

  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05)
}

const N = 48 * 48
const NOW = 2026.97
const SKILLS = [13, 13, 11, 4, 5]
const relief = { side: 48, data: Float32Array.from({ length: N }, (_, i) => (i % 48 > 12 && i % 48 < 36 ? 0.5 : 0)) }

test('every shape places and paints every block', () => {
  const mask = { width: 8, height: 4, data: new Uint8Array(32).fill(1) }
  for (const { data, kinds } of [
    portraitShape(N, 6, relief),
    trackShape(N, NOW, 17),
    stackShape(N, SKILLS, 9),
    stackShape(4096, SKILLS, 9),
    planetShape(N, 3),
    maskShape(N, mask, 10),
  ]) {
    const n = kinds.length
    expect([N, 4096].includes(n) && data.length === n * 4 && data.every(Number.isFinite)).toBeTruthy()
    expect(kinds.every((kind) => Number.isInteger(kind) && kind >= 0 && kind <= PHOTO)).toBeTruthy()
    expect(new Set(kinds).size > 1, 'a shape needs more than one color').toBeTruthy()
  }
})

test('the portrait stands in front of its background', () => {
  const { data, kinds } = portraitShape(N, 6, relief)
  const depth = (photo: boolean) =>
    Array.from(kinds, (kind, i) => ((kind === PHOTO) === photo ? data[i * 4 + 2] : null)).filter((z) => z !== null)
  expect(Math.min(...depth(true)) > Math.max(...depth(false)) + 0.5).toBeTruthy()
})

test('the text changes side at every chapter, except on the timeline', () => {
  const sides = CHAPTERS.slice(1)
    .filter((name) => name !== 'path')
    .map((name) => TEXT_SIDE[name])
  expect(sides).toStrictEqual(['left', 'right', 'left', 'right', 'left'])
  for (const name of CHAPTERS) expect(PAINTS[name].length).toBe(6)
})

test('each skill owns its own part of the stack, inside its category', () => {
  const { data, groups, parts, boxes } = stackShape(N, SKILLS, 9)
  expect(boxes.length).toBe(46)
  const owner = new Map()
  parts.forEach((part, i) => {
    if (part < 46) owner.set(part, groups[i])
  })
  expect(owner.size).toBe(46)
  expect([owner.get(0), owner.get(13), owner.get(45)]).toStrictEqual([0, 1, 4])
  parts.forEach((part, i) => {
    if (part >= 46) return
    const { x, y, z, w, h, d, group } = boxes[part]
    const half = data[i * 4 + 3] / 2 - 1e-4
    expect(group).toBe(groups[i])
    ;[
      [x, w],
      [y, h],
      [z, d],
    ].forEach(([middle, wide], axis) =>
      expect(Math.abs(data[i * 4 + axis] - middle) + half <= wide / 2 + 1e-3).toBeTruthy()
    )
  })
})

test('the timeline is in order and shows what happens at the same time', () => {
  const starts = TRACKS.map(({ from }) => from)
  expect(starts).toStrictEqual([...starts].sort((x, y) => x - y))
  const names = (when: number) => activeAt(when, NOW).map((i) => TRACKS[i].id)
  expect(names(2024)).toStrictEqual(['bsc', 'aptar'])
  expect(names(2025.1)).toStrictEqual(['bsc', 'thesis', 'netsons'])
  expect(names(2026.5)).toStrictEqual(['netsons'])
  expect(names(NOW)).toStrictEqual(['netsons', 'msc'])
  let last = FIRST
  for (let p = 0; p <= 1; p += 0.01) {
    const when = playheadAt(p, NOW)
    expect(when >= last).toBeTruthy()
    last = when
  }
  expect(Math.abs(playheadAt(1, NOW) - NOW) < 1e-9).toBeTruthy()
})

test('an anchored date snaps to a start, an end or a month', () => {
  expect(snapTime(2025.03, NOW)).toBe(2025)
  expect(snapTime(2024.63, NOW)).toBe(2024.6)
  expect(Math.abs(snapTime(2024.02, NOW) - 2024) < 1e-9).toBeTruthy()
  for (let when = 2023; when <= NOW; when += 0.01) {
    const at = snapTime(when, NOW)
    expect(at >= 2023 && at <= NOW && Math.abs(at - when) <= 0.1).toBeTruthy()
  }
})

test('a jump over many chapters is one direct change', () => {
  const route = createRoute(0)
  let seen = 0
  for (let i = 0; i < 400; i++) {
    route.update(1 / 60, 6)
    if (route.leap > 0) expect([route.at, route.goal], `frame ${(seen = i)}`).toStrictEqual([0, 6])
  }
  expect(seen > 60 && Math.abs(route.at - 6) < 0.01).toBeTruthy()
  const near = createRoute(2)
  for (let i = 0; i < 90; i++) {
    near.update(1 / 60, 3)
    expect(near.leap).toBe(0)
  }
  expect(Math.abs(near.at - 3) < 0.01).toBeTruthy()
})

test('a crate always gets a free place on a surface', () => {
  const surface = { left: 100, right: 400, top: 300 }
  const label = { left: 90, right: 250, top: 230, bottom: 280 }
  for (let i = 0; i < 50; i++) {
    const spot = freeSpot([surface], [label], 80, Math.random)
    expect(spot && spot.x - 40 >= 250 && spot.x + 40 <= 400).toBeTruthy()
  }
  expect(freeSpot([surface], [{ left: 0, right: 900, top: 230, bottom: 280 }], 80, Math.random)).toBe(null)
})

test('scrambled text keeps its spaces and almost its width', () => {
  const width = (letter: string) => (letter === 'i' || letter === '|' ? 4 : letter === 'm' || letter === 'W' ? 14 : 9)
  const text = 'mini timeline mmmm iiii'
  const long = (value: string) => Array.from(value).reduce((sum, letter) => sum + width(letter), 0)
  for (let run = 0; run < 500; run++) {
    const noise = scramble(text, width, Math.random)
    expect(noise.length).toBe(text.length)
    Array.from(text).forEach((letter, i) => expect(noise[i] === ' ').toBe(letter === ' '))
    expect(Math.abs(long(noise) - long(text)) <= 10, noise).toBeTruthy()
  }
})

test('stage progress is continuous and ends on the last shape', () => {
  const tops = [0, 1000, 2200, 6000]
  let last = 0
  for (let y = 0; y <= 6000; y += 25) {
    const value = stageProgress(y, 900, tops)
    expect(value >= last && value - last < 0.1).toBeTruthy()
    last = value
  }
  expect(stageProgress(0, 900, tops)).toBe(0)
  expect(last).toBe(3)
})

test('text stays readable on every ground in both themes', () => {
  for (const theme of ['light', 'dark'] as const)
    for (const [name, p] of Object.entries(PALETTES[theme])) {
      expect(contrast(INK[theme], p.ground) >= 7, `${theme}/${name} ink ${contrast(INK[theme], p.ground)}`).toBeTruthy()
      expect(
        contrast(p.signal, p.ground) >= 4.5,
        `${theme}/${name} signal ${contrast(p.signal, p.ground)}`
      ).toBeTruthy()
    }
})

test('auto theme follows the system and explicit choices win', () => {
  expect(resolveTheme('system', true)).toBe('dark')
  expect(resolveTheme('system', false)).toBe('light')
  expect(resolveTheme('light', true)).toBe('light')
  expect(resolveTheme('dark', false)).toBe('dark')
})
