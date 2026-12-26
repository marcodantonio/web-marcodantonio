import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, Menu, Monitor, Moon, Sun, X } from 'lucide-react'
import type { Lang } from '@/i18n'
import { useLanguage } from '@/contexts/language-context'
import { useNavigation } from '@/contexts/navigation-context'
import { useTheme } from '@/contexts/theme-context'
import { flip, spring } from '@/lib/flip'
import { homePath, isExplore } from '@/lib/locale'
import type { ThemePreference } from '@/lib/theme'

const SECTIONS = ['about', 'projects', 'experience', 'skills', 'ask', 'contact'] as const
const LANGS: { id: Lang; name: string }[] = [
  { id: 'it', name: 'Italiano' },
  { id: 'en', name: 'English' },
]
const THEMES: { id: ThemePreference; Icon: typeof Sun }[] = [
  { id: 'auto', Icon: Monitor },
  { id: 'light', Icon: Sun },
  { id: 'dark', Icon: Moon },
]

const MARKER = spring(460, 36, 500)

/** Capture the visible position on ref detachment so a rapid switch can resume mid-flight. */
function useMarker() {
  const previous = useRef<DOMRect>(null)

  // A chapter without a mark (home or the map) ends the trip.
  useLayoutEffect(() => {
    previous.current = null
  })

  return useCallback((node: HTMLElement | null) => {
    if (!node) {
      return
    }

    const from = previous.current
    const to = node.getBoundingClientRect()
    let cancel: (() => void) | undefined

    if (from?.width && to.width) {
      const x = from.left - to.left + (from.width - to.width) / 2
      cancel = flip(node, `translateX(${x}px) scaleX(${from.width / to.width})`, MARKER)
    }

    return () => {
      previous.current = node.getBoundingClientRect()
      cancel?.()
    }
  }, [])
}

/** Shows the chapter links or the way back from the map, plus language and theme controls. */
export default function Header({ translated }: { translated: boolean }) {
  const { preference, setPreference } = useTheme()
  const { lang, setLang, t } = useLanguage()
  const [active, setActive] = useState<string | null>(null)
  const menuRef = useRef<HTMLElement>(null)
  const chapterMark = useMarker()
  const languageMark = useMarker()
  const themeMark = useMarker()
  const home = homePath(lang)
  const { path } = useNavigation()
  const onMap = isExplore(path)

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive(entry.target.id)
          }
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

    return () => {
      observer.disconnect()
      setActive(null)
    }
  }, [path])

  return (
    <header data-part="site-header">
      <a data-part="skip" href="#content">
        {t.controls.skip}
      </a>
      <a href={`${home}#home`} data-part="mark" aria-label="MD, Marco D'Antonio, home">
        MD
      </a>
      {/* On the map the chapters have the names of the places, so only the way back stays. */}
      {onMap ? (
        <a href={`${home}#contact`} data-part="back">
          <ArrowUp aria-hidden="true" />
          <span>{t.explore.up}</span>
        </a>
      ) : (
        <nav aria-label={t.controls.sections}>
          {SECTIONS.map((id) => (
            <a key={id} href={`${home}#${id}`} aria-current={active === id ? 'true' : undefined}>
              {t.nav[id]}
              {active === id && <i ref={chapterMark} aria-hidden="true" />}
            </a>
          ))}
        </nav>
      )}
      {translated && (
        <fieldset data-part="switch">
          <legend>{t.controls.language}</legend>
          {LANGS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              lang={id}
              aria-label={`${id.toUpperCase()}, ${name}`}
              aria-pressed={lang === id}
              onClick={() => setLang(id)}
            >
              {lang === id && <i ref={languageMark} aria-hidden="true" />}
              <span>{id.toUpperCase()}</span>
            </button>
          ))}
        </fieldset>
      )}
      <fieldset data-part="switch">
        <legend>{t.controls.theme}</legend>
        {THEMES.map(({ id, Icon }) => (
          <button
            key={id}
            type="button"
            aria-label={t.controls.themes[id]}
            title={t.controls.themes[id]}
            aria-pressed={preference === id}
            onClick={() => setPreference(id)}
          >
            {preference === id && <i ref={themeMark} aria-hidden="true" />}
            <Icon aria-hidden="true" />
          </button>
        ))}
      </fieldset>
      {!onMap && (
        <button type="button" data-part="menu-open" popoverTarget="menu" aria-label={t.controls.menu}>
          <Menu aria-hidden="true" />
        </button>
      )}
      <nav id="menu" ref={menuRef} data-part="menu" popover="auto" aria-label={t.controls.sections} data-lenis-prevent>
        <button type="button" popoverTarget="menu" popoverTargetAction="hide" aria-label={t.controls.close}>
          <X aria-hidden="true" />
        </button>
        <ul>
          {SECTIONS.map((id) => (
            <li key={id}>
              <a
                href={`${home}#${id}`}
                aria-current={active === id ? 'true' : undefined}
                onClick={() => menuRef.current?.hidePopover()}
              >
                {t.nav[id]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
