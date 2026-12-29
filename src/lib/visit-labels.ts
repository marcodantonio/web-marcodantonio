import { enLabels } from '../i18n/control-labels.ts'
import { locale } from '../i18n/locales.ts'
import { getCvDownloadPath } from './cv.ts'
import { explorePath, homePath, missingPath, privacyPath } from './locale.ts'

const paths = [homePath, privacyPath, explorePath].flatMap((path) => [path('it'), path('en')])

/** Public routes that can appear in an opening event. */
export const pages = new Set([...paths, missingPath('it'), missingPath('en')])
/** Only published destinations and the two CV files qualify as internal links. */
export const pathsAndDownloads = new Set([...paths, getCvDownloadPath('it'), getCvDownloadPath('en')])
/** Only these public profile links can be stored or displayed from historical clicks. */
export const externalTargets = ['https://linkedin.com/in/marcodantonio00', 'https://github.com/marcodantonio']
/** Chapter and project names accepted for click locations. */
export const places = new Set([
  'home',
  ...Object.keys(enLabels.nav).map((id) => (id === 'experience' ? 'path' : id)),
  ...enLabels.projects.map((short) => `projects: ${short}`),
])
/** Historical views can identify a route or a section. */
export const views = new Set([...pages, ...places])

/** Public anchors in the order used by the standalone report. */
export const anchors = ['content', 'home', 'about', 'projects', 'experience', 'skills', 'ask', 'contact']

/** New batches use language. The report still reads the historical lang column. */
export const visitLocale = { languageKey: 'language', languages: locale.languages } as const
