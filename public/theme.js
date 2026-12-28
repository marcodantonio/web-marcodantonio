/**
 * FILE: theme.js
 * USAGE: Apply the first palette before hydration without writing a resolved system color.
 * SCOPE: Server-rendered, native CSS and resolved document themes.
 */
;(() => {
  const { dataset } = document.documentElement
  const mode = document.currentScript?.dataset.themeMode
  let theme

  /* Server palettes already reflect the request cookie. */
  if (mode === 'server') {
    theme = dataset.theme
  } else {
    try {
      theme = localStorage.getItem('theme')
    } catch {
      // A blocked read must not prevent the media query from running.
    }
  }

  if (theme !== 'light' && theme !== 'dark') {
    if (mode === 'native' || mode === 'server') {
      delete dataset.theme
      return
    }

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
