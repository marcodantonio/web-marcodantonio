import { webConfig } from './config/eslint-base.mjs'
import { astroProjects, astroRecommended } from './config/eslint-astro.mjs'
import { reactRecommended } from './config/eslint-react.mjs'
import globals from 'globals'

export default webConfig(
  { ignores: ['.astro', '.claude', '.wrangler', 'public'], workerTests: ['tests/api.test.ts'] },
  ...astroRecommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: reactRecommended,
    rules: { 'react/prop-types': 'off' },
  },
  ...astroProjects(['src/**/*.{ts,tsx}'])
)
