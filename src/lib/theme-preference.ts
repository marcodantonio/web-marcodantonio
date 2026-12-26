/** Shared query for the browser's preferred color scheme. */
export const DARK_QUERY = '(prefers-color-scheme: dark)'

/** Leave the fallback (cookie default, auto or system) to the caller. */
export function explicitTheme(value: unknown) {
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

  if (media && typeof media.addEventListener !== 'function') {
    media.addListener?.(onChange)

    return () => media.removeListener?.(onChange)
  }

  media?.addEventListener('change', onChange)

  return () => media?.removeEventListener('change', onChange)
}

/** Follow local theme writes and clears from other tabs without writing back. */
export function watchStoredTheme(onChange: (theme: 'light' | 'dark' | null) => void) {
  let storage: Storage

  try {
    storage = window.localStorage
  } catch {
    return () => undefined
  }

  function onStorage(event: StorageEvent) {
    if (event.key !== 'theme' && event.key !== null) {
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
