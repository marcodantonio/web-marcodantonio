import SiteContent from '@/components/site-content'
import SiteShell from '@/components/site-shell'
import { PortfolioImages, type PortfolioProps } from '@/contexts/portfolio-images'
import { homePath } from '@/lib/locale'

/** Start on the home page with the static portrait rendered by Astro. */
export default function HomeIsland({ lang, children: portrait, ...assets }: PortfolioProps) {
  return (
    <PortfolioImages value={{ portrait, ...assets }}>
      <SiteShell lang={lang} path={homePath(lang)} page={SiteContent} />
    </PortfolioImages>
  )
}
