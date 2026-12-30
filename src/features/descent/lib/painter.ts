import { CHAPTERS, PAINTS, PALETTES } from '@/features/stage/lib/palette'
import type { ExplicitTheme as Theme } from '@/lib/theme-preference'

/** Ledges between the site and the sky, and screens between two of them. */
const [LEDGES, GAP] = [20, 1.5]
/** Screens from the bottom of the site to the clouds above the map. */
export const DEPTH = LEDGES * GAP + 3
/** From the lowest chapter up: this is the order on the way down. */
const LEVELS = [...CHAPTERS].reverse()
const [CUBES, CLOUDS, STREAKS] = [70, 16, 44]
/** Rows of blocks that hang from the torn edge. */
const CRUST = 3
/** One cloud from the side: the first block and the number of blocks of each row. */
const CLOUD = [
  [2, 3],
  [1, 6],
  [0, 8],
  [0, 9],
] as const

/** The same number between 0 and 1 for the same i. */
const luck = (i: number, salt = 0) => Math.abs(Math.sin(i * 91.7 + salt * 47.3) * 9631.7) % 1
const wrap = (value: number, span: number) => ((value % span) + span) % span
const mix = (from: string, to: string, part: number) => {
  const [a, b] = [parseInt(from.slice(1), 16), parseInt(to.slice(1), 16)]
  const channel = (shift: number) =>
    Math.round(((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * part)

  return `#${((1 << 24) | (channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).slice(1)}`
}

/** What to paint: screens below the site, screens in one second, and how much of the window the page has left. */
export type View = {
  theme: Theme
  depth: number
  speed: number
  /** Pixels from the bottom to the torn edge. */ gap: number
  /** Where the hand pulls, in pixels. */ hand: number
  /** 1: the edge is a tent below the hand. 0: it is straight. */ tent: number
}

/** Paints the way between the site and the map with flat blocks. It needs no 3D, so it runs while the next page loads. */
export function createPainter(canvas: HTMLCanvasElement) {
  const pen = canvas.getContext('2d')!
  let [width, height, block] = [1, 1, 40]

  /** A block with a light top and a dark side. */
  function cube(x: number, y: number, size: number, color: string, stretch = 0) {
    const edge = size * 0.16

    pen.fillStyle = color
    pen.fillRect(x, y, size + 0.5, size + stretch + 0.5)
    pen.fillStyle = 'rgb(255 255 255 / 0.28)'
    pen.fillRect(x, y, size, edge)
    pen.fillStyle = 'rgb(10 12 40 / 0.2)'
    pen.fillRect(x + size - edge, y + edge, edge, size + stretch - edge)
  }

  /** The air: each level has the color of its chapter, and below the last one is the sky of the map. */
  function paintAir({ theme, depth }: View) {
    const level = Math.max(0, (depth / (LEDGES * GAP)) * LEVELS.length)
    const now = LEVELS[Math.min(LEVELS.length - 1, Math.floor(level))]!
    const next = LEVELS[Math.min(LEVELS.length - 1, Math.floor(level) + 1)]!
    const color = mix(PALETTES[theme][now].ground, PALETTES[theme][next].ground, level % 1)
    const air = pen.createLinearGradient(0, 0, 0, height)

    air.addColorStop(0, color)
    air.addColorStop(1, mix(color, theme === 'dark' ? '#02060f' : '#0a6fd1', 0.34))
    pen.fillStyle = air
    pen.fillRect(0, 0, width, height)
  }

  /** Pieces of ground at both sides, with a hole in the middle: the way down goes through it. */
  function paintLedges({ depth, speed }: View) {
    const blur = Math.min(block * 5, Math.abs(speed) * block * 0.14)

    for (let n = Math.max(1, Math.ceil((depth - 0.4) / GAP)); n <= Math.min(LEDGES, (depth + 1.2) / GAP); n++) {
      const top = (n * GAP - depth) * height
      const paints = PAINTS[LEVELS[n % LEVELS.length]!]

      for (const side of [0, 1]) {
        const long = Math.round((width / block) * (0.14 + luck(n, side) * 0.2))

        for (let i = 0; i < long; i++) {
          // The ledge is thick at the wall and thin at its end.
          const deep = Math.max(1, Math.round((1 - i / long) * 4 + luck(i, n) * 1.4))
          const x = side ? width - (i + 1) * block : i * block

          for (let row = 0; row < deep; row++) {
            cube(
              x,
              top + row * block,
              block,
              row ? paints[2 + Math.floor(luck(i + row * 9, n) * 3)]! : paints[Math.floor(luck(i, n + 3) * 2)]!,
              row === deep - 1 ? blur : 0
            )
          }
        }
      }
    }
  }

  /** Loose blocks and lines of wind. Near things are big and fast. */
  function paintDust({ theme, depth, speed }: View) {
    const inSky = Math.min(1, Math.max(0, (depth - LEDGES * GAP + 1) / 2))

    pen.fillStyle = theme === 'dark' ? 'rgb(255 255 255 / 0.5)' : 'rgb(255 255 255 / 0.85)'
    pen.globalAlpha = Math.min(1, Math.abs(speed) / 9)

    for (let i = 0; i < STREAKS; i++) {
      const near = 0.6 + luck(i, 1) * 1.6

      pen.fillRect(
        luck(i, 2) * width,
        wrap(luck(i, 3) * 3 - depth * near, 2) * height - height * 0.5,
        2 * near,
        Math.abs(speed) * height * 0.028 * near
      )
    }

    pen.globalAlpha = 1 - inSky

    for (let i = 0; i < CUBES * (1 - inSky); i++) {
      const near = 0.35 + luck(i, 4) ** 2 * 1.3
      const paints = PAINTS[LEVELS[i % LEVELS.length]!]

      cube(
        luck(i, 5) * width,
        wrap(luck(i, 6) * 2 - depth * near, 1.5) * height - height * 0.25,
        block * near * 0.55,
        paints[i % 5]!,
        Math.min(block * 4, Math.abs(speed) * near * block * 0.1)
      )
    }

    pen.globalAlpha = 1
  }

  function paintClouds({ theme, depth }: View) {
    const shown = Math.min(1, Math.max(0, (depth - LEDGES * GAP) / 2))

    if (!shown) {
      return
    }

    pen.globalAlpha = shown * (theme === 'dark' ? 0.34 : 0.95)

    for (let i = 0; i < CLOUDS; i++) {
      const near = 0.45 + (i / CLOUDS) * 1.5
      const size = block * near * 0.62
      const [x, y] = [
        luck(i, 7) * (width + size * 9) - size * 9,
        wrap(luck(i, 8) * 1.7 - depth * near * 0.8, 1.7) * height - height * 0.35,
      ]

      CLOUD.forEach(([first, count], row) => {
        // Whole pixels: a soft edge would show as a line between two rows.
        const [top, end] = [Math.round(y + row * size), Math.round(y + (row + 1) * size)]

        pen.fillStyle = row === CLOUD.length - 1 ? '#cfe4f7' : row ? '#f1f8ff' : '#ffffff'
        pen.fillRect(x + first * size, top, count * size, end - top)
      })
    }

    pen.globalAlpha = 1
  }

  /** Height of the edge above the bottom of the window. */
  const edgeAt = (x: number, { gap, hand, tent }: View) =>
    gap * (1 - tent * 0.55 + tent * 0.55 * Math.exp(-(((x - hand) / (width * 0.3)) ** 2)))

  /** Takes the paint away above the edge, so the page is there, and hangs blocks on it. */
  function paintEdge(view: View) {
    const paints = PAINTS.contact
    const columns = Math.ceil(width / block)
    const size = width / columns
    const tops = Array.from(
      { length: columns },
      (_, i) => height - Math.round(edgeAt((i + 0.5) * size, view) / (size / 4)) * (size / 4)
    )

    tops.forEach((top, i) => pen.clearRect(i * size - 0.5, 0, size + 1, Math.max(0, top)))
    tops.forEach((top, i) => {
      const deep = 1 + Math.round(luck(i, 9) * (CRUST - 1))

      for (let row = 0; row < deep; row++) {
        // The last blocks hold on less and less.
        const loose = row === deep - 1 && luck(i, 10) < 0.6 ? Math.max(0, view.gap - block * 2) * luck(i, 11) * 0.5 : 0

        cube(i * size, top + row * size + loose, size, paints[row ? 3 + (Math.floor(luck(i, row) * 2) as 0 | 1) : 2]!)
      }
    })
  }

  return {
    resize() {
      const ratio = Math.min(2, window.devicePixelRatio)

      ;[width, height] = [canvas.clientWidth || 1, canvas.clientHeight || 1]
      Object.assign(canvas, { width: width * ratio, height: height * ratio })
      block = Math.max(26, Math.min(48, width / 30))
      pen.setTransform(ratio, 0, 0, ratio, 0, 0)
    },
    /** Pixels that the edge needs to leave the window. */
    get whole() {
      return height + block * (CRUST + 1)
    },
    paint(view: View) {
      pen.clearRect(0, 0, width, height)

      if (view.gap <= 0) {
        return
      }

      paintAir(view)
      paintLedges(view)
      paintDust(view)
      paintClouds(view)

      if (view.gap < height + block * CRUST) {
        paintEdge(view)
      }
    },
  }
}
