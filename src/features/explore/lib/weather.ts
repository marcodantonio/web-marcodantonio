import * as THREE from 'three'
import type { Scene } from '@/features/explore/lib/scene'
import { rainFragment, rainVertex } from '@/features/explore/lib/shader'
import { rainAt } from '@/features/explore/lib/sky'
import { MIDDLE } from '@/features/explore/lib/world'

const DROPS = 1500
/** Meters: the smallest box of rain. */
const NEAR = 60
/** Seconds between two flashes: the least, and how much more. A slow rate is safe for everybody. */
const [CALM, LUCK] = [5, 6]
/** Blocks of one bolt, the height of a block, and the seconds that it stays. */
const [BENDS, BEND, STAYS] = [18, 5, 0.24]

type WeatherOptions = {
  scene: Scene
  /** `far` is the way of the thunder in meters. */ onThunder: (far: number) => void
}

/** Rain that falls around the view, and lightning over the sea. */
export function createWeather({ scene, onThunder }: WeatherOptions) {
  const { uniforms, camera } = scene
  const box = new THREE.BoxGeometry(1, 1, 1)
  const geometry = new THREE.InstancedBufferGeometry()

  geometry.setIndex(box.index)
  geometry.setAttribute('position', box.getAttribute('position'))
  geometry.setAttribute(
    'aDrop',
    new THREE.InstancedBufferAttribute(Float32Array.from({ length: DROPS * 3 }, Math.random), 3)
  )
  const place = { value: new THREE.Vector4() }
  const water = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: rainVertex,
    fragmentShader: rainFragment,
    uniforms: { ...uniforms, uBox: place },
    transparent: true,
    depthWrite: false,
  })
  const rain = new THREE.Mesh(geometry, water)
  const light = new THREE.MeshBasicMaterial({ color: 0xf2f6ff, toneMapped: false })
  const bolt = new THREE.InstancedMesh(box, light, BENDS)
  const matrix = new THREE.Matrix4()
  const ahead = new THREE.Vector3()
  let next = CALM
  let shines = 0

  rain.frustumCulled = bolt.frustumCulled = false
  bolt.visible = false
  scene.add(rain)
  scene.add(bolt)

  function strike() {
    // Behind the subject, so the visitor sees it.
    camera.getWorldDirection(ahead).setY(0).normalize()
    const far = 130 + Math.random() * 120
    const side = (Math.random() - 0.5) * 1.1
    let x = camera.position.x + (ahead.x - ahead.z * side) * far
    let z = camera.position.z + (ahead.z + ahead.x * side) * far

    for (let i = 0; i < BENDS; i++) {
      const [nextX, nextZ] = [x + (Math.random() - 0.5) * 7, z + (Math.random() - 0.5) * 7]

      matrix.makeTranslation((x + nextX) / 2, (BENDS - i - 0.5) * BEND, (z + nextZ) / 2)
      matrix.scale(ahead.set(Math.abs(nextX - x) + 0.6, BEND, Math.abs(nextZ - z) + 0.6))
      bolt.setMatrixAt(i, matrix)
      ;[x, z] = [nextX, nextZ]
    }

    bolt.instanceMatrix.needsUpdate = true
    shines = STAYS
    uniforms.uFlash.value = 1
    next = CALM + Math.random() * LUCK
    onThunder(far)
  }

  return {
    /** `clock` is the time since the visitor came, `view` the meters between the camera and its subject. */
    update(seconds: number, clock: number, view: number) {
      const { rain: much, storm } = rainAt(clock)
      const wide = Math.max(NEAR, Math.min(view * 1.3, MIDDLE.x * 2))

      uniforms.uRain.value = much
      rain.visible = much > 0.01
      geometry.instanceCount = Math.ceil(DROPS * much)
      camera
        .getWorldDirection(ahead)
        .multiplyScalar(wide * 0.5)
        .add(camera.position)
      place.value.set(ahead.x, ahead.y, ahead.z, wide)
      uniforms.uFlash.value *= Math.exp(-seconds * 6)
      shines -= seconds
      bolt.visible = shines > 0

      if (storm && much > 0.8 && (next -= seconds) < 0) {
        strike()
      }
    },
    dispose() {
      box.dispose()
      geometry.dispose()
      water.dispose()
      light.dispose()
      bolt.dispose()
    },
  }
}
