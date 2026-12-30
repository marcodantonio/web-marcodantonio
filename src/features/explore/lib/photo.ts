import type { Scene } from '@/features/explore/lib/scene'

/** Part of the height for the line below the picture. */
const FOOT = 0.085

/** A picture of what the camera sees, on the colors of the page, with the name of the site below. */
export function takePhoto({ copyTo }: Scene, canvas: HTMLCanvasElement): Promise<Blob | null> {
  const paper = document.createElement('canvas')
  const context = paper.getContext('2d')!
  const styles = getComputedStyle(document.documentElement)
  const [ground, ink] = [styles.getPropertyValue('--ground'), styles.getPropertyValue('--ink')]

  Object.assign(paper, { width: canvas.width, height: canvas.height })
  const { width, height } = paper
  const foot = Math.round(Math.min(height, width) * FOOT)
  const edge = foot * 0.4

  context.fillStyle = ground
  context.fillRect(0, 0, width, height)
  copyTo(context)
  context.fillStyle = ground
  context.fillRect(0, height - foot, width, foot)
  context.fillStyle = ink
  context.textBaseline = 'middle'
  context.font = `800 ${foot * 0.42}px ${styles.getPropertyValue('--type-display').trim() || 'sans-serif'}`
  context.fillText("Marco D'Antonio", edge, height - foot / 2)
  context.textAlign = 'right'
  context.font = `600 ${foot * 0.34}px ${styles.getPropertyValue('--type-text').trim() || 'sans-serif'}`
  context.fillText('marcodantonio.it/it/explore', width - edge, height - foot / 2)

  return new Promise((done) => paper.toBlob(done, 'image/jpeg', 0.93))
}
