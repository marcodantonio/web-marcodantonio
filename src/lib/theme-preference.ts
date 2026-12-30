export type ExplicitTheme = 'light' | 'dark'

/** Local storage key for theme writes and cross-tab updates. */
export const THEME_KEY = 'theme'

/** Shared query for the browser's preferred color scheme. */
export const DARK_QUERY = '(prefers-color-scheme: dark)'

/** Leave the fallback (cookie default, auto or system) to the caller. */
export function explicitTheme(value: unknown): ExplicitTheme | null {
  return value === 'light' || value === 'dark' ? value : null
}

/** Storage access can throw even before the first read or write. */
export const preferenceStorage = {
  get(key: string) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value)

      return true
    } catch {
      return false
    }
  },
}

/** Keep the site-specific default when the input has no explicit color. */
export function themeWithDefault<Fallback extends ExplicitTheme | 'auto' | 'system'>(
  value: unknown,
  fallback: Fallback
): ExplicitTheme | Fallback {
  return explicitTheme(value) ?? fallback
}

function systemQuery() {
  try {
    return window.matchMedia(DARK_QUERY)
  } catch {
    return null
  }
}

/** Fall back to light when the system has no readable preference. */
export function systemDark() {
  return systemQuery()?.matches ?? false
}

/** Observe the same media query until the caller unsubscribes. */
export function watchSystemTheme(onChange: () => void) {
  const media = systemQuery()

  if (!media?.addEventListener || !media.removeEventListener) {
    return () => undefined
  }

  media.addEventListener('change', onChange)

  return () => media.removeEventListener('change', onChange)
}

/** Follow local theme writes and clears from other tabs without writing back. */
export function watchStoredTheme(onChange: (theme: ExplicitTheme | null) => void) {
  let storage: Storage

  try {
    storage = window.localStorage
  } catch {
    return () => undefined
  }

  function onStorage(event: StorageEvent) {
    if (event.key !== THEME_KEY && event.key !== null) {
      return
    }

    if (event.storageArea !== null && event.storageArea !== storage) {
      return
    }

    onChange(explicitTheme(event.newValue))
  }

  window.addEventListener('storage', onStorage)

  return () => window.removeEventListener('storage', onStorage)
}

/** Resolve automatic preferences without persisting the current system color. */
export function resolveTheme(preference: ExplicitTheme | 'auto' | 'system', dark: boolean): ExplicitTheme {
  return explicitTheme(preference) ?? (dark ? 'dark' : 'light')
}

/** Native color-scheme can resolve a palette even without an explicit document preference. */
export function documentTheme(mode: 'attribute' | 'native' = 'attribute'): ExplicitTheme {
  const root = document.documentElement
  const selected = explicitTheme(root.dataset['theme'])

  if (mode === 'attribute') {
    return selected ?? 'light'
  }

  return explicitTheme(getComputedStyle(root).colorScheme) ?? selected ?? resolveTheme('system', systemDark())
}

/** A missing attribute lets CSS follow the system. Only opt-in browser chrome follows the palette. */
export function applyDocumentTheme(theme: ExplicitTheme | null) {
  const { dataset } = document.documentElement

  if (theme === null) {
    delete dataset['theme']
    return
  }

  if (dataset['theme'] !== theme) {
    dataset['theme'] = theme
  }

  const meta = document.head?.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-light][data-dark]')
  const color = meta?.dataset[theme]

  if (meta && color && meta.content !== color) {
    meta.content = color
  }
}

/** A page owns its choice. Only user changes write storage, even with multiple subscribers. */
export function createThemePreference<Mode extends 'auto' | 'system'>(mode: Mode) {
  type Preference = ExplicitTheme | Mode
  const listeners = new Set<() => void>()
  let current: Preference | undefined
  let temporary = false
  let stopStorage: () => void

  function read() {
    return themeWithDefault(preferenceStorage.get(THEME_KEY), mode)
  }

  function publish(next: Preference) {
    current = next

    for (const listener of listeners) listener()
  }

  function reconcile() {
    if (temporary) {
      return
    }

    // A missed storage event can leave a background tab on the previous palette.
    let stored: string | null

    try {
      stored = localStorage.getItem(THEME_KEY)
    } catch {
      // An inaccessible preference is not a request to return to system mode.
      return
    }

    const next = themeWithDefault(stored, mode)

    if (next !== current) {
      publish(next)
    }
  }

  function restore(event: PageTransitionEvent) {
    if (event.persisted) {
      reconcile()
    }
  }

  function subscribe(listener: () => void) {
    if (listeners.size === 0) {
      stopStorage = watchStoredTheme((next) => {
        temporary = false
        publish(next ?? mode)
      })
      window.addEventListener('pageshow', restore)
      window.addEventListener('focus', reconcile)

      if (!temporary) {
        current = read()
      }
    }

    listeners.add(listener)

    return () => {
      if (listeners.delete(listener) && listeners.size === 0) {
        stopStorage()
        window.removeEventListener('pageshow', restore)
        window.removeEventListener('focus', reconcile)

        if (!temporary) {
          current = undefined
        }
      }
    }
  }

  function set(next: Preference) {
    temporary = !preferenceStorage.set(THEME_KEY, next)
    publish(next)
  }

  return { getSnapshot: () => current ?? read(), subscribe, set }
}
