import * as THREE from 'three'
import type { Look, Scene } from '@/features/explore/lib/scene'
import type { PartId } from '@/features/explore/lib/world'

/** Meters of one block of a person. */
export const BLOCK = 0.1
/** Height of the hip, of the belly and of the shoulder in blocks. */
const [HIP, SHOULDER] = [9, 14]
export const BELLY = 11

/** How a person holds arms and legs. Forward and out are angles, and `waves` goes from 0 to 1. */
export type Pose = {
  swing: number
  legs?: number
  armL?: number
  armR?: number
  lift?: number
  waves?: number
  time?: number
  hidden?: boolean
}

/** One person of blocks. Returns what puts all parts at the feet, turned like the body. */
export function createFigure(scene: Scene, look: Look) {
  const flock = (part: PartId) => scene.flock(part, 1, look)
  const [setBody, setArmL, setArmR, setLegL, setLegR] = [
    flock('body'),
    flock('armL'),
    flock('armR'),
    flock('legL'),
    flock('legR'),
  ]
  const [part, spot, joint, euler] = [
    new THREE.Quaternion(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Euler(),
  ]

  return (
    feet: THREE.Vector3,
    body: THREE.Quaternion,
    { swing, legs = 0, armL = 0, armR = 0, lift = 0, waves = 0, time = 0, hidden = false }: Pose
  ) => {
    // Each limb turns around its own joint: hip or shoulder.
    const limb = (set: typeof setBody, side: number, high: number, forward: number, out: number, up = 0) => {
      part.setFromEuler(euler.set(forward, 0, out, 'YXZ')).premultiply(body)
      joint.set(side * BLOCK, high * BLOCK, 0)
      spot.copy(joint).applyQuaternion(body).sub(joint.applyQuaternion(part)).add(feet)
      euler.setFromQuaternion(part, 'YXZ')
      set({
        x: spot.x,
        y: spot.y + up,
        z: spot.z,
        turn: euler.y,
        lean: euler.x,
        roll: euler.z,
        cell: hidden ? 0 : BLOCK,
      })
    }

    limb(setBody, 0, 0, 0, 0, lift)
    limb(setLegL, -2, HIP, swing, -legs)
    limb(setLegR, 2, HIP, -swing, legs)
    limb(setArmL, -4.5, SHOULDER, -swing, -armL)
    limb(setArmR, 4.5, SHOULDER, swing * (1 - waves), armR * (1 - waves) + waves * (2.5 + Math.sin(time * 9) * 0.35))
  }
}
