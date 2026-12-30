import { createThemePreference, themePreference, type ExplicitTheme } from './theme-preference'

type Choice = ReturnType<typeof themePreference>
type Store = ReturnType<typeof createThemePreference>
const selector =
  'select[data-theme-toggle],input[type="radio"][name="theme"],input[type="radio"][name="site-theme"],button[data-preference]'

/** One document subscription covers all controls, including dynamically replaced Astro fragments. */
export function bindThemeControls(store: Store, render?: (choice: Choice, theme: ExplicitTheme) => void) {
  const events = new AbortController()
  const { signal } = events
  const stop = store.bind((choice, palette) => {
    for (const control of document.querySelectorAll(selector)) {
      if (control instanceof HTMLSelectElement) {
        control.value = choice
        control.dispatchEvent(new Event('themechange'))
      } else if (control instanceof HTMLButtonElement) {
        control.setAttribute('aria-pressed', String(control.dataset['preference'] === choice))
      } else if (control instanceof HTMLInputElement) {
        control.checked = control.value === choice
      }
    }
    render?.(choice, palette)
  })
  document.addEventListener(
    'change',
    ({ target }) => {
      if ((target instanceof HTMLSelectElement || target instanceof HTMLInputElement) && target.matches(selector)) {
        store.set(themePreference(target.value))
      }
    },
    { signal }
  )
  document.addEventListener(
    'click',
    ({ target }) => {
      if (!(target instanceof Element)) return
      const button = target.closest<HTMLButtonElement>('button[data-preference]:enabled')
      if (button) store.set(themePreference(button.dataset['preference']))
    },
    { signal }
  )
  return () => {
    events.abort()
    stop()
  }
}

let active: (() => void) | undefined

/** Each document owns one subscription, including after a page is mounted again. */
export function mountTheme(render?: (choice: Choice, palette: ExplicitTheme) => void) {
  active?.()
  const store = createThemePreference()
  const stop = bindThemeControls(store, render)
  function dispose() {
    if (active !== dispose) return
    active = undefined
    stop()
  }
  active = dispose
  requestAnimationFrame(() => {
    if (active !== dispose) return
    requestAnimationFrame(() => {
      if (active === dispose) document.documentElement.dataset['live'] = ''
    })
  })
  return { store, dispose }
}
