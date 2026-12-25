import { type Grouped, noise } from './shapes.ts'

export type TrackId = 'bsc' | 'aptar' | 'thesis' | 'netsons' | 'msc'
/** `open`: the start is not exact, so the track fades in. `to` is null while it goes on. */
export type Track = {
  id: TrackId
  from: number
  to: number | null
  open?: boolean
  lane: 0 | 1 | 2
  slot: 0 | 1 | 2
  tone: 'study' | 'thesis' | 'work'
}

/** In order of start. Tracks that overlap in time have different slots on the page. */
export const TRACKS: readonly Track[] = [
  { id: 'bsc', from: 2022.6, to: 2025.2, open: true, lane: 0, slot: 0, tone: 'study' },
  { id: 'aptar', from: 2023.35, to: 2024.6, lane: 2, slot: 1, tone: 'work' },
  { id: 'thesis', from: 2024.6, to: 2025.2, open: true, lane: 1, slot: 1, tone: 'thesis' },
  { id: 'netsons', from: 2025, to: null, lane: 2, slot: 2, tone: 'work' },
  { id: 'msc', from: 2026.67, to: null, lane: 0, slot: 1, tone: 'study' },
]

export const FIRST = 2022.6
/** Track number of the gate that marks the time, and of the year signs. */
export const GATE = 5
export const YEARS = 6

export const yearOf = (date: Date) =>
  date.getFullYear() + (date.getTime() - new Date(date.getFullYear(), 0).getTime()) / 31557600000

/** The scroll slows down where three things happen at once. */
const stops = (now: number): readonly (readonly [number, number])[] => [
  [0, 2023],
  [0.34, 2024.4],
  [0.48, 2025.05],
  [0.66, 2025.16],
  [0.8, 2026],
  [0.9, 2026.72],
  [1, now],
]

/** Time on the timeline for a scroll share from 0 to 1. */
export function playheadAt(progress: number, now: number) {
  const points = stops(now)
  const at = Math.max(
    1,
    points.findIndex(([share]) => progress <= share)
  )
  const [[from, start], [to, end]] = [points[at - 1]!, points[at]!]

  return start + (end - start) * ((progress - from) / (to - from))
}

/** The date where the gate stops after a click: a start or an end when one is near, else the first day of a month. */
export function snapTime(when: number, now: number) {
  const edges = TRACKS.flatMap(({ from, to }) => [from, to ?? now]).filter((edge) => edge >= 2023)
  const nearest = edges.reduce((best, edge) => (Math.abs(edge - when) < Math.abs(best - when) ? edge : best))

  return Math.min(now, Math.max(2023, Math.abs(nearest - when) < 0.1 ? nearest : Math.round(when * 12) / 12))
}

/** Tracks that run at a given time. */
export const activeAt = (when: number, now: number) =>
  TRACKS.flatMap(({ from, to }, i) => (when >= from && when <= (to ?? now) ? [i] : []))

/** Position of a time across a timeline of a given width. */
export const xOf = (when: number, now: number, span: number) => ((when - FIRST) / (now + 0.3 - FIRST) - 0.5) * span
export const whenOf = (x: number, now: number, span: number) => FIRST + (x / span + 0.5) * (now + 0.3 - FIRST)

const DIGITS = [
  '111101101101111',
  '010110010010111',
  '111001111100111',
  '111001111001111',
  '101101111001001',
  '111100111001111',
  '111100111101111',
  '111001010010010',
  '111101111101111',
  '111101111001111',
]
const ACROSS = 6
const LAYERS = 4

/** `unit` is the scale of heights and depths. One floating strip for each track, a gate for the time, and a sign for each year. */
export function trackShape(n: number, now: number, span: number, unit = span / 17): Grouped & { cell: number } {
  const data = new Float32Array(n * 4)
  const kinds = new Uint8Array(n)
  const groups: number[] = []
  const signs: [number, number, number][] = []

  for (let year = Math.ceil(FIRST); year <= now; year++) {
    Array.from(String(year), Number).forEach((digit, place) =>
      Array.from(DIGITS[digit]!).forEach((dot, at) => {
        if (dot === '1') {
          signs.push([year, place * 4 + (at % 3), Math.floor(at / 3)])
        }
      })
    )
  }

  const gate = 64
  const bars = TRACKS.map(({ from, to }): [number, number] => [xOf(from, now, span), xOf(to ?? now, now, span)])
  const total = bars.reduce((sum, [from, to]) => sum + to - from, 0)
  const rest = n - gate - signs.length
  const cell = Math.sqrt((total * unit * 1.25) / (rest / LAYERS))
  const starts = bars.map((_, at) =>
    Math.round((rest * bars.slice(0, at).reduce((sum, [from, to]) => sum + to - from, 0)) / total)
  )

  for (let i = 0; i < n; i++) {
    let place: [number, number, number, number]

    if (i < gate) {
      // Two posts and a beam. The shader moves them to the present time.
      const at = i % (gate / 2)
      const side = i < gate / 2 ? 1 : -1

      groups.push(GATE)
      kinds[i] = 5
      place =
        at < 26
          ? [0, (at / 26 - 0.5) * 4.6 * unit, side * 1.7 * unit, 0.13 * unit]
          : [0, 2.3 * unit, side * (at - 25.5) * 0.28 * unit, 0.15 * unit]
    } else if (i < gate + signs.length) {
      const [year, x, y] = signs[i - gate]!
      const dot = 0.135 * unit

      groups.push(YEARS)
      kinds[i] = 5
      place = [xOf(year, now, span) + (x - 7) * dot, -2.55 * unit - y * dot, 1.9 * unit, dot * 0.94]
    } else {
      const at = i - gate - signs.length

      const track = starts.findLastIndex((start) => start <= at)
      const share = (starts[track + 1] ?? rest) - starts[track]!
      const { lane, tone, open } = TRACKS[track]!
      const [from, to] = bars[track]!
      const own = at - starts[track]!
      const layer = own % LAYERS
      const row = Math.floor(own / LAYERS) % ACROSS
      const column = Math.floor(own / LAYERS / ACROSS)
      const columns = Math.max(1, Math.ceil(share / LAYERS / ACROSS))
      const step = (to - from) / columns
      const x = from + (column + 0.5) * step
      const wide = (row - (ACROSS - 1) / 2) * cell * (1 - layer * 0.13)
      // An open start breaks up into loose blocks.
      const loose = open ? Math.max(0, 1 - (x - from) / (0.9 * unit)) : 0
      const drop = noise(i + 5) < loose * 0.85

      groups.push(track)
      kinds[i] =
        layer === 0
          ? noise(i + 9) > 0.96
            ? 5
            : tone === 'work'
              ? 0
              : tone === 'study'
                ? 1
                : 4
          : noise(i) > 0.4
            ? 2
            : 3
      place = [
        x,
        (1 - lane) * 1.42 * unit -
          layer * cell * 0.92 +
          (layer ? -noise(i + 2) * layer * 0.1 * cell : noise(i + 4) * 0.12 * cell),
        (lane - 1) * 0.85 * unit + wide,
        Math.min(cell, step * 1.04) * 0.97 * (drop ? 0.12 : 1 - loose * 0.3),
      ]
    }

    data.set(place, i * 4)
  }

  return { data, kinds, groups, cell }
}
