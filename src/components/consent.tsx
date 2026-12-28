import { type Ref, useEffect, useMemo, useRef, useState } from 'react'
import type { Copy, Lang } from '@/i18n'
import { useLanguage } from '@/contexts/language-context'
import { type Choice, CONSENT_DELAY_MS, watchVisitConsent } from '@/lib/consent-state'
import { privacyPath } from '@/lib/locale'
import { forgetVisits, startVisits } from '@/lib/visits'

/** The footer opens the panel by this id. */
export const CONSENT_PANEL = 'consent'

/** A cookie of blocks: dough, crust, chocolate. */
const COOKIE = [' ccccc  ', 'cddddc  ', 'cdxdddcc', 'cddddxdc', 'cdddxddc', 'cxdddddc', 'ccddxdcc', ' cccccc ']
const COLORS: Record<string, string> = { c: '#b86f2c', d: '#e9a655', x: '#4a2412' }

/** Asks once if the site may count views and clicks. Nothing starts before a yes. */
export default function Consent() {
  const { lang, t } = useLanguage()
  const panelRef = useRef<HTMLElement>(null)
  const [choice, setChoice] = useState<Choice>()
  const visits = useMemo(
    () => watchVisitConsent((onConsentLost) => startVisits({ onConsentLost }), forgetVisits, setChoice),
    []
  )

  useEffect(() => {
    visits.ask(() => panelRef.current?.showPopover(), CONSENT_DELAY_MS)

    return visits.dispose
  }, [visits])

  const choose = (next: Choice) => {
    visits.choose(next)

    panelRef.current?.hidePopover()
  }

  return <ConsentPanel lang={lang} t={t} panelRef={panelRef} choice={choice} choose={choose} />
}

type PanelProps = {
  lang: Lang
  t: Copy
  panelRef?: Ref<HTMLElement>
  choice?: Choice | undefined
  choose?: (next: Choice) => void
  prefetch?: 'tap' | undefined
}

/** Astro renders the same panel at build time and binds its buttons without hydration. */
export function ConsentPanel({ lang, t, panelRef, choice, choose, prefetch }: PanelProps) {
  return (
    <aside ref={panelRef} id={CONSENT_PANEL} popover="manual" data-part="consent" aria-labelledby="consent-title">
      <span aria-hidden="true">cookie 0.98</span>
      <div>
        <svg viewBox="0 0 8 8" aria-hidden="true">
          {COOKIE.flatMap((row, y) =>
            Array.from(
              row,
              (mark, x) =>
                COLORS[mark] && (
                  <rect
                    key={`${x} ${y}`}
                    x={x + 0.04}
                    y={y + 0.04}
                    width="0.92"
                    height="0.92"
                    rx="0.14"
                    fill={COLORS[mark]}
                  />
                )
            )
          )}
        </svg>
        <h2 id="consent-title">{t.consent.title}</h2>
      </div>
      <p>
        {t.consent.text}{' '}
        <span data-choice-status data-yes={t.consent.now.yes} data-no={t.consent.now.no}>
          {choice && t.consent.now[choice]}
        </span>{' '}
        <a data-astro-prefetch={prefetch} href={privacyPath(lang)}>
          {t.privacy.title}
        </a>
      </p>
      <menu>
        <li>
          <button type="button" data-part="action" value="no" onClick={() => choose?.('no')}>
            {t.consent.no}
          </button>
        </li>
        <li>
          <button type="button" data-part="action" value="yes" onClick={() => choose?.('yes')}>
            {t.consent.yes}
          </button>
        </li>
      </menu>
    </aside>
  )
}
