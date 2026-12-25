import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { noise } from '@/features/stage/lib/shapes'

const PIECES = 56
const FRUIT = ['#ffb01f', '#ff3f7f', '#57c92f', '#12c4cf']
const LIGHT = '#2df3ff'
const WOOD = ['#c8803a', '#9c5a24', '#e0a052']

/** Height of the canopy edge above the crate, for a crate of size 1. */
const CORD = 1.45
/** Width of one canopy block, and the canopy radius in blocks. */
const CLOTH = 0.3
const WIDE = 4.4
/** Free height that a crate of size 1 needs under the header, so that its canopy shows. */
export const HEADROOM = 2.6

/** Canopies cut from the island: a melon, a palm leaf, a toucan and a hibiscus. Each gives the color of a block. */
const CANOPIES: readonly ((far: number, wedge: number, chance: number) => string)[] = [
  (far, _, chance) => (far > 0.86 ? '#2f9e3b' : far > 0.7 ? '#f4ffe0' : chance > 0.84 ? '#182a4a' : '#ff4f6d'),
  (far, wedge, chance) => (wedge % 2 ? (chance > 0.5 ? '#57c92f' : '#7be04a') : far > 0.86 ? LIGHT : '#1f8a3a'),
  (far, wedge) => (far > 0.86 ? '#182a4a' : wedge % 2 ? '#ffb01f' : '#ff6a2b'),
  (far, wedge) => (far < 0.3 ? '#ffd23f' : far > 0.86 ? '#ffd9e8' : wedge % 2 ? '#ff3f7f' : '#ff7fae'),
]

/** A parachute of blocks, like the rest of the scene, with four cords. Its origin is the top of the crate. */
function createChute(box: THREE.BufferGeometry) {
  const spots: { x: number; y: number; z: number; far: number; wedge: number }[] = []

  for (let i = -4; i <= 4; i++) {
    for (let k = -4; k <= 4; k++) {
      const far = Math.hypot(i, k) / WIDE

      if (far <= 1) {
        spots.push({
          x: i * CLOTH,
          y: CORD + Math.round((1 - far * far) * 3) * CLOTH * 0.8,
          z: k * CLOTH,
          far,
          wedge: Math.floor((Math.atan2(k, i) / Math.PI + 1) * 4 + 0.5),
        })
      }
    }
  }

  const silk = new THREE.MeshStandardMaterial({ roughness: 0.5 })
  const cloth = new THREE.InstancedMesh(box, silk, spots.length)
  const edge = 2.9 * CLOTH
  const cords = (
    [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const
  ).flatMap(([x, z]) => [x * edge, CORD, z * edge, x * 0.4, 0, z * 0.4])
  const lines = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cords, 3))
  const rope = new THREE.LineBasicMaterial({ color: '#182a4a' })
  const cordage = new THREE.LineSegments(lines, rope)
  const group = new THREE.Group().add(cloth, cordage)
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  let look = Math.floor(Math.random() * CANOPIES.length)

  cloth.castShadow = true
  cloth.frustumCulled = false

  /** `gone` is 0 for an open canopy. Up to 1, its blocks fly off like petals. */
  function pose(gone: number) {
    cordage.visible = gone === 0
    spots.forEach(({ x, y, z }, i) => {
      const out = gone * (1 + noise(i) * 2.2)

      dummy.position.set(
        x * (1 + out),
        y + gone * (0.6 + noise(i + 3) * 2.4) - gone * gone * 3.4,
        z * (1 + out) + gone * noise(i + 5)
      )
      dummy.rotation.set(gone * 7 * (noise(i + 1) - 0.5), 0, gone * 8 * (noise(i + 2) - 0.5))
      dummy.scale.setScalar(CLOTH * 0.98 * (1 - gone))
      dummy.updateMatrix()
      cloth.setMatrixAt(i, dummy.matrix)
    })
    cloth.instanceMatrix.needsUpdate = true
  }

  return {
    group,
    pose,
    /** Takes another canopy than the last one. */
    change() {
      look = (look + 1 + Math.floor(Math.random() * (CANOPIES.length - 1))) % CANOPIES.length
      spots.forEach(({ far, wedge }, i) => cloth.setColorAt(i, color.set(CANOPIES[look]!(far, wedge, noise(i + 11)))))
      cloth.instanceColor!.needsUpdate = true
      pose(0)
    },
    dispose: () => [lines, silk, rope, cloth].forEach((item) => item.dispose()),
  }
}

/** A gold coin with a code sign on both sides. */
function createCoin() {
  const canvas = document.createElement('canvas')

  canvas.width = canvas.height = 128
  const context = canvas.getContext('2d')!

  context.fillStyle = '#ffc42e'
  context.fillRect(0, 0, 128, 128)
  context.strokeStyle = context.fillStyle = '#a85f00'
  context.lineWidth = 6
  context.beginPath()
  context.arc(64, 64, 50, 0, 7)
  context.stroke()
  context.font = '800 40px ui-monospace, Menlo, monospace'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText('</>', 64, 66)
  const map = new THREE.CanvasTexture(canvas)

  map.colorSpace = THREE.SRGBColorSpace
  map.center.set(0.5, 0.5)
  map.rotation = Math.PI / 2
  const disc = new THREE.CylinderGeometry(0.5, 0.5, 0.14, 28).rotateX(Math.PI / 2)
  const side = new THREE.MeshStandardMaterial({ color: '#f0a010', roughness: 0.3, metalness: 0.35 })
  const face = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.3,
    metalness: 0.2,
    emissive: '#ff9a00',
    emissiveIntensity: 0.18,
  })
  const mesh = new THREE.Mesh(disc, [side, face, face])

  mesh.visible = false

  return { mesh, dispose: () => [map, disc, side, face].forEach((item) => item.dispose()) }
}

/** Wood planks in a metal frame, with a code sign. `lit` draws only the parts that shine. */
function drawSide(lit: boolean, sign: string) {
  const canvas = document.createElement('canvas')

  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')!
  const steel = lit ? '#000000' : '#182a4a'

  for (let i = 0; i < 5; i++) {
    context.fillStyle = lit ? '#000000' : WOOD[i % 2 ? 0 : 2]!
    context.fillRect(0, i * 51.2, 256, 52)
    context.fillStyle = lit ? '#000000' : '#6d3c16'
    context.fillRect(0, i * 51.2, 256, 5)
  }

  context.strokeStyle = steel
  context.lineWidth = 60
  context.strokeRect(0, 0, 256, 256)
  context.strokeStyle = LIGHT
  context.lineWidth = 5
  context.strokeRect(30, 30, 196, 196)
  context.fillStyle = steel
  context.fillRect(62, 82, 132, 92)
  context.fillStyle = LIGHT
  context.font = '700 62px ui-monospace, Menlo, monospace'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(sign, 128, 130)

  // Contacts at the corners, like the pins of a chip.
  for (const [x, y] of [
    [15, 15],
    [241, 15],
    [15, 241],
    [241, 241],
  ] as const) {
    context.fillRect(x - 5, y - 5, 10, 10)
  }

  const texture = new THREE.CanvasTexture(canvas)

  texture.colorSpace = THREE.SRGBColorSpace

  return texture
}

const SIGNS = ['</>', '{ }', '?!', '#!']
const between = (low: number, high: number) => low + Math.random() * (high - low)

/**
 * A smart crate. It comes when it wants under a parachute, rests on something solid
 * for a while and leaves by itself. A click breaks it: a coin flies to `goal`, with fruit or birds.
 */
export function createCrate(scene: THREE.Scene, onCoin: () => void) {
  const box = new RoundedBoxGeometry(1, 1, 1, 2, 0.07)
  const skins = SIGNS.map(
    (sign) =>
      new THREE.MeshStandardMaterial({
        map: drawSide(false, sign),
        roughness: 0.55,
        emissive: 0xffffff,
        emissiveMap: drawSide(true, sign),
        emissiveIntensity: 1.1,
      })
  )
  const crate = new THREE.Mesh(box, skins[0])
  const canopy = createChute(box)
  const chute = canopy.group
  const coin = createCoin()
  const goal = new THREE.Vector3()
  const from = new THREE.Vector3()
  const paint = new THREE.MeshStandardMaterial({ roughness: 0.45 })
  const pieces = new THREE.InstancedMesh(box, paint, PIECES)
  const home = new THREE.Vector3()
  const dummy = new THREE.Object3D()
  const speed = Array.from({ length: PIECES }, () => new THREE.Vector3())
  const place = Array.from({ length: PIECES }, () => new THREE.Vector3())
  const color = new THREE.Color()

  for (let i = 0; i < PIECES; i++) {
    const colors = i % 2 ? FRUIT : WOOD

    pieces.setColorAt(i, color.set(colors[Math.floor(noise(i) * colors.length)]!))
  }

  pieces.castShadow = true
  pieces.frustumCulled = pieces.visible = crate.visible = chute.visible = false
  scene.add(crate, chute, pieces, coin.mesh)
  let size = 1
  let height = 0
  let fall = 0
  let time = 0
  let age = 9
  let wait = between(1.4, 4)
  let stay = 0
  let grown = 0
  /** True until the crate touches its support. */
  let flying = false
  let start = 1
  /** Distance to the side at the start of the glide. */
  let drift = 0
  /** 0 while the canopy is open, then up to 1 while its blocks fly off. */
  let gone = 1
  /** Age of the coin in seconds. */
  let flight = 9
  let turn = 0
  let eager = 0

  return {
    /** Where the coins go. */
    goal,
    /** True when the crate wants to come and needs a place. */
    get asks() {
      return !crate.visible && wait <= 0
    },
    /** No free place now. The crate tries again soon. */
    later() {
      wait = 0.7
    },
    /** The support moves with the page or with the body. `y` is its surface. */
    rest(x: number, y: number, z: number) {
      home.set(x, y + size * 0.58, z)
    },
    arrive(x: number, y: number, z: number, scale: number) {
      size = scale
      this.rest(x, y, z)
      crate.material = skins[Math.floor(Math.random() * skins.length)]!
      crate.visible = true
      turn = between(0, 6)
      stay = between(6, 15)
      height = start = between(7, 10)
      drift = between(-3, 3)
      flying = true
      grown = 1
      fall = gone = 0
      canopy.change()
    },
    /** Its support is gone. The crate shrinks away. */
    leave() {
      stay = 0
      eager = 0
    },
    get shown() {
      return crate.visible
    },
    get ready() {
      return crate.visible && grown > 0.6
    },
    get position() {
      return crate.position
    },
    get size() {
      return size
    },
    hover(on: boolean) {
      eager = Number(on)
    },
    /** Breaks the crate, sends its coin and says what else was in it. */
    smash(): 'fruit' | 'birds' {
      crate.visible = chute.visible = false
      pieces.visible = true
      age = flight = 0
      from.copy(crate.position)
      wait = between(1.5, 4)

      for (let i = 0; i < PIECES; i++) {
        const angle = Math.random() * 6.283
        const push = between(2, 8)

        place[i]!.copy(crate.position)
        speed[i]!.set(Math.cos(angle) * push, between(3, 11), Math.sin(angle) * push * 0.6 + 2)
      }

      return Math.random() < 0.5 ? 'birds' : 'fruit'
    },
    update(delta: number) {
      time += delta

      if (!crate.visible) {
        wait -= delta
        chute.visible = false
      } else {
        stay -= eager || flying ? 0 : delta

        if (flying) {
          // The canopy brakes: fast at first, slow near the ground.
          height = Math.max(0, height - delta * (1.5 + Math.min(1.6, height * 0.4)))
          fall = -2
          flying = height > 0
        } else {
          fall -= 34 * delta
          height += fall * delta

          if (height < 0) {
            height = 0
            fall = fall < -2.5 ? fall * -0.42 : eager * 5.5

            // A bored crate hops now and then.
            if (!eager && fall === 0 && Math.random() < delta * 0.4) {
              fall = between(3.5, 6)
              turn += between(-1.5, 1.5)
            }
          }
        }

        grown += ((stay > 0 ? 1 : -0.1) - grown) * (1 - Math.exp(-9 * delta))

        if (grown <= 0) {
          crate.visible = false
          wait = between(1.5, 7)
        }

        const squash = Math.max(0, 0.12 - height) * Math.min(1, Math.abs(fall) / 9)
        const shown = size * Math.max(0.001, grown)
        // Crate and canopy swing as one pendulum around a point in the canopy.
        const swing = flying ? Math.sin(time * 1.7) * 0.16 * Math.min(1, height / 2.5) : 0
        const long = CORD * size
        const aside = flying ? drift * (height / start) ** 2 : 0

        crate.position.set(
          home.x + aside + Math.sin(swing) * long,
          home.y + height + (1 - Math.cos(swing)) * long - (size - shown) * 0.5,
          home.z + Math.min(2, height * 0.9) * Number(flying)
        )
        crate.rotation.y += (turn + Math.sin(time * 0.6) * 0.3 - crate.rotation.y) * (1 - Math.exp(-5 * delta))
        crate.rotation.x = 0.2
        crate.rotation.z = swing
        crate.scale.set(shown * (1 + squash), shown * (1 - squash), shown * (1 + squash))

        // After the landing the canopy comes apart into petals.
        if (!flying && gone < 1) {
          gone = Math.min(1, gone + delta / 0.9)
          canopy.pose(gone)
        }

        chute.visible = gone < 1
        chute.position.set(
          crate.position.x - Math.sin(swing) * shown * 0.5,
          crate.position.y + Math.cos(swing) * shown * 0.5,
          crate.position.z
        )
        chute.rotation.set(0.3, flying ? time * 0.25 : chute.rotation.y, swing)
        chute.scale.setScalar(shown)
      }

      if (flight < 2) {
        flight += delta
        // Up out of the crate first, so the visitor sees it, then to the counter.
        const up = 1 - (1 - Math.min(1, flight / 0.7)) ** 3
        const go = Math.min(1, Math.max(0, flight - 0.8) / 0.65) ** 2

        coin.mesh.visible = go < 1
        // A coin from a high crate stays below the header.
        coin.mesh.position
          .set(
            from.x,
            from.y + (Math.min(from.y + 1.7 * size, goal.y - size) - from.y) * up,
            from.z + (2 - from.z) * up
          )
          .lerp(goal, go)
        coin.mesh.rotation.y = (1 - up) * 14 + go * 9 + Math.sin(flight * 5) * 0.25
        coin.mesh.scale.setScalar(size * 1.35 * Math.min(1, flight * 6) * (1 - go * 0.6))

        if (go === 1) {
          flight = 9
          onCoin()
        }
      }

      if (age < 2) {
        age += delta

        for (let i = 0; i < PIECES; i++) {
          speed[i]!.y -= 24 * delta
          place[i]!.addScaledVector(speed[i]!, delta)
          dummy.position.copy(place[i]!)
          dummy.rotation.set(age * 7 * (noise(i) - 0.5), age * 9 * (noise(i + 7) - 0.5), age * 8 * (noise(i + 3) - 0.5))
          dummy.scale.setScalar(size * (0.14 + noise(i + 2) * 0.2) * Math.min(1, (2 - age) * 2))

          // Planks are long, fruit is not.
          if (i % 2 === 0) {
            dummy.scale.x *= 2.6
            dummy.scale.z *= 0.45
          }

          dummy.updateMatrix()
          pieces.setMatrixAt(i, dummy.matrix)
        }

        pieces.instanceMatrix.needsUpdate = true
        pieces.visible = age < 2
      }
    },
    dispose() {
      canopy.dispose()
      coin.dispose()

      for (const item of [box, paint, pieces, ...skins, ...skins.flatMap((skin) => [skin.map!, skin.emissiveMap!])]) {
        item.dispose()
      }
    },
  }
}

export type Crate = ReturnType<typeof createCrate>
