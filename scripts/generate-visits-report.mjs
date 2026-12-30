import { writeFile } from 'node:fs/promises'
import { renderVisitSql } from './visits-report-core.mjs'
import { dimensions } from './visits-report-dimensions.mjs'

/** Render only the local SQL artifact. No D1 connection or test runner is involved. */
await writeFile(new URL('./visits-report.sql', import.meta.url), renderVisitSql(dimensions))
