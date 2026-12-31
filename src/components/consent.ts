import type { Choice } from '@/lib/consent-state'
import { privacyPath } from '@/lib/locale'
import { getTranslations, type Language } from '@/i18n'
import { bindConsentPopover } from '@/lib/consent-popover'

/** One tracker for the document, independent of scene and language. */
export function bindConsent(language: () => Language) {
  const panel = document.querySelector<HTMLElement>('[data-part="consent"]')!
  const status = panel.querySelector<HTMLElement>('[data-choice-status]')!
  let current: Choice | undefined
  const update = () => {
    const lang = language()
    const { consent, privacy } = getTranslations(lang)
    panel.querySelector('h2')!.textContent = consent.title
    panel.querySelector('p')!.firstChild!.textContent = consent.text + ' '
    const link = panel.querySelector('a')!
    link.href = privacyPath(lang)
    link.textContent = privacy.title
    status.dataset.yes = consent.now.yes
    status.dataset.no = consent.now.no
    status.textContent = current ? consent.now[current] : ''
    panel.querySelector('[value="yes"]')!.textContent = consent.yes
    panel.querySelector('[value="no"]')!.textContent = consent.no
  }

  const dispose = bindConsentPopover(panel, (next) => {
    current = next
    update()
  })

  update()

  return Object.assign(update, { dispose })
}
