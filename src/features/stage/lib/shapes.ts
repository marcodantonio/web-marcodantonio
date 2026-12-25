/**
 * Resting places for the block body. Each shape returns x, y, z and size for
 * every block, centered on its own origin, and the paint of each block. No
 * Three.js here, so Node can test it.
 */
export type Shape = { data: Float32Array; kinds: Uint8Array }
export type Grouped = Shape & { groups: number[] }
export type Mask = { width: number; height: number; data: Uint8Array }

/** Paint number of blocks that take their color from the photo. */
export const PHOTO = 6

/** Depth of the bust, as a share of its width. */
export const DEPTH = 0.62

/** Deterministic noise in 0..1. */
export const noise = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453

  return value - Math.floor(value)
}

function put(data: Float32Array, i: number, x: number, y: number, z: number, size: number) {
  data[i * 4] = x
  data[i * 4 + 1] = y
  data[i * 4 + 2] = z
  data[i * 4 + 3] = size
}

/** Heights of a square picture in 0..1. Zero means background. */
export type Relief = { side: number; data: Float32Array }

/** A bust in blocks, with sun rays far behind it. `source` is the picture dot of each block. */
export function portraitShape(n: number, size: number, relief: Relief): Shape & { source: Int32Array } {
  const data = new Float32Array(n * 4)
  const kinds = new Uint8Array(n)
  const source = new Int32Array(n)
  const { side } = relief
  let grid = Math.ceil(Math.sqrt(n) * 1.6)
  let dots: [number, number, number][]

  // The finest grid that leaves some blocks for the rays.
  do {
    dots = []

    for (let i = 0; i < grid * grid; i++) {
      const [u, v] = [((i % grid) + 0.5) / grid, (Math.floor(i / grid) + 0.5) / grid]
      const at = Math.floor(v * side) * side + Math.floor(u * side)

      if (relief.data[at]! > 0) {
        dots.push([u, v, at])
      }
    }
  } while (dots.length > n * 0.88 && --grid > 1)

  for (let i = 0; i < n; i++) {
    if (i < dots.length) {
      const [u, v, at] = dots[i]!

      kinds[i] = PHOTO
      source[i] = at
      put(data, i, (u - 0.5) * size, (0.5 - v) * size, (relief.data[at]! - 0.42) * size * DEPTH, (size / grid) * 0.97)
    } else {
      const share = (i - dots.length + 0.5) / (n - dots.length)
      const ray = i % 14
      const angle = (ray / 14) * Math.PI * 2 + (noise(i) - 0.5) * 0.2
      const out = (0.33 + 0.27 * share) * size

      kinds[i] = ray % 2
      put(
        data,
        i,
        Math.cos(angle) * out,
        Math.sin(angle) * out + size * 0.05,
        size * -0.42,
        (size / 40) * (1.25 - share * 0.7)
      )
    }
  }

  return { data, kinds, source }
}

/** A small planet: sea, beaches, jungle and a few lava peaks. */
export function planetShape(n: number, radius: number): Shape {
  const data = new Float32Array(n * 4)
  const kinds = new Uint8Array(n)
  const golden = Math.PI * (3 - Math.sqrt(5))
  const size = Math.sqrt((4 * Math.PI) / n) * radius * 0.86

  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2
    const ring = Math.sqrt(1 - y * y)
    const x = Math.cos(i * golden) * ring
    const z = Math.sin(i * golden) * ring
    const land =
      Math.sin(x * 3.1 + 1.3) * Math.cos(z * 2.7 + y) +
      Math.sin(y * 4.3 + x * 2.2) * 0.6 +
      Math.sin(z * 6.1 - x * 5) * 0.28

    kinds[i] = [-0.1, 0.18, 0.36, 1.12].findIndex((limit) => land < limit)

    if (land >= 1.12) {
      kinds[i] = 4
    }

    const height = radius * (1 + Math.max(0, land - 0.18) * 0.17)

    put(data, i, x * height, y * height, z * height, size)
  }

  return { data, kinds }
}

/** Fills the lit pixels of a mask, in as many layers as the block count needs. */
export function maskShape(n: number, mask: Mask, width: number): Shape {
  const lit = mask.data.reduce((sum, value) => sum + (value ? 1 : 0), 0)
  const layers = 2
  const step = Math.max(1, Math.sqrt((lit * layers) / n))
  const cells: [number, number][] = []

  for (let y = step / 2; y < mask.height; y += step) {
    for (let x = step / 2; x < mask.width; x += step) {
      if (mask.data[Math.floor(y) * mask.width + Math.floor(x)]) {
        cells.push([x, y])
      }
    }
  }

  const scale = width / mask.width
  const data = new Float32Array(n * 4)
  const kinds = new Uint8Array(n)
  const top = Math.min(...cells.map(([, y]) => y))
  const tall = Math.max(...cells.map(([, y]) => y)) - top || 1

  for (let i = 0; i < n; i++) {
    const [x, y] = cells.length ? cells[i % cells.length]! : [mask.width / 2, mask.height / 2]
    const layer = cells.length ? Math.floor(i / cells.length) : 0

    kinds[i] = layer ? 4 : Math.min(3, Math.floor(((y - top) / tall) * 3.4 + noise(i) * 0.6))
    put(
      data,
      i,
      (x - mask.width / 2) * scale,
      (mask.height / 2 - y) * scale,
      -layer * step * scale,
      step * scale * 0.92
    )
  }

  return { data, kinds }
}
