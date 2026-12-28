import Explore from '@/features/explore/explore'
import SiteShell from '@/components/site-shell'
import { PortfolioImages, type PortfolioProps } from '@/contexts/portfolio-images'
import { explorePath } from '@/lib/locale'

/** Keep the portrait slot available when the visitor returns from the map. */
export default function ExploreIsland({ lang, children: portrait, ...assets }: PortfolioProps) {
  return (
    <PortfolioImages value={{ portrait, ...assets }}>
      <SiteShell lang={lang} path={explorePath(lang)} page={Explore} />
    </PortfolioImages>
  )
}
