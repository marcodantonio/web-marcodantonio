import { useEffect, useState } from 'react'
import { REDUCED_MOTION } from '@/lib/motion'

/** A number that changes with the motion setting of the system. An effect that depends on it starts again. */
export function useMotionSetting(): number {
  const [changes, setChanges] = useState(0)

  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION)
    const onChange = () => setChanges((now) => now + 1)

    query.addEventListener('change', onChange)

    return () => query.removeEventListener('change', onChange)
  }, [])

  return changes
}
