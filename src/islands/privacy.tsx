import Privacy from '@/features/privacy/privacy'
import SiteShell from '@/components/site-shell'
import type { Lang } from '@/i18n'
import { privacyPath } from '@/lib/locale'

export default function PrivacyIsland({ lang }: { lang: Lang }) {
  return <SiteShell lang={lang} path={privacyPath(lang)} page={Privacy} />
}
