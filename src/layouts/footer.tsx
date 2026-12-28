import { ArrowDown } from '@/components/ui/icons'
import { CONSENT_PANEL } from '@/components/consent'
import { useLanguage } from '@/contexts/language-context'
import { useNavigation } from '@/contexts/navigation-context'
import { explorePath, homePath, isExplore, privacyPath } from '@/lib/locale'

/** Show privacy and consent controls outside the full-screen map. */
export default function Footer() {
  const { lang, t } = useLanguage()
  const { path } = useNavigation()
  const atHome = path === homePath(lang)

  // The map fills the window. Its help has the same links.
  if (isExplore(path)) {
    return null
  }

  return (
    <footer data-part="site-footer">
      <p>
        &copy; {new Date().getFullYear()} Marco D&apos;Antonio<span>, Astro + Three.js</span>
      </p>
      {/* A pull on the lower edge of the page does the same. */}
      {atHome && (
        <a href={explorePath(lang)} data-part="drop">
          {t.explore.enter}
          <ArrowDown aria-hidden="true" />
        </a>
      )}
      <nav aria-label={t.privacy.title}>
        <a href={privacyPath(lang)}>{t.privacy.link}</a>
        <button type="button" popoverTarget={CONSENT_PANEL}>
          {t.consent.settings}
        </button>
      </nav>
    </footer>
  )
}
