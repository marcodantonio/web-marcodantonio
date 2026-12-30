import { locale } from '../src/i18n/locales.ts'

/** One locale policy for the application and isolated Astro renders. */
export function astroI18n() {
  return {
    locales: [...locale.languages],
    defaultLocale: locale.fallback,
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false },
  }
}
