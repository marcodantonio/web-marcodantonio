import a11y from 'eslint-plugin-jsx-a11y'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import { version } from 'react'

/** Use the React, Hooks and accessibility presets together. */
export const reactRecommended = [
  react.configs.flat.recommended,
  react.configs.flat['jsx-runtime'],
  reactHooks.configs.flat.recommended,
  a11y.flatConfigs.recommended,
  // Automatic version detection calls an API removed in ESLint 10.
  { settings: { react: { version } } },
]
