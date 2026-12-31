import type { Language } from '@/i18n'
import type { ThemePreference } from '@/lib/theme-preference'

/** Chapter order in desktop and mobile navigation. */
export const SECTIONS = ['about', 'projects', 'experience', 'skills', 'ask', 'contact'] as const
/** Language names in their own language. */
export const LANGS: { id: Language; name: string }[] = [
  { id: 'it', name: 'Italiano' },
  { id: 'en', name: 'English' },
]
/** Preference order shared by both headers. */
export const THEMES: ThemePreference[] = ['system', 'light', 'dark']
