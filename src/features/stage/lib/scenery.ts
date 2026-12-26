import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { createBody } from '@/features/stage/lib/body'
import { FRONT } from '@/features/stage/lib/config'
import { createSharpness } from '@/features/stage/lib/device'
import { BLOCK_VERTEX, COLOR_MAIN, COLOR_PARS, GLOW_MAIN } from '@/features/stage/lib/shader'
import type { Space } from '@/features/stage/lib/space'

/** The renderer, the light, the room that the blocks reflect, and the body. */
export function createScenery(canvas: HTMLCanvasElement, front: HTMLCanvasElement, space: Space) {
  const { touch, camera, view } = space
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.toneMapping = THREE.NoToneMapping
  renderer.shadowMap.enabled = !touch
  renderer.shadowMap.type = THREE.PCFShadowMap

  const glass = front.getContext('2d')!
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = pmrem.fromScene(new RoomEnvironment(), 0.04)

  scene.environment = room.texture
  scene.environmentIntensity = 0.55
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.6)

  sun.position.set(-7, 10, 13)
  sun.castShadow = !touch
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 9, bottom: -9, near: 1, far: 45 })
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  sun.layers.enable(FRONT)
  scene.add(sun)
  const body = createBody(scene, space, { BLOCK_VERTEX, COLOR_MAIN, COLOR_PARS, GLOW_MAIN })
  // Slow devices get fewer pixels first, then no shadows.
  const sharpness = createSharpness(
    () => resize(view.width, view.height),
    () => {
      sun.castShadow = false
    }
  )

  /** Sets the size of the picture. Without a size it keeps the last one. */
  const resize = (width = window.innerWidth, height = canvas.clientHeight || window.innerHeight) => {
    renderer.setPixelRatio(sharpness.ratio)
    renderer.setSize(width, height, false)

    return { width, height }
  }

  /** Draws the things in front of the text, and copies them to their own canvas. */
  function drawFront() {
    const { width, height, below } = view

    camera.layers.set(FRONT)
    camera.setViewOffset(width, height, 0, below, width, height)
    renderer.shadowMap.autoUpdate = false
    renderer.render(scene, camera)
    renderer.shadowMap.autoUpdate = true
    camera.clearViewOffset()
    camera.layers.set(0)
    // A new size also clears the canvas.
    front.width = canvas.width
    front.height = canvas.height
    glass.drawImage(canvas, 0, 0)
  }

  return {
    scene,
    resize,
    /** Draws at every frame of the screen. */
    pause: 0,
    draw(elapsed: number, busy: boolean) {
      if (busy) {
        drawFront()
      } else if (front.width) {
        front.width = 0
      }

      renderer.render(scene, camera)
      sharpness.watch(elapsed)
    },
    dispose() {
      body.dispose()
      room.dispose()
      pmrem.dispose()
      renderer.dispose()
    },
  }
}
