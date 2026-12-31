import { requireControl } from '@/lib/required-control'
import { flip, spring } from '@/lib/flip'
import { SECTIONS } from '@/lib/header-options'
import { homePath, explorePath, privacyPath } from '@/lib/locale'
import { getTranslations, locale, type Language } from '@/i18n'
import { themePreference, type ThemePreference } from '@/lib/theme-preference'
const timing = spring(460, 36, 500)
function marker() {
  const mark = document.createElement('i')
  mark.setAttribute('aria-hidden', 'true')
  let cancel: (() => void) | undefined

  return (target?: Element) => {
    if (mark.parentNode === target) {
      return
    }

    const from = mark.getBoundingClientRect()
    cancel?.()
    mark.remove()

    if (!target) {
      return
    }

    target.prepend(mark)
    const to = mark.getBoundingClientRect()

    if (from.width && to.width) {
      const dx = from.left - to.left + (from.width - to.width) / 2
      cancel = flip(mark, 'translateX(' + dx + 'px) scaleX(' + from.width / to.width + ')', timing)
    }
  }
}

/** Animate the active chapter, language and preference independently. */
export function bindHeader(change: (lang: Language) => void, signal: AbortSignal) {
  const header = requireControl(document, '[data-part="site-header"]')
  const menu = requireControl(header, '#menu')
  const nav = header.querySelector('nav:not(#menu)')
  const chapter = marker(),
    language = marker(),
    theme = marker()
  header.querySelectorAll('fieldset i').forEach((i) => i.remove())
  const languages = header.querySelectorAll<HTMLButtonElement>('button[lang]')
  const themes = header.querySelectorAll<HTMLButtonElement>('button[data-preference]')

  for (const button of languages) {
    button.addEventListener(
      'click',
      () => {
        if (locale.isLocale(button.lang)) {
          change(button.lang)
        }
      },
      { signal }
    )
  }

  menu.addEventListener(
    'click',
    (event) => {
      if ((event.target as Element).closest('a')) {
        menu.hidePopover()
      }
    },
    { signal }
  )
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) {
          continue
        }

        for (const a of header.querySelectorAll<HTMLAnchorElement>('nav a')) {
          if (a.hash === '#' + entry.target.id) {
            a.setAttribute('aria-current', 'true')
          } else {
            a.removeAttribute('aria-current')
          }
        }

        chapter(nav?.querySelector('[aria-current]') ?? undefined)
      }
    },
    { rootMargin: '-50% 0px -49% 0px' }
  )

  for (const id of ['home', ...SECTIONS]) {
    const section = document.getElementById(id)

    if (section) {
      observer.observe(section)
    }
  }

  signal.addEventListener('abort', () => observer.disconnect(), { once: true })

  return (lang: Language, preference: ThemePreference) => {
    const t = getTranslations(lang),
      home = homePath(lang)
    header.querySelector('[data-part="skip"]')!.textContent = t.controls.skip
    header.querySelector('a[data-part="mark"]')!.setAttribute('href', home + '#home')
    const back = header.querySelector<HTMLAnchorElement>('[data-part="back"]')

    if (back) {
      back.href = home + '#contact'
      back.querySelector('span')!.textContent = t.explore.up
    }

    for (const list of header.querySelectorAll('nav')) {
      list.setAttribute('aria-label', t.controls.sections)
      list.querySelectorAll('a').forEach((a, i) => {
        const id = SECTIONS[i]!
        a.href = home + '#' + id
        const text = Array.from(a.childNodes).find((node) => node.nodeType === Node.TEXT_NODE)

        if (text) {
          text.textContent = t.nav[id]
        }
      })
    }

    header.querySelector('[data-part="menu-open"]')?.setAttribute('aria-label', t.controls.menu)
    menu.querySelector('button')!.setAttribute('aria-label', t.controls.close)
    const legends = header.querySelectorAll('legend')
    legends[0]!.textContent = t.controls.language
    legends[1]!.textContent = t.controls.theme

    for (const button of languages) {
      button.setAttribute('aria-pressed', String(button.lang === lang))

      if (button.lang === lang) {
        language(button)
      }
    }

    for (const button of themes) {
      const id = themePreference(button.dataset.preference)
      button.title = t.controls.themes[id]
      button.setAttribute('aria-label', button.title)
      button.setAttribute('aria-pressed', String(id === preference))

      if (id === preference) {
        theme(button)
      }
    }

    const footer = document.querySelector('[data-part="site-footer"]')

    if (!footer) {
      return
    }

    const drop = footer.querySelector<HTMLAnchorElement>('[data-part="drop"]')

    if (drop) {
      drop.href = explorePath(lang)
      drop.firstChild!.textContent = t.explore.enter
    }

    footer.querySelector('nav')!.setAttribute('aria-label', t.privacy.title)
    const privacy = footer.querySelector('nav a')!
    privacy.setAttribute('href', privacyPath(lang))
    privacy.textContent = t.privacy.link
    footer.querySelector('button')!.textContent = t.consent.settings
  }
}
