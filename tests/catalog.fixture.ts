import type { Translations } from '../src/i18n'

/** Translated labels for the portfolio contact action. */
export const expected = { it: 'Invia messaggio', en: 'Send message' }
/** Catalog key for the contact action. */
export const sampleKey = 'contact.send'
/** Read the same label from typed translations. */
export const readSample = (copy: Translations) => copy.contact.send

/** Cache headers required on the public sitemap. */
export const sitemapHeaders = {}
