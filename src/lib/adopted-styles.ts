/**
 * Share one constructed stylesheet per CSS source in the document.
 * Importing this module during server rendering never accesses the DOM.
 */
type ActiveSheet = {
  sheet: CSSStyleSheet
  users: number
}

/* Registry shared by simultaneous owners */
const sheets = new Map<string, ActiveSheet>()

/** Adopt external CSS until the last owner releases it. Each release is idempotent. */
export function adoptStyles(css: string) {
  if (typeof globalThis.CSSStyleSheet?.prototype.replaceSync !== 'function') {
    // Global server-rendered styles stay in place on older browsers.
    return () => undefined
  }

  let entry = sheets.get(css)

  if (!entry) {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(css)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    entry = { sheet, users: 0 }
    sheets.set(css, entry)
  }

  entry.users += 1

  /* A repeated cleanup must never consume another owner's reference. */
  let released = false

  return () => {
    if (released) {
      return
    }

    released = true
    entry.users -= 1

    if (entry.users === 0) {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((current) => current !== entry.sheet)
      sheets.delete(css)
    }
  }
}
