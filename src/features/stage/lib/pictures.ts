import { Color, SRGBColorSpace, Vector3 } from 'three'
import { DEPTH, type Relief } from '@/features/stage/lib/shapes'

export type Face = Relief & { colors: Float32Array }

/**
 * Colors and heights of the portrait. The left half of the file is the photo,
 * the right half its relief. The photo has flat light, so the relief shades it.
 */
export async function readPortrait(): Promise<Face> {
  const image = new Image()

  image.src = '/portrait-relief.png'
  await image.decode()
  const side = image.naturalHeight
  const canvas = document.createElement('canvas')

  canvas.width = side * 2
  canvas.height = side
  const context = canvas.getContext('2d', { willReadFrequently: true })!

  context.drawImage(image, 0, 0)
  const photo = context.getImageData(0, 0, side, side).data
  const height = context.getImageData(side, 0, side, side).data
  const data = Float32Array.from({ length: side * side }, (_, i) => (height[i * 4]! > 1 ? height[i * 4]! / 255 : 0))
  const colors = new Float32Array(side * side * 3)
  const color = new Color()
  const hsl = { h: 0, s: 0, l: 0 }
  const facing = new Vector3()
  const lamp = new Vector3(-0.5, 0.45, 0.74)

  for (let i = 0; i < side * side; i++) {
    const at = (step: number) => data[i + step] || data[i]!
    const steep = (side * DEPTH) / 4

    facing.set((at(-2) - at(2)) * steep, (at(side * 2) - at(-side * 2)) * steep, 1).normalize()
    const light = 0.5 + 0.85 * Math.max(0, facing.dot(lamp))

    color.setRGB(photo[i * 4]! / 255, photo[i * 4 + 1]! / 255, photo[i * 4 + 2]! / 255, SRGBColorSpace).getHSL(hsl)
    color
      .setHSL(hsl.h, Math.min(1, hsl.s * 1.08), Math.min(0.95, hsl.l * 1.3 + 0.02))
      .multiplyScalar(light)
      .toArray(colors, i * 3)
  }

  return { side, data, colors }
}

/** A word as a grid of filled and empty points. */
export function drawWord(word: string) {
  const canvas = document.createElement('canvas')

  canvas.width = 512
  canvas.height = 200
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  const family = getComputedStyle(document.documentElement).getPropertyValue('--type-display')

  context.textAlign = 'center'
  context.textBaseline = 'middle'
  let size = 220

  do {
    context.font = `900 ${(size -= 4)}px ${family}`
  } while (context.measureText(word).width > 490 && size > 20)

  context.fillText(word, 256, 106)
  const { data } = context.getImageData(0, 0, 512, 200)

  return {
    width: 512,
    height: 200,
    data: Uint8Array.from({ length: 512 * 200 }, (_, i) => (data[i * 4 + 3]! > 128 ? 1 : 0)),
  }
}
