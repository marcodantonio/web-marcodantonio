import * as THREE from 'three'
import { funnelFragment, funnelVertex } from '@/features/explore/lib/shader'
import { OPEN_SEA, type Plan, TILE } from '@/features/explore/lib/world'

/** Meters of one block of water. The slope between two blocks is always less. */
const LONG = 7

/** The funnel in the sea: one long block for each tile that the flat sea leaves open. The shader moves them. */
export function createFunnel([x, z, radius]: Plan['whirl'], uniforms: Record<string, THREE.IUniform>) {
  const box = new THREE.BoxGeometry(TILE, LONG, TILE).translate(0, -LONG / 2, 0)
  const geometry = new THREE.InstancedBufferGeometry()
  const spots: number[] = []
  const reach = Math.ceil(radius / TILE) + 1
  // The tiles of the sea and of the funnel are the same.
  const middleOf = (at: number, step: number) =>
    (Math.floor((at + OPEN_SEA) / TILE) + step + 0.5) * TILE - OPEN_SEA - at

  for (let a = -reach; a <= reach; a++) {
    for (let b = -reach; b <= reach; b++) {
      const spot = [middleOf(x, a), middleOf(z, b)]

      if (Math.hypot(...spot) < radius + 0.01) {
        spots.push(...spot)
      }
    }
  }

  geometry.setIndex(box.index)
  Object.entries(box.attributes).forEach(([name, values]) => geometry.setAttribute(name, values))
  geometry.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(spots), 2))
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: funnelVertex,
    fragmentShader: funnelFragment,
    uniforms,
  })
  const mesh = new THREE.Mesh(geometry, material)

  mesh.frustumCulled = false

  return mesh
}
