import type { Language } from '@/i18n'

const CV_SOURCE_URLS: Record<Language, string> = {
  it: 'https://raw.githubusercontent.com/marcodantonio/curriculum/main/dist/single-column/cv-it.pdf',
  en: 'https://raw.githubusercontent.com/marcodantonio/curriculum/main/dist/single-column/cv-en.pdf',
}

const CV_DOWNLOAD_FILENAMES: Record<Language, string> = {
  it: 'Marco-DAntonio-CV-it.pdf',
  en: 'Marco-DAntonio-CV-en.pdf',
}

export function getCvSourceUrl(lang: Language) {
  return CV_SOURCE_URLS[lang]
}

export function getCvDownloadPath(lang: Language) {
  return `/cv/${lang}`
}

export function getCvDownloadFilename(lang: Language) {
  return CV_DOWNLOAD_FILENAMES[lang]
}
