/**
 * FILE: theme.js
 * USAGE: Apply the first palette before hydration without writing a resolved system color.
 * SCOPE: Resolve the document palette before first paint.
 */
;(() => {
  const { dataset } = document.documentElement
  let theme
  try {
    theme = localStorage.getItem('theme')
  } catch {
    // The device preference is still available in restricted browsing contexts.
  }

  if (theme !== 'light' && theme !== 'dark') {
    try {
      theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    } catch {
      theme = 'light'
    }
  }

  /* Only pages with palette-specific browser colors opt in. */
  dataset.theme = theme
  const meta = document.head?.querySelector('meta[name="theme-color"][data-light][data-dark]')
  const color = meta?.dataset[theme]

  if (meta && color && meta.content !== color) {
    meta.content = color
  }
})()
