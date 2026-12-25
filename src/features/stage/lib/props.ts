import * as THREE from 'three'
import { noise } from '@/features/stage/lib/shapes'

/** One cube of a model: its place in the grid and its color. */
type Cell = [x: number, y: number, z: number, color: string]
type Spot = [x: number, y: number, z: number]

const NAVY = ['#1d2f52', '#182a4a', '#243962']
const ORANGE = ['#ff8f3f', '#ff7f2b']
const SKIN = ['#eab08a', '#e6a87f', '#efb893']
const SLEEVE = ['#7a45e6', '#7040dc', '#8450ee']
const CUFF = ['#9d74ff', '#a680ff']
const LIGHT = ['#2df3ff']
const SEEDS = ['#ffc21a', '#d98a2b', '#fff0c2', '#9c5a24']

/** Fills a part of the grid with cubes. Nobody sees the cubes inside, so they are left out. */
function fill([x1, y1, z1]: Spot, [x2, y2, z2]: Spot, colors: readonly string[]): Cell[] {
  const cells: Cell[] = []

  for (let x = x1; x <= x2; x++) {
    for (let y = y1; y <= y2; y++) {
      for (let z = z1; z <= z2; z++) {
        if (x === x1 || x === x2 || y === y1 || y === y2 || z === z1 || z === z2) {
          cells.push([x, y, z, colors[Math.floor(noise(x * 7 + y * 13 + z * 29) * colors.length)]!])
        }
      }
    }
  }

  return cells
}

/** A rifle that points to positive z, with the hand that holds it. */
const RIFLE: readonly Cell[] = [
  ...fill([-1, 0, 0], [1, 2, 8], NAVY),
  ...fill([-1, 0, 9], [1, 1, 13], ORANGE),
  ...fill([0, 1, 14], [0, 1, 18], NAVY),
  ...fill([-1, 0, 19], [1, 2, 19], ORANGE),
  ...fill([0, 3, 12], [0, 3, 12], LIGHT),
  ...fill([0, -1, -4], [0, 0, -1], NAVY),
  ...fill([0, 3, 2], [0, 3, 7], LIGHT),
  ...fill([0, -4, 5], [0, -1, 6], ORANGE),
  ...fill([-2, -3, 0], [2, -1, 3], SKIN),
  ...fill([-2, 0, 0], [-2, 0, 2], SKIN),
  ...fill([2, 0, 0], [2, 0, 0], SKIN),
]

/** An open hand with the palm up. The fingers point to negative z, away from the visitor. */
const PALM: readonly Cell[] = [
  ...fill([-3, 0, -3], [3, 0, 3], SKIN),
  ...fill([-3, 1, -2], [-3, 1, 3], SKIN),
  ...fill([3, 1, -2], [3, 1, 3], SKIN),
  ...fill([-2, 1, 3], [2, 1, 3], SKIN),
  ...(
    [
      [-3, 6],
      [-1, 7],
      [1, 7],
      [3, 5],
    ] as const
  ).flatMap(([x, long]) => [
    ...fill([x, 0, -long], [x, 0, -4], SKIN),
    ...fill([x, 1, -long - 1], [x, 1, -long - 1], SKIN),
  ]),
  ...fill([4, 0, 0], [5, 0, 1], SKIN),
  ...fill([6, 1, -1], [6, 1, 0], SKIN),
]

/** A forearm below its wrist, with a watch. */
const FOREARM: readonly Cell[] = [
  ...fill([-1, -1, -1], [1, 0, 1], SKIN),
  ...fill([-1, -2, -1], [1, -2, 1], NAVY),
  ...fill([0, -2, 2], [0, -2, 2], LIGHT),
  ...fill([0, -2, -2], [0, -2, -2], LIGHT),
  ...fill([-2, -4, -2], [2, -3, 2], CUFF),
  ...fill([-2, -16, -2], [2, -5, 2], SLEEVE),
]

/** A small heap in the middle of the palm. The first seeds are at the bottom, so the heap gets lower from its top. */
const HEAP: readonly Cell[] = Array.from({ length: 44 }, (_, i): Cell => {
  const layer = i < 24 ? 0 : i < 38 ? 1 : 2
  const reach = [4.2, 2.8, 1.2][layer]! * Math.sqrt(noise(i + 40))
  const angle = i * 2.4

  return [Math.cos(angle) * reach, 1.4 + layer * 0.9, Math.sin(angle) * reach, SEEDS[i % SEEDS.length]!]
})

/** The things that the arm of the visitor holds. All are made of cubes, like the scene. */
export function createProps(box: THREE.BufferGeometry, material: THREE.Material) {
  const build = (cells: readonly Cell[], size: number) => {
    const mesh = new THREE.InstancedMesh(box, material, cells.length)
    const matrix = new THREE.Matrix4()
    const color = new THREE.Color()

    cells.forEach(([x, y, z, paint], i) => {
      mesh.setMatrixAt(
        i,
        matrix.makeScale(size * 0.96, size * 0.96, size * 0.96).setPosition(x * size, y * size, z * size)
      )
      mesh.setColorAt(i, color.set(paint))
    })
    mesh.frustumCulled = false

    return mesh
  }

  return { rifle: build(RIFLE, 0.1), palm: build(PALM, 0.17), heap: build(HEAP, 0.09), forearm: build(FOREARM, 0.12) }
}
