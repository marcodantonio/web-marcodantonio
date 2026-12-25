import type { ReactNode } from 'react'
import Detector from '@/components/stage/detector'
import Purse from '@/components/stage/purse'
import Stage from '@/components/stage/stage'
import Tracker from '@/components/stage/tracker'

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
