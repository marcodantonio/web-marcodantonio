/** Both scenes share Astro slots and the responsive map attributes. */
import { createContext, type ReactNode, useContext } from 'react'
import type { Lang } from '@/i18n'

type Images = {
  // Astro supplies named slots as React props only at render time.
  lettering?: ReactNode
  actionsIt?: ReactNode
  actionsEn?: ReactNode
  projectsIt?: ReactNode
  projectsEn?: ReactNode
  momentsIt?: ReactNode
  momentsEn?: ReactNode
  italian?: ReactNode
  english?: ReactNode
  skills?: ReactNode
  portrait: ReactNode
  map: { src: string; srcSet: string; sizes: string; width: number; height: number }
}

export type PortfolioProps = Omit<Images, 'portrait'> & { lang: Lang; children: ReactNode }

/** The provider stays mounted while the home and map components replace each other. */
export const PortfolioImages = createContext<Images | null>(null)

/** Read the prerendered assets from either scene. */
export function usePortfolioImages() {
  const images = useContext(PortfolioImages)

  if (!images) {
    throw new Error('Missing portfolio images')
  }

  return images
}
