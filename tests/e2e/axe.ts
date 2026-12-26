import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

type AuditOptions = { include?: readonly string[]; targetSize?: boolean }

/** Scan the whole page or the selected regions, keeping all default Axe rules. */
export async function expectAccessible(page: Page, { include = [], targetSize = false }: AuditOptions = {}) {
  const audit = new AxeBuilder({ page })

  for (const selector of include) {
    audit.include(selector)
  }

  if (targetSize) {
    audit.options({ rules: { 'target-size': { enabled: true } } })
  }

  const results = await audit.analyze()
  expect(results.violations).toEqual([])
}
