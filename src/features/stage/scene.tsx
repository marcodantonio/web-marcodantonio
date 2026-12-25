import type { ReactNode } from 'react'
import Detector from '@/features/stage/detector'
import Purse from '@/features/stage/purse'
import Stage from '@/features/stage/stage'
import Tracker from '@/features/stage/tracker'

/** The 3D stage with everything that reads it. `word` replaces the greeting of the last chapter. */
export default function Scene({ word, children }: { word?: string; children: ReactNode }) {
  return (
    <>
      <Stage word={word} />
      <Tracker />
      <Purse />
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <Detector />
    </>
  )
}
