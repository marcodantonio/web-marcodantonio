import type { Language } from '../i18n/locales.ts'
import { parseVisitData, type VisitData } from './visit-data.ts'
import { visitRules } from './visit-labels.ts'

export type Batch = VisitData<Language>

/** Normalize public labels before storage. The labels and their rules belong to the site. */
export const readBatch = (input: unknown): Batch | undefined => parseVisitData(input, visitRules)
