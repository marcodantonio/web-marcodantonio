import { webConfig } from './config/eslint-base.mjs'
import { astroProjects, astroRecommended } from './config/eslint-astro.mjs'
import globals from 'globals'

export default webConfig(
  { ignores: ['.claude', '.wrangler', 'public'], workerTests: ['tests/api.test.ts'] },
  ...astroRecommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  ...astroProjects(['src/**/*.ts'])
)
