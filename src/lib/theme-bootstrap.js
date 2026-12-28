/**
 * Classic script for the first paint. Native mode leaves automatic colors to CSS.
 * The application subscribes after parsing and never stores a resolved system color.
 */
;(() => {
  const { dataset } = document.documentElement
  let theme

  try {
    theme = localStorage.getItem('theme')
  } catch {
    // A blocked read must not prevent the media query from running.
  }

  if (theme !== 'light' && theme !== 'dark') {
    if (document.currentScript?.dataset.themeMode === 'native') {
      delete dataset.theme
      return
    }

    try {
      theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    } catch {
      theme = 'light'
    }
  }

  dataset.theme = theme
  const meta = document.head?.querySelector('meta[name="theme-color"][data-light][data-dark]')

  if (meta) {
    meta.content = meta.dataset[theme]
  }
})()
