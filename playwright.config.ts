import { defineConfig } from '@playwright/test'
import { browserProjects, playwrightBase } from './config/playwright-base.ts'
import { site } from './config/playwright-site.ts'

export default defineConfig({
  ...playwrightBase,
  ...site.options,
  projects: browserProjects(site),
})
