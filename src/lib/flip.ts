/** Native layout transitions for the header markers and the recommendation list. */
import { REDUCED_MOTION } from '@/lib/motion'

/** Sample a unit-mass spring once, then let the browser interpolate it off the main thread. */
export function spring(stiffness: number, damping: number, duration: number) {
  const decay = damping / 2
  const frequency = Math.sqrt(stiffness - decay * decay)
  const steps = Math.ceil(duration / 10)
  const samples = Array.from({ length: steps }, (_, index) => {
    const time = (index * duration) / steps / 1000
    const phase = frequency * time

    return (1 - Math.exp(-decay * time) * (Math.cos(phase) + (decay / frequency) * Math.sin(phase))).toFixed(5)
  })

  return { duration, easing: `linear(${samples.join(',')}, 1)` }
}

/** Animate from the inverted transform to the real layout. Never persist a transform on the element. */
export function flip(element: Element, transform: string, timing: KeyframeAnimationOptions) {
  const media = window.matchMedia(REDUCED_MOTION)

  if (media.matches || !element.animate) {
    return
  }

  const animation = element.animate({ transform: [transform, 'none'] }, timing)
  const cancel = () => animation.cancel()
  const detach = () => media.removeEventListener('change', cancel)
  media.addEventListener('change', cancel, { once: true })
  animation.onfinish = detach
  animation.oncancel = detach

  return cancel
}
