import { getTranslations, loadLanguage, locale, type Language } from '@/i18n'
import { rememberLanguage } from '@/i18n/preference'
import { switchedPath } from '@/lib/locale'
import { writeHistory } from '@/lib/browser-navigation'
import { decodeChange } from '@/lib/decode'
import { updateHead } from '@/lib/update-head'

/** Invalidate pending catalog loads on scene changes and keep unknown addresses unchanged. */
export function bindLanguage(
  language: () => Language,
  address: () => string,
  commit: (next: Language, path: string) => void
) {
  let pending = 0
  const links = Array.from(
    document.querySelectorAll<HTMLTemplateElement>('template[data-language-link]'),
    ({ dataset }) => ({ it: dataset.it ?? '', en: dataset.en ?? '' })
  )
  async function change(next: Language) {
    const request = ++pending
    const lang = language()
    const path = address()

    if (next === lang) {
      return
    }

    await loadLanguage(next)
      .then((bundle) => {
        if (request !== pending) {
          return
        }

        decodeChange(
          () => {
            if (request !== pending) {
              return
            }

            const destination = switchedPath(links, path, lang, next)

            if (destination) {
              writeHistory(destination + location.search + location.hash, 'replace')
            }

            document.documentElement.lang = next
            commit(next, destination ?? path)
            updateHead(destination ?? path, next)
            rememberLanguage(next, locale)
          },
          JSON.stringify(getTranslations(lang)),
          JSON.stringify(bundle)
        )
      })
      .catch(() => undefined)
  }

  return {
    change,
    cancel() {
      pending++
    },
  }
}
