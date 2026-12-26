import astro from 'eslint-plugin-astro'

/** Check Astro templates for syntax and accessibility issues. */
export const astroRecommended = [astro.configs.recommended, astro.configs['flat/jsx-a11y-recommended']]
