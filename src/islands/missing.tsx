import Missing from '@/features/missing/missing'
import SiteShell from '@/components/site-shell'
import type { Lang } from '@/i18n'
import { missingPath } from '@/lib/locale'

export default function MissingIsland({ lang }: { lang: Lang }) {
  return <SiteShell lang={lang} path={missingPath(lang)} page={Missing} />
}
