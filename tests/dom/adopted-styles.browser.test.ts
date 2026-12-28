/**
 * Exercise document stylesheet ownership with the same external CSS used by native notifications.
 */
import { expect, it, vi } from 'vitest'
import { adoptStyles } from '../../src/lib/adopted-styles'
import styles from '../../src/styles/toast-feedback.css?inline'

/* Overlapping owners */
it('shares a sheet until its last owner releases it and preserves unrelated sheets', () => {
  const initial = [...document.adoptedStyleSheets]
  const releaseFirst = adoptStyles(styles)
  const sheet = document.adoptedStyleSheets.at(-1)
  const releaseSecond = adoptStyles(styles)
  const other = new CSSStyleSheet()

  try {
    expect(document.adoptedStyleSheets).toHaveLength(initial.length + 1)
    expect(sheet?.cssRules.length).toBeGreaterThan(0)
    document.adoptedStyleSheets.push(other)

    releaseFirst()
    releaseFirst()
    expect(document.adoptedStyleSheets.at(-2)).toBe(sheet)

    releaseSecond()
    expect(document.adoptedStyleSheets).toHaveLength(initial.length + 1)
    expect(document.adoptedStyleSheets.at(-1)).toBe(other)
    expect(document.adoptedStyleSheets).not.toContain(sheet)
  } finally {
    releaseFirst()
    releaseSecond()
    document.adoptedStyleSheets = initial
  }
})

/* Sequential owners */
it('allows a new owner after the last release without reviving old references', () => {
  const initial = [...document.adoptedStyleSheets]
  const release = adoptStyles(styles)
  release()
  const releaseNext = adoptStyles(styles)

  try {
    release()
    expect(document.adoptedStyleSheets).toHaveLength(initial.length + 1)
    releaseNext()
    expect([...document.adoptedStyleSheets]).toEqual(initial)
  } finally {
    releaseNext()
    document.adoptedStyleSheets = initial
  }
})

/* Unsupported constructable sheets and server rendering */
it('keeps global styles intact when the document cannot parse a constructed sheet', () => {
  const initial = [...document.adoptedStyleSheets]

  try {
    for (const unsupported of [undefined, class {}]) {
      vi.stubGlobal('CSSStyleSheet', unsupported)
      const release = adoptStyles(styles)
      release()
      expect([...document.adoptedStyleSheets]).toEqual(initial)
    }
  } finally {
    vi.unstubAllGlobals()
  }
})
