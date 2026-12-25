import * as THREE from 'three'
import { FRONT } from '@/features/stage/lib/config'
import { createPose, createPoses } from '@/features/stage/lib/poses'
import type { Space } from '@/features/stage/lib/space'

/** Milliseconds between two pictures. The processor draws them, so 30 in a second are enough. */
const PAUSE = 30
/** Milliseconds of one picture on a device that is too slow. */
const SLOW = 20
/** Numbers for each box: center, three half axes, color, light. */
const STRIDE = 18
/** Boxes of the crate, its canopy, its pieces, the guests and the arm. */
const EXTRAS = 900
const LAMP = new THREE.Vector3(-7, 10, 13).normalize()

/** Screen value for a linear color value. */
const SCREEN = Uint8Array.from({ length: 1025 }, (_, i) =>
  Math.round(255 * new THREE.Color().setRGB(i / 1024, 0, 0).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace).r)
)
const names = new Map<number, string>()

const stepOf = (value: number) => SCREEN[Math.min(1024, Math.max(0, Math.round(value * 1024)))]! & 0xfc

/** The name of a linear color. Few names, so the canvas reads each one only once. */
function nameOf(r: number, g: number, b: number) {
  const [x, y, z] = [stepOf(r), stepOf(g), stepOf(b)]
  const key = (x << 16) | (y << 8) | z
  let name = names.get(key)

  if (!name) {
    names.set(key, (name = `rgb(${x} ${y} ${z})`))
  }

  return name
}

/** Draws the scene as flat faces on a 2D canvas, for browsers without WebGL. It has no shadows and fewer blocks. */
export function createSketch(canvas: HTMLCanvasElement, front: HTMLCanvasElement, space: Space) {
  const context = canvas.getContext('2d')!
  const glass = front.getContext('2d')!
  const { count, camera, view, uniforms } = space
  const scene = new THREE.Scene()
  const poses = createPoses(space)
  const pose = createPose()
  const boxes = new Float32Array((count + EXTRAS) * STRIDE)
  const depths = new Float32Array(count + EXTRAS)
  /** What the boxes at the end of the list draw in place of plain faces. */
  const pictures = new Map<number, { image: CanvasImageSource; round: boolean }>()
  /** The boxes that pass in front of the text. */
  const fronts = new Set<number>()
  const matrix = new THREE.Matrix4()
  const color = new THREE.Color()
  const from = new THREE.Vector3()
  const to = new THREE.Vector3()
  let ratio = Math.min(window.devicePixelRatio, 2)
  let used = 0
  let cost = 0
  let sampled = 0

  const resize = (width = window.innerWidth, height = canvas.clientHeight || window.innerHeight) => {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)

    return { width, height }
  }

  /** Pixels for one unit at a depth. */
  const unitAt = (z: number) => ((canvas.height / view.h) * camera.position.z) / (camera.position.z - z)

  /** Reads the blocks of the body, with the light of the day or of the night. */
  function readBody() {
    const { uNight, uWave } = uniforms

    poses.begin()

    for (let i = 0; i < count; i++) {
      poses.read(i, pose)

      if (pose.wide < 0.02) {
        continue
      }

      const { at, axes, glow, wide, deep } = pose
      const box = used * STRIDE
      const reached = THREE.MathUtils.smoothstep(
        uWave.value.z - Math.hypot(at[0] - uWave.value.x, at[1] - uWave.value.y),
        0,
        5
      )
      const dark = THREE.MathUtils.lerp(uNight.value.x, uNight.value.y, reached)
      const shine = Math.min(1, Math.max(glow[0], glow[1])) * 0.85

      for (let k = 0; k < 3; k++) {
        boxes[box + k] = at[k]!
        boxes[box + 3 + k] = (axes[k]! * wide) / 2
        boxes[box + 6 + k] = (axes[3 + k]! * wide) / 2
        boxes[box + 9 + k] = (axes[6 + k]! * deep) / 2
        boxes[box + 12 + k] = THREE.MathUtils.lerp(pose.color[k]! * (1 - dark * [0.4, 0.32, 0.05][k]!), glow[k]!, shine)
        boxes[box + 15 + k] = glow[k]! * (0.4 + dark * 0.8)
      }

      // The front decides the order, because the pillars of the face are long.
      depths[used++] = at[2] + Math.abs(boxes[box + 11]!)
    }
  }

  /** Adds one box of size 1 that a matrix puts in the scene. */
  function add(place: THREE.Matrix4, { r, g, b }: THREE.Color) {
    const box = used * STRIDE
    const { elements } = place

    boxes.set([elements[12], elements[13], elements[14]], box)

    for (let axis = 0; axis < 3; axis++) {
      for (let k = 0; k < 3; k++) {
        boxes[box + 3 + axis * 3 + k] = elements[axis * 4 + k]! / 2
      }
    }

    boxes.set([r, g, b, 0, 0, 0], box + 12)
    // Things in front of the body stay in front of the blocks that they touch.
    depths[used++] = elements[14] + 0.3
  }

  /** Reads the crate, its canopy, the coin and the guests from the scene. */
  function readScene() {
    pictures.clear()
    fronts.clear()
    scene.updateMatrixWorld()
    scene.traverseVisible((item) => {
      if (item instanceof THREE.InstancedMesh) {
        for (let i = 0; i < item.count && depths.length > used; i++) {
          if (item.layers.isEnabled(FRONT)) {
            fronts.add(used)
          }

          item.getMatrixAt(i, matrix)
          item.getColorAt(i, color)
          add(matrix.premultiply(item.matrixWorld), color)
        }
      } else if (item instanceof THREE.Mesh) {
        const round = Array.isArray(item.material)
        const skin: THREE.MeshStandardMaterial = round ? item.material[1] : item.material

        pictures.set(used, { image: skin.map!.image as HTMLCanvasElement, round })
        add(item.matrixWorld, skin.color)
      }
    })
  }

  /** The cords of the canopy. */
  function drawCords() {
    context.strokeStyle = '#182a4a'
    context.lineWidth = ratio * 1.2
    context.beginPath()
    scene.traverseVisible((item) => {
      if (item instanceof THREE.LineSegments) {
        const ends = item.geometry.getAttribute('position')

        for (let i = 0; i < ends.count; i += 2) {
          for (const [end, k] of [
            [from, 0],
            [to, 1],
          ] as const) {
            end.fromBufferAttribute(ends, i + k).applyMatrix4(item.matrixWorld)
            const unit = unitAt(end.z)

            context[k ? 'lineTo' : 'moveTo'](canvas.width / 2 + end.x * unit, canvas.height / 2 - end.y * unit)
          }
        }
      }
    })
    context.stroke()
  }

  /** Draws the faces of a box that look at the camera. */
  function drawBox(index: number) {
    const box = index * STRIDE
    const pen = fronts.has(index) ? glass : context
    const [x, y, z] = [boxes[box]! - camera.position.x, boxes[box + 1]! - camera.position.y, boxes[box + 2]!]
    const unit = unitAt(z)
    const [left, top] = [canvas.width / 2 + x * unit, canvas.height / 2 - y * unit]
    const picture = pictures.get(index)

    if (z > camera.position.z - 1 || left < -99 || top < -99 || left > canvas.width + 99 || top > canvas.height + 99) {
      return
    }

    for (let axis = 0; axis < 3; axis++) {
      const a = box + 3 + axis * 3
      const [nx, ny, nz] = [boxes[a]!, boxes[a + 1]!, boxes[a + 2]!]
      const long = nx * nx + ny * ny + nz * nz
      const facing = nx * -x + ny * -y + nz * (camera.position.z - z)

      if (Math.abs(facing) <= long) {
        continue
      }

      const way = Math.sign(facing)
      const b = box + 3 + ((axis + 1) % 3) * 3
      const c = box + 3 + ((axis + 2) % 3) * 3
      const lit = 0.58 + 0.8 * Math.max(0, (way * (nx * LAMP.x + ny * LAMP.y + nz * LAMP.z)) / Math.sqrt(long))
      const near = unitAt(z + way * nz)
      const [cx, cy] = [canvas.width / 2 + (x + way * nx) * near, canvas.height / 2 - (y + way * ny) * near]
      const [bx, by, dx, dy] = [boxes[b]! * near, -boxes[b + 1]! * near, boxes[c]! * near, -boxes[c + 1]! * near]

      if (picture && (!picture.round || axis === 2)) {
        // On the sides of a crate, the y axis is the height of the picture.
        const [ux, uy, vx, vy] =
          axis === 0
            ? [dx * -way, dy * -way, bx, by]
            : axis === 2
              ? [bx * way, by * way, dx, dy]
              : [dx, dy, bx * -way, by * -way]

        pen.save()
        pen.setTransform(ux, uy, -vx, -vy, cx, cy)

        if (picture.round) {
          pen.beginPath()
          pen.arc(0, 0, 1, 0, 7)
          pen.clip()
        }

        pen.drawImage(picture.image, -1, -1, 2, 2)
        pen.fillStyle = `rgb(10 14 50 / ${Math.max(0, 0.75 - lit * 0.75)})`
        pen.fillRect(-1, -1, 2, 2)
        pen.restore()
      } else if (!picture) {
        pen.fillStyle = nameOf(
          boxes[box + 12]! * lit + boxes[box + 15]!,
          boxes[box + 13]! * lit + boxes[box + 16]!,
          boxes[box + 14]! * lit + boxes[box + 17]!
        )
        pen.beginPath()
        pen.moveTo(cx - bx - dx, cy - by - dy)
        pen.lineTo(cx + bx - dx, cy + by - dy)
        pen.lineTo(cx + bx + dx, cy + by + dy)
        pen.lineTo(cx - bx + dx, cy - by + dy)
        pen.fill()
      }
    }
  }

  const sketch = {
    scene,
    resize,
    pause: PAUSE,
    draw(_: number, busy: boolean) {
      const start = performance.now()

      // A new size also clears the canvas.
      if (busy || front.width) {
        front.width = busy ? canvas.width : 0
        front.height = canvas.height
        glass.translate(0, -view.below * ratio)
      }

      used = 0
      readBody()
      readScene()
      context.clearRect(0, 0, canvas.width, canvas.height)
      drawCords()
      Array.from({ length: used }, (_, i) => i)
        .sort((a, b) => depths[a]! - depths[b]!)
        .forEach(drawBox)
      cost = cost * 0.95 + (performance.now() - start) * 0.05

      // Protects slow devices: fewer pixels first, then fewer pictures.
      if (++sampled > 60 && cost > SLOW) {
        sampled = 0

        if (ratio > 1) {
          ratio = 1
          resize(view.width, view.height)
        } else {
          sketch.pause = 90
        }
      }
    },
    dispose() {
      context.clearRect(0, 0, canvas.width, canvas.height)
    },
  }

  return sketch
}
