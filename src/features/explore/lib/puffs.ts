import * as THREE from 'three'
import { disposeInstances } from './dispose-instances'
import type { Scene } from '@/features/explore/lib/scene'

const MOST = 760
const GRAVITY = 16

type Burst = {
  x: number
  y: number
  z: number
  colors: readonly string[]
  count: number
  /** Meters in one second: to the sides, and up. */ speed: number
  up: number
  size?: number
  seconds?: number
  falls?: boolean
}
export type Puffs = ReturnType<typeof createPuffs>

/** Small loose blocks: smoke, foam, dust and confetti. The oldest ones go first. */
export function createPuffs(scene: Scene, still: boolean) {
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  const material = new THREE.MeshBasicMaterial({ toneMapped: false })
  const mesh = new THREE.InstancedMesh(geometry, material, MOST)
  const bits = Array.from({ length: MOST }, () => ({
    at: new THREE.Vector3(),
    speed: new THREE.Vector3(),
    size: 0,
    age: 1,
    seconds: 1,
    falls: false,
  }))
  const matrix = new THREE.Matrix4()
  const color = new THREE.Color()
  let next = 0

  mesh.frustumCulled = false
  matrix.makeScale(0, 0, 0)
  bits.forEach((_, i) => {
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, color)
  })
  scene.add(mesh)

  return {
    burst({ x, y, z, colors, count, speed, up, size = 0.3, seconds = 1, falls = true }: Burst) {
      for (let n = 0; n < (still ? 0 : count); n++) {
        const angle = Math.random() * Math.PI * 2
        const force = speed * (0.3 + Math.random() * 0.7)
        const bit = bits[next]!

        bit.at.set(x, y, z)
        bit.speed.set(Math.cos(angle) * force, up * (0.4 + Math.random() * 0.6), Math.sin(angle) * force)
        Object.assign(bit, {
          size: size * (0.6 + Math.random() * 0.8),
          age: 0,
          seconds: seconds * (0.7 + Math.random() * 0.6),
          falls,
        })
        mesh.setColorAt(next, color.set(colors[n % colors.length]!))
        next = (next + 1) % MOST
      }

      mesh.instanceColor!.needsUpdate = true
    },
    update(seconds: number) {
      bits.forEach((bit, i) => {
        if (bit.age >= 1) {
          return
        }

        bit.age = Math.min(1, bit.age + seconds / bit.seconds)
        bit.speed.y -= bit.falls ? GRAVITY * seconds : 0
        bit.at.addScaledVector(bit.speed, seconds)
        const size = bit.size * (bit.falls ? 1 - bit.age : Math.sin(Math.PI * Math.min(1, bit.age + 0.2)))

        mesh.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(bit.at))
      })
      mesh.instanceMatrix.needsUpdate = true
    },
    dispose: () => disposeInstances(mesh),
  }
}
