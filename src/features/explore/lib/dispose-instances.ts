import type { BufferGeometry, InstancedMesh, Material } from 'three'

/** Only for meshes that own their geometry and material exclusively. */
export function disposeInstances(mesh: InstancedMesh<BufferGeometry, Material>) {
  mesh.geometry.dispose()
  mesh.material.dispose()
  mesh.dispose()
}
