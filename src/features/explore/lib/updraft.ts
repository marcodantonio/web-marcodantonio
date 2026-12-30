import * as THREE from 'three'
import { disposeInstances } from './dispose-instances'
import type { Scene } from '@/features/explore/lib/scene'
import { CELL, type World } from '@/features/explore/lib/world'

const [STREAKS, ROCKS] = [260, 14]
/** Meters: the width of the wind in the throat of the funnel. */
const MOUTH = 2.4
/** Turns around the rock on the way up. */
const TWIST = 2.8
/** Meters from the camera where the wind has its full width. */
const CLEAR = 60
const COLORS = ['#ffffff', '#9df3ff', '#4fd8f5', '#b8a8ff']
/** The same number between 0 and 1 for the same i. */
const luck = (i: number, salt: number) => Math.abs(Math.sin(i * 127.1 + salt * 311.7) * 43758.5) % 1

/** The wind that carries the flying island. It comes out of the funnel in the sea, turns around the cone of rock, and takes loose rocks with it. */
export function createUpdraft(
  {
    plan: {
      sky: [x, z, high, wide, deep],
      whirl: [, , , low],
    },
  }: World,
  scene: Scene
) {
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  const material = new THREE.MeshBasicMaterial({
    toneMapped: false,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  })
  const mesh = new THREE.InstancedMesh(geometry, material, STREAKS)
  const setRock = scene.flock('rock', ROCKS)
  const matrix = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const size = new THREE.Vector3()
  const [here, next] = [new THREE.Vector3(), new THREE.Vector3()]
  const AHEAD = new THREE.Vector3(0, 0, 1)

  /** A point of the wind. `up` goes from 0 in the throat to 1 at the ground of the island. */
  function windAt(point: THREE.Vector3, up: number, angle: number, out: number) {
    const reach = up ** 1.7

    return point.set(
      x + Math.cos(angle + up * TWIST) * (MOUTH + (wide - MOUTH) * reach) * out,
      up * (high + low) - low,
      z + Math.sin(angle + up * TWIST) * (MOUTH + (deep - MOUTH) * reach) * out
    )
  }

  for (let i = 0; i < STREAKS; i++) {
    mesh.setColorAt(i, new THREE.Color(COLORS[i % COLORS.length]))
  }

  mesh.frustumCulled = false
  scene.add(mesh)

  return {
    update(time: number) {
      for (let i = 0; i < STREAKS; i++) {
        const up = (time * (0.1 + luck(i, 1) * 0.09) + luck(i, 2)) % 1
        // Some streams are full and others are thin, so the eye sees bands.
        const angle = (Math.floor(luck(i, 3) * 7) / 7) * Math.PI * 2 + luck(i, 4) * 0.5 + time * 0.22
        const out = 1.02 + luck(i, 5) * 0.24

        windAt(here, up, angle, out)
        // Near the camera the wind is thin, so it does not hide the boat.
        const wax = Math.sin(Math.PI * up) ** 0.6 * Math.min(1, here.distanceTo(scene.camera.position) / CLEAR) ** 2

        windAt(next, up + 0.02, angle, out)
          .sub(here)
          .normalize()
        turn.setFromUnitVectors(AHEAD, next)
        mesh.setMatrixAt(i, matrix.compose(here, turn, size.set(0.36 * wax, 0.36 * wax, (3 + luck(i, 6) * 6) * wax)))
      }

      mesh.instanceMatrix.needsUpdate = true

      for (let i = 0; i < ROCKS; i++) {
        const up = 0.42 + (i / ROCKS) * 0.46 + Math.sin(time * 0.5 + i * 2) * 0.025

        windAt(here, up, i * 2.4 + time * 0.07, 1.34)
        setRock(
          {
            x: here.x,
            y: here.y,
            z: here.z,
            turn: time * (0.1 + luck(i, 7) * 0.2) + i,
            lean: Math.sin(time * 0.4 + i) * 0.16,
            roll: Math.cos(time * 0.3 + i) * 0.16,
            cell: CELL * (0.8 + luck(i, 8) * 1.5),
          },
          i
        )
      }
    },
    dispose: () => disposeInstances(mesh),
  }
}
