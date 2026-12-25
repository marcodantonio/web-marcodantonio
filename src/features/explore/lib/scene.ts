import * as THREE from 'three'
import { createFunnel } from '@/features/explore/lib/funnel'
import { fragmentShader, seaFragment, seaVertex, vertexShader } from '@/features/explore/lib/shader'
import { CELL, FIRST_PART, MIDDLE, type PartId, PARTS, type World } from '@/features/explore/lib/world'
import { createSharpness } from '@/features/stage/lib/device'

/** Blocks below the water, and the block in the middle of a thing that moves. */
const UNDER = 16
const CENTER = 128
/** Blocks at the side of one piece of the map, and pieces in one row of numbers. */
const CHUNK = 100
const ROW = 32
const FOV = 35

/** Where a thing that moves is. `cell` is the size of its blocks in meters. */
export type Pose = { x: number; y: number; z: number; turn?: number; lean?: number; roll?: number; cell?: number }
/** What makes one thing look different: 1 is gone, golden or a ghost. `uHue` turns its colors, in radians. */
export type Look = Record<'uGone' | 'uGold' | 'uGhost' | 'uHue', { value: number }>
export type Scene = ReturnType<typeof createScene>

export const newLook = (): Look => ({
  uGone: { value: 0 },
  uGold: { value: 0 },
  uGhost: { value: 0 },
  uHue: { value: 0 },
})

/** The drawing: the map, the sea and the things that move. It knows nothing about the walker or the visitor. */
export function createScene(canvas: HTMLCanvasElement, world: World) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 3000)
  const size = { width: 1, height: 1 }
  const uniforms = {
    uTime: { value: 0 },
    uWhirl: { value: new THREE.Vector4(...world.plan.whirl) },
    uNight: { value: 0 },
    uDusk: { value: 0 },
    uRain: { value: 0 },
    uFlash: { value: 0 },
    uEmber: { value: 0 },
    uMist: { value: new THREE.Vector2(900, 1600) },
    // The colors go to the screen as they are, like the CSS colors of the page.
    uPaints: {
      value: Array.from({ length: world.colors.length / 3 }, (_, i) =>
        new THREE.Vector3().fromArray(world.colors, i * 3).divideScalar(255)
      ),
    },
  }
  const materials: THREE.ShaderMaterial[] = []

  function materialOf(look: Look) {
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { ...uniforms, ...look },
      vertexShader: vertexShader(uniforms.uPaints.value.length),
      fragmentShader,
    })

    materials.push(material)

    return material
  }

  const plain = materialOf(newLook())
  const corner = new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)

  /** One square for each face. */
  function geometryOf({ spots, looks }: World['chunks'][number]) {
    const geometry = new THREE.InstancedBufferGeometry()
    const spot = new THREE.InstancedBufferAttribute(spots, 1)

    spot.gpuType = THREE.IntType
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.setAttribute('corner', corner)
    geometry.setAttribute('aSpot', spot)
    geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(looks, 4))
    geometry.instanceCount = spots.length

    return geometry
  }

  function add(geometry: THREE.BufferGeometry, material = plain) {
    const mesh = new THREE.Mesh(geometry, material)

    mesh.matrixAutoUpdate = false
    mesh.frustumCulled = false
    scene.add(mesh)

    return mesh
  }

  const geometries = world.chunks.map(geometryOf)
  const parts = new Map<PartId, THREE.BufferGeometry>()

  world.chunks.forEach(({ id, spots }, i) => {
    if (id >= FIRST_PART) {
      parts.set(PARTS[id - FIRST_PART]!, geometries[i]!)

      return
    }

    const box = new THREE.Box3()

    for (const at of spots) {
      box.expandByPoint(new THREE.Vector3(at & 1023, (at >> 20) & 255, (at >> 10) & 1023))
    }

    geometries[i]!.boundingSphere = box.expandByScalar(8).getBoundingSphere(new THREE.Sphere())
    const mesh = add(geometries[i]!)

    // The map is in pieces, so the pieces out of the window cost nothing.
    mesh.frustumCulled = true
    mesh.matrix
      .makeScale(CELL, CELL, CELL)
      .multiply(new THREE.Matrix4().makeTranslation((id % ROW) * CHUNK, -UNDER, Math.floor(id / ROW) * CHUNK))
  })

  const tiles = new THREE.DataTexture(world.sea.tiles, world.sea.wide, world.sea.deep)

  tiles.needsUpdate = true
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(2200, 2000).rotateX(-Math.PI / 2).translate(MIDDLE.x, -0.02, MIDDLE.z),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: seaVertex,
      fragmentShader: seaFragment,
      uniforms: {
        ...uniforms,
        uTiles: { value: tiles },
        uSize: { value: new THREE.Vector2(world.sea.wide, world.sea.deep) },
      },
    })
  )
  const funnel = createFunnel(world.plan.whirl, uniforms)
  /** The shadow under the walker. */
  const shade = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x0a1a2e, transparent: true, opacity: 0.3, depthWrite: false })
  )

  scene.add(sea, funnel, shade)

  function resize() {
    size.width = canvas.clientWidth || 1
    size.height = canvas.clientHeight || 1
    renderer.setPixelRatio(sharpness.ratio)
    renderer.setSize(size.width, size.height, false)
    camera.aspect = size.width / size.height
  }

  const sharpness = createSharpness(resize)
  const toCenter = new THREE.Matrix4().makeTranslation(-CENTER, -UNDER, -CENTER)
  const place = new THREE.Vector3()
  const scaled = new THREE.Vector3()
  const euler = new THREE.Euler()
  const turned = new THREE.Quaternion()

  return {
    camera,
    size,
    uniforms,
    shade,
    resize,
    /** A thing that moves, one or more times. All copies share one drawing. Returns what puts copy `i` on the map. */
    flock(part: PartId, count = 1, look?: Look) {
      const material = look && materialOf(look)
      const copies = Array.from({ length: count }, () => add(parts.get(part)!, material))

      return ({ x, y, z, turn = 0, lean = 0, roll = 0, cell = CELL }: Pose, i = 0) => {
        copies[i]!.visible = cell > 0
        turned.setFromEuler(euler.set(lean, turn, roll, 'YXZ'))
        copies[i]!.matrix.compose(place.set(x, y, z), turned, scaled.setScalar(cell)).multiply(toCenter)
      }
    },
    /** Things that other parts of the game draw. */
    add: (thing: THREE.Object3D) => scene.add(thing),
    /** Draws everything once, so nothing has to load later. */
    async warm() {
      await renderer.compileAsync(scene, camera)
      const culled = scene.children.filter((thing) => thing.frustumCulled)

      culled.forEach((thing) => {
        thing.frustumCulled = false
      })
      renderer.render(scene, camera)
      culled.forEach((thing) => {
        thing.frustumCulled = true
      })
    },
    draw(elapsed: number) {
      renderer.render(scene, camera)
      sharpness.watch(elapsed)
    },
    /** Draws once more and copies it at once, because the browser keeps no old drawing. */
    copyTo(paper: CanvasRenderingContext2D) {
      renderer.render(scene, camera)
      paper.drawImage(canvas, 0, 0, paper.canvas.width, paper.canvas.height)
    },
    dispose() {
      geometries.forEach((geometry) => geometry.dispose())
      materials.forEach((material) => material.dispose())
      sea.geometry.dispose()
      sea.material.dispose()
      tiles.dispose()
      funnel.geometry.dispose()
      funnel.material.dispose()
      shade.geometry.dispose()
      shade.material.dispose()
      renderer.dispose()
    },
  }
}
