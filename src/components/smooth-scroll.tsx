import { useEffect } from 'react'
import { startSmoothScroll } from '@/lib/scroll-engine'

/** Let React dispose the shared scroll engine when motion is disabled. */
export default function SmoothScroll() {
  useEffect(startSmoothScroll, [])

  return null
}
