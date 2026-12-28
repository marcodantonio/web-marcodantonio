import Missing from '@/features/errors/error-page'
import SiteShell from '@/layouts/site-shell'
import type { Lang } from '@/i18n'
import { missingPath } from '@/lib/locale'

/** Render the localized missing page inside the same shell as the portfolio. */
export default function MissingIsland({ lang }: { lang: Lang }) {
  return <SiteShell lang={lang} path={missingPath(lang)} page={Missing} />
}
