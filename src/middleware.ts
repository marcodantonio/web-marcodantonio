// Locale paths are explicit. The Worker owns root negotiation.
import { locale } from './i18n/locales'
import { finalizeHttp } from './middleware-http.server'

export const onRequest = finalizeHttp(locale)
