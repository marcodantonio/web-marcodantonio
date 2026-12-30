import * as THREE from 'three'
import { disposeInstances } from './dispose-instances'
import type { Puffs } from '@/features/explore/lib/puffs'
import type { Scene } from '@/features/explore/lib/scene'
import { CELL, type World } from '@/features/explore/lib/world'

/** The colors of the game. They differ in light too, for visitors who do not see all colors. */
export const TINTS = ['pink', 'yellow', 'blue', 'white'] as const
export type Tint = (typeof TINTS)[number]
const HEX: Record<Tint, string> = { pink: '#ff3f7f', yellow: '#ffc21a', blue: '#2747d8', white: '#f7fbff' }
/** Seconds to look at the first color, the least seconds, and how much shorter each round is. */
const [SLOWEST, FASTEST, FASTER] = [4, 1.15, 0.9]
/** Seconds before the first round, and seconds without the wrong tiles. */
const [READY, GAP] = [1.6, 1.3]
/** At least this many tiles have the right color. */
const LEAST = 3
const CONFETTI = Object.values(HEX)

export type DanceHud = { kind: 'dance'; tint: Tint | null; left: number; round: number }
type DanceOptions = { world: World; scene: Scene; puffs: Puffs; onEnd: (rounds: number) => void }

/** The dance floor: stand on the right color before the other tiles fall. */
export function createDance({ world, scene, puffs, onEnd }: DanceOptions) {
  const { x: middleX, z: middleZ, y, tile, wide, deep } = world.plan.floor
  const count = wide * deep
  const top = y * CELL + 0.04
  const geometry = new THREE.BoxGeometry(tile * 0.94, 0.3, tile * 0.94)
  const material = new THREE.MeshBasicMaterial({ toneMapped: false })
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  const matrix = new THREE.Matrix4()
  const color = new THREE.Color()
  const tints = Array.from({ length: count }, (_, i) => (i * 5 + Math.floor(i / wide)) % TINTS.length)
  const depths = new Float32Array(count)
  let game: { phase: 'ready' | 'look' | 'gap'; left: number; whole: number; round: number; tint: number } | null = null
  let beat = -1

  mesh.frustumCulled = false
  scene.add(mesh)

  /** Number of the tile at a point, or -1. */
  function tileAt(x: number, z: number) {
    const [i, k] = [Math.floor((x - middleX) / tile + wide / 2), Math.floor((z - middleZ) / tile + deep / 2)]

    return i < 0 || k < 0 || i >= wide || k >= deep ? -1 : k * wide + i
  }

  function mix() {
    const tint = Math.floor(Math.random() * TINTS.length)

    tints.forEach((_, i) => {
      tints[i] = Math.floor(Math.random() * TINTS.length)
    })

    for (let n = 0; n < LEAST; n++) {
      tints[Math.floor(Math.random() * count)] = tint
    }

    return tint
  }

  function nextRound(round: number) {
    const whole = Math.max(FASTEST, SLOWEST * FASTER ** round)

    game = { phase: 'look', left: whole, whole, round, tint: mix() }
  }

  function play(seconds: number, x: number, z: number) {
    if (!game) {
      return
    }

    game.left -= seconds

    if (game.left > 0) {
      return
    }

    if (game.phase === 'look') {
      const on = tileAt(x, z)
      const { round, tint } = game

      if (on < 0 || tints[on] !== tint) {
        game = null
        puffs.burst({ x, y: top, z, colors: ['#1d2f52', '#7a3ff2'], count: 24, speed: 6, up: 8, size: 0.35 })
        onEnd(round)
      } else {
        game = { ...game, phase: 'gap', left: GAP, round: round + 1 }
        puffs.burst({ x, y: top + 1, z, colors: CONFETTI, count: 10, speed: 5, up: 8, size: 0.22 })
      }
    } else {
      nextRound(game.round)
    }
  }

  function draw(seconds: number, time: number) {
    // Without a game the lights change with the beat.
    const now = Math.floor(time * 2)

    if (!game && now !== beat) {
      beat = now
      tints.forEach((_, i) => {
        tints[i] = (i * 7 + now * 3 + Math.floor(i / wide) * (now % 3)) % TINTS.length
      })
    }

    for (let i = 0; i < count; i++) {
      const falls = game?.phase === 'gap' && tints[i] !== game.tint

      depths[i]! += ((falls ? 1 : 0) - depths[i]!) * Math.min(1, seconds * 9)
      const size = 1 - depths[i]!

      matrix
        .makeScale(size, 1, size)
        .setPosition(
          middleX + ((i % wide) - wide / 2 + 0.5) * tile,
          top - 0.15 - depths[i]! * 0.4,
          middleZ + (Math.floor(i / wide) - deep / 2 + 0.5) * tile
        )
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color.set(HEX[TINTS[tints[i]!]!]))
    }

    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }

  return {
    /** True when a point is on the floor. */
    has: (x: number, z: number) => tileAt(x, z) >= 0,
    start() {
      game = { phase: 'ready', left: READY, whole: READY, round: 0, tint: -1 }
    },
    stop() {
      game = null
    },
    get on() {
      return game !== null
    },
    get hud(): DanceHud | null {
      return (
        game && {
          kind: 'dance',
          tint: game.phase === 'look' ? (TINTS[game.tint] ?? null) : null,
          left: Math.max(0, game.left / game.whole),
          round: game.round,
        }
      )
    },
    update(seconds: number, time: number, x: number, z: number) {
      play(seconds, x, z)
      draw(seconds, time)
    },
    dispose: () => disposeInstances(mesh),
  }
}
