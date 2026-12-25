import { Vector3 } from 'three'
import { CHAPTERS, TEXT_SIDE } from '@/features/stage/lib/palette'
import { WORLDS } from '@/features/stage/lib/worlds'

/** Places in the shape sequence. */
export const [HOME, FACE, WORLD, TIME, STACK, PLANET, WORD] = [0, 1, 2, 3, 4, 5, 6] as const
/** How far each shape swings by itself, and how much it turns to the pointer. */
export const SWAY = [0, 0.3, 0.09, 0.02, 0.07, 0.09, 0.09]
export const LOOK = [0, 1, 0.4, 0.12, 0.3, 0.4, 0.4]
/** Seconds that the click effect of a shape needs. A new click waits for its end. */
export const BUSY = [1.6, 2.6, 0, 0, 0, 8, 11]
/** Colors of the sash after a click, in the order of its day colors. */
export const SUNSET = ['#5a2ca0', '#d93f8f', '#ffe6b8', '#ff8f3f', '#1f2b5c', '#ffd23f']
/** Shapes that a visitor can turn by hand. */
export const TURNS: readonly number[] = [WORLD, PLANET]
export const TILT = [
  [0, 0],
  [0, -0.42],
  [0.46, 0],
  [0.3, 0],
  [0.16, -0.3],
  [0.2, 0],
  [-0.08, -0.16],
] as const
export const CONTROLS = 'a, button, input, textarea, label, dialog, select'
/** Text that the visitor may want to select, so a drag there does not turn the body. */
export const WORDS = 'p, h1, h2, h3, li, dl, form'
/** The body stands opposite the text: 1 is the right side. */
export const AWAY = CHAPTERS.map((name) => (TEXT_SIDE[name] === 'left' ? 1 : -1))
/** Below this width the text is a sheet over the lower half. The same number is in site.css. */
export const PHONE = 900
/** A phone on its side is too low for that, so it has two columns too. The same sizes are in site.css. */
export const SIDEWAYS = { width: 640, height: 480 }
/** The project about computer vision. */
export const VISION = 1
/** Shapes 1 to 6, then the worlds of projects 2 to 5. The first world has the row of shape 2. */
export const ROWS = 5 + WORLDS
export const rowOf = (world: number) => (world ? 5 + world : 1)
export const UP = new Vector3(0, 1, 0)
export const ACROSS_AXIS = new Vector3(1, 0, 0)
export const DISTANCE = 20
export const FOV = 35
/** Three.js layer of the things that pass in front of the text. */
export const FRONT = 1

export const between = (low: number, high: number) => low + Math.random() * (high - low)
