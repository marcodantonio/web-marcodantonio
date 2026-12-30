import * as THREE from 'three'
import { ACROSS_AXIS, AWAY, BUSY, DISTANCE, FOV, PHONE, rowOf, ROWS, SIDEWAYS, UP } from '@/features/stage/lib/config'
import { CHAPTERS } from '@/features/stage/lib/palette'
import type { Face } from '@/features/stage/lib/pictures'
import { createRoute } from '@/features/stage/lib/route'
import { type Mask, maskShape, planetShape, portraitShape, type Shape } from '@/features/stage/lib/shapes'
import { stageSignal } from '@/features/stage/lib/signal'
import { stackShape } from '@/features/stage/lib/stack'
import { trackShape, yearOf } from '@/features/stage/lib/timeline'
import { createUniforms } from '@/features/stage/lib/uniforms'
import { ACROSS, WORLDS, worldShape } from '@/features/stage/lib/worlds'
import type { ExplicitTheme as Theme } from '@/lib/theme-preference'

type SpaceOptions = {
  theme: Theme
  mask: Mask
  skills: readonly number[]
  face: Face
  touch: boolean
  flat: boolean
  still: boolean
}

/** Width of an island for each pixel of its height on the screen. */
const ISLAND = 1.6
/** Below this height the title and the text of the path scroll over the timeline (site.css). */
const LOW = 600

/** The shapes, their places in the window, and the way from the body to the screen. Every other part reads it. */
export function createSpace({ theme, mask, skills, face, touch, flat, still }: SpaceOptions) {
  const side = touch || flat ? 48 : 64
  const count = side * side
  const today = yearOf(new Date())
  const places = new Float32Array(count * 4 * ROWS)
  const shapes = new THREE.DataTexture(places, side, side * ROWS, THREE.RGBAFormat, THREE.FloatType)
  const paints = new Float32Array(count * 2 * ROWS)
  const kinds = new THREE.DataTexture(paints, side, side * ROWS, THREE.RGFormat, THREE.FloatType)
  const uniforms = createUniforms({ shapes, kinds, side, theme, still })
  const route = createRoute(stageSignal.progress)
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 80)
  /** The window in pixels (width, height) and in world units (w, h). `below` is what a phone shows under the canvas, in pixels. */
  const view = { width: 1, height: 1, w: 1, h: 1, tall: false, below: 0 }
  /** Sizes that follow the window. `cell` is one cell of an island, `time` the width of the timeline. */
  const fit = {
    face: 1,
    planet: 1,
    cell: 1,
    time: 1,
    timeY: 0,
    worldX: 0,
    worldY: 0,
    boxes: stackShape(count, skills, 1).boxes,
  }
  const spot = new THREE.Vector3()

  camera.position.z = DISTANCE

  const store = (shape: number, next: Shape, parts?: Uint8Array) => {
    places.set(next.data, (shape - 1) * count * 4)
    next.kinds.forEach((kind, i) => {
      paints[((shape - 1) * count + i) * 2] = kind
      paints[((shape - 1) * count + i) * 2 + 1] = parts?.[i] ?? 0
    })
    shapes.needsUpdate = kinds.needsUpdate = true
  }

  const center = (shape: number, x: number, y: number, z = 0) => uniforms.uCenters.value[shape]!.set(x, y, z)

  /** The rows of pixels between the title of the projects and the highest project text. */
  function freeRows() {
    const list = document.querySelector<HTMLElement>('[data-part="projects"]')
    const titles = Array.from(list?.querySelectorAll<HTMLElement>('[data-part="project"] > h3') ?? [])

    const [first] = titles

    // Where the projects are a normal list, their text scrolls over the island.
    if (!list || !first || getComputedStyle(first.parentElement!).position !== 'absolute') {
      return null
    }

    return { from: list.offsetTop, to: list.offsetTop + Math.min(...titles.map((title) => title.offsetTop)) }
  }

  /** Fits every shape to the window. */
  function layout(width: number, height: number) {
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    const h = 2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const w = h * camera.aspect

    uniforms.uView.value.set(w, h)
    // On narrow screens the text covers the lower half, so shapes sit on top.
    const tall = width < PHONE && !(width >= SIDEWAYS.width && height <= SIDEWAYS.height)

    Object.assign(view, { width, height, w, h, tall })
    const x = tall ? 0 : w * 0.23
    const y = tall ? h * 0.2 : 0
    const room = tall ? Math.min(w * 0.82, h * 0.46) : Math.min(w * 0.42, h * 0.8)

    center(0, 0, tall ? h * 0.14 : h * 0.13, -1)
    center(1, x * AWAY[1]!, y - (tall ? 0 : h * 0.02), -1)
    fit.face = room
    store(1, portraitShape(count, room * 1.08, face))
    // On a phone the timeline is wider than the screen and moves under the gate. On a low phone the text needs room.
    fit.time = tall ? Math.min(w * 2.1, h * 0.9) : w * 0.88
    fit.timeY = tall ? h * 0.225 : height < LOW ? 0 : h * 0.13
    uniforms.uUnit.value = tall ? fit.time / 17 : Math.min(fit.time / 17, h * 0.082)
    store(3, trackShape(count, today, fit.time, uniforms.uUnit.value))
    center(4, (x + (tall ? 0 : w * 0.02)) * AWAY[4]!, y, -1)
    const stack = stackShape(count, skills, Math.min(room * (tall ? 1 : 1.04), h * 0.86))

    fit.boxes = stack.boxes
    store(4, stack)
    center(5, x * AWAY[5]!, y, -1)
    fit.planet = room * 0.4
    store(5, planetShape(count, fit.planet))
    center(6, x * AWAY[6]!, tall ? h * 0.22 : 0, -1)
    // On a phone the text covers the lower part, so the ground is its upper edge. Elsewhere the ground
    // is the upper edge of the footer, for the blocks that fall nearest to the camera.
    const foot = document.querySelector<HTMLElement>('[data-part="site-footer"]')?.offsetHeight ?? 0

    uniforms.uFloor.value = tall ? -h * 0.11 : (foot / height - 0.5) * h * (1 - 1.6 / DISTANCE) + 0.1
    store(6, maskShape(count, space.mask, tall ? w * 0.86 : w * 0.44))
    let span = tall ? Math.min(w * 0.88, h * 0.46) : Math.min(w * 0.445, h * 0.84)

    fit.worldX = tall ? 0 : w * 0.235
    fit.worldY = tall ? h * 0.17 : -h * 0.03
    const free = tall ? freeRows() : null

    // On a low phone the text leaves less room, so the island gets smaller.
    if (free && (free.to - free.from) * ISLAND < (span * height) / h) {
      span = ((free.to - free.from) * ISLAND * h) / height
      fit.worldY = (0.5 - (free.from + free.to) / 2 / height) * h
    }

    fit.cell = span / ACROSS
    center(2, fit.worldX * worldSide(), fit.worldY, -1)

    for (let world = 0; world < WORLDS; world++) {
      const next = worldShape(world, count, span)

      store(rowOf(world) + 1, next, next.parts)
    }
  }

  /** World position of a point of a shape, with the same turns as the shader. */
  function onBody(shape: number, target: THREE.Vector3) {
    const turn = uniforms.uTurns.value[shape]!

    return target.applyAxisAngle(UP, turn.y).applyAxisAngle(ACROSS_AXIS, turn.x).add(uniforms.uCenters.value[shape]!)
  }

  /** Screen position in CSS pixels, and the scale at that depth. */
  function onScreen(at: THREE.Vector3) {
    spot.copy(at).project(camera)

    return {
      x: (spot.x * 0.5 + 0.5) * view.width,
      y: (0.5 - spot.y * 0.5) * view.height,
      unit: (view.height / view.h) * (DISTANCE / (DISTANCE - at.z)),
    }
  }

  /** The body of a project stands opposite its text, and projects take turns. */
  const worldSide = () => (stageSignal.project % 2 ? 1 : -1)

  /** The side of the body on screens with two columns: 1 is the right. */
  const bodySide = () =>
    stageSignal.chapter === 'projects' ? worldSide() : AWAY[CHAPTERS.indexOf(stageSignal.chapter)]!

  /** The half of the window without text: 1 is the right, and 0 means that only the top is free. */
  const freeSide = () => (stageSignal.chapter === 'home' || stageSignal.chapter === 'path' ? 0 : bodySide())

  /** True while the click effect of a shape runs. */
  const busy = (shape: number) => uniforms.uTapOn.value === shape && uniforms.uTap.value.z < BUSY[shape]!

  const space = {
    count,
    side,
    today,
    touch,
    still,
    face,
    skills,
    places,
    paints,
    uniforms,
    route,
    camera,
    view,
    fit,
    mask,
    /** Track of the timeline that owns each block. */
    tracks: trackShape(count, today, 1).groups,
    layout,
    onBody,
    onScreen,
    worldSide,
    bodySide,
    freeSide,
    busy,
    dispose() {
      shapes.dispose()
      kinds.dispose()
    },
  }

  return space
}

export type Space = ReturnType<typeof createSpace>
