import { CONSENT_PANEL } from '@/components/consent'
import Drawer from '@/components/explore/drawer'
import { useLanguage } from '@/context/language-context'
import { privacyPath } from '@/lib/locale'

export const HELP = 'explore-help'

/** The keys, the touch and the goal of the game. The map has no footer, so the links of the footer are here. */
export default function Help() {
  const { lang, t } = useLanguage()
  const { title, keys, touch, goals } = t.explore.help

  return (
    <Drawer id={HELP} title={title}>
      <dl>
        {keys.map(([key, does]) => (
          <div key={key}>
            <dt>
              <kbd>{key}</kbd>
            </dt>
            <dd>{does}</dd>
          </div>
        ))}
      </dl>
      <p data-for="touch">{touch}</p>
      <p>{goals}</p>
      <footer>
        <a href={privacyPath(lang)}>{t.privacy.link}</a>
        {/* One panel at a time */}
        <button
          type="button"
          popoverTarget={CONSENT_PANEL}
          onClick={() => document.getElementById(HELP)?.hidePopover()}
        >
          {t.consent.settings}
        </button>
      </footer>
    </Drawer>
  )
}
