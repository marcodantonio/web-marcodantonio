import type { World } from './world'

/** Paint land from the palette, leaving sea cells outside the palette transparent. */
export function drawChart(canvas: HTMLCanvasElement, { chart, colors }: Pick<World, 'chart' | 'colors'>) {
  const { wide, deep } = chart
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('The map requires a 2D canvas')
  }

  canvas.width = wide
  canvas.height = deep
  const picture = context.createImageData(wide, deep)

  for (const [index, paint] of chart.colors.entries()) {
    const source = paint * 3

    if (source + 2 < colors.length) {
      const pixel = index * 4
      picture.data.set(colors.subarray(source, source + 3), pixel)
      picture.data[pixel + 3] = 255
    }
  }

  context.putImageData(picture, 0, 0)
}
