export type ExplicitTheme = 'light' | 'dark'
export type ThemePreference = ExplicitTheme | 'system'

/** Local storage key for theme writes and cross-tab updates. */
export const THEME_KEY = 'theme'

/** Shared query for the browser's preferred color scheme. */
export const DARK_QUERY = '(prefers-color-scheme: dark)'

/** Only light and dark override the system color scheme. */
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

export function themePreference(value: unknown): ThemePreference {
  return explicitTheme(value) ?? 'system'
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
export function resolveTheme(preference: ExplicitTheme | 'system', dark: boolean): ExplicitTheme {
  return explicitTheme(preference) ?? (dark ? 'dark' : 'light')
}

export function documentTheme(): ExplicitTheme {
  return explicitTheme(document.documentElement.dataset['theme']) ?? resolveTheme('system', systemDark())
}

export function applyDocumentTheme(theme: ExplicitTheme) {
  const { dataset } = document.documentElement

  if (dataset['theme'] !== theme) {
    dataset['theme'] = theme
  }

  const meta = document.head?.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-light][data-dark]')
  const color = meta?.dataset[theme]

  if (meta && color && meta.content !== color) {
    meta.content = color
  }
}

/** Refresh storage preferences when a tab becomes active or returns from history. */
export function watchThemeRestore(refresh: (event?: Event) => void) {
  function restore(event: PageTransitionEvent) {
    if (event.persisted) {
      refresh()
    }
  }

  function visible() {
    if (document.visibilityState === 'visible') {
      refresh()
    }
  }

  document.addEventListener('astro:page-load', refresh)
  window.addEventListener('pageshow', restore)
  window.addEventListener('focus', refresh)
  document.addEventListener('visibilitychange', visible)

  return () => {
    document.removeEventListener('astro:page-load', refresh)
    window.removeEventListener('pageshow', restore)
    window.removeEventListener('focus', refresh)
    document.removeEventListener('visibilitychange', visible)
  }
}

/** A page owns its choice. Only user changes write storage, even with multiple subscribers. */
export function createThemePreference() {
  const mode = 'system'
  type Preference = ExplicitTheme | typeof mode
  const listeners = new Set<() => void>()
  let current: Preference | undefined
  let temporary = false
  let stopStorage: () => void
  let stopRestore: () => void

  function read() {
    return themePreference(preferenceStorage.get(THEME_KEY))
  }

  function publish(next: Preference) {
    current = next

    for (const listener of listeners) listener()
  }

  function reconcile(event?: Event) {
    const swapped = event?.type === 'astro:page-load'

    if (temporary) {
      if (swapped && current !== undefined) {
        publish(current)
      }

      return
    }

    // A missed storage event can leave a background tab on the previous palette.
    let stored: string | null

    try {
      stored = localStorage.getItem(THEME_KEY)
    } catch {
      // Reapply an in-memory selection after a document swap even when storage is blocked.
      if (swapped && current !== undefined) {
        publish(current)
      }

      return
    }

    const next = themePreference(stored)

    if (next !== current || swapped) {
      publish(next)
    }
  }

  function subscribe(listener: () => void) {
    if (listeners.size === 0) {
      stopStorage = watchStoredTheme((next) => {
        temporary = false
        publish(next ?? mode)
      })
      stopRestore = watchThemeRestore(reconcile)

      if (!temporary) {
        current = read()
      }
    }

    listeners.add(listener)

    return () => {
      if (listeners.delete(listener) && listeners.size === 0) {
        stopStorage()
        stopRestore()

        if (!temporary) {
          current = undefined
        }
      }
    }
  }

  const getSnapshot = () => current ?? read()

  function set(next: Preference) {
    temporary = !preferenceStorage.set(THEME_KEY, next)
    publish(next)
  }

  /** One source of truth for first paint, navigation, explicit choices and system changes. */
  function bind(render: (choice: Preference, palette: ExplicitTheme) => void) {
    let last: ExplicitTheme | undefined
    function sync() {
      const choice = getSnapshot()
      const palette = resolveTheme(choice, systemDark())
      if (last !== palette || document.documentElement.dataset['theme'] !== palette) {
        applyDocumentTheme(palette)
        last = palette
      }
      render(choice, palette)
    }
    const stop = subscribe(sync)
    const stopSystem = watchSystemTheme(sync)
    document.addEventListener('astro:after-swap', sync)
    sync()

    return () => {
      stop()
      stopSystem()
      document.removeEventListener('astro:after-swap', sync)
    }
  }

  return { getSnapshot, subscribe, set, bind }
}
