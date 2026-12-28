import { expect, it } from 'vitest'
import { drawChart } from '../../src/features/explore/lib/map-chart'

it('paints map squares in row order and leaves the sea transparent', () => {
  const canvas = document.createElement('canvas')
  const colors = new Uint8Array([9, 20, 33, 180, 90, 45])
  const chart = { wide: 2, deep: 2, colors: new Uint8Array([1, 0, 255, 2]) }
  drawChart(canvas, { chart, colors })
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, 2, 2)
  expect(Array.from(pixels.data)).toEqual([180, 90, 45, 255, 9, 20, 33, 255, 0, 0, 0, 0, 0, 0, 0, 0])
  drawChart(canvas, { chart: { wide: 1, deep: 1, colors: new Uint8Array([255]) }, colors })
  expect([canvas.width, canvas.height]).toEqual([1, 1])
  expect(canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data[3]).toBe(0)
})
