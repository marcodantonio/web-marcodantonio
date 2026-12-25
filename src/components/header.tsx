import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Menu, Monitor, Moon, Sun, X } from 'lucide-react'
import { motion, MotionConfig } from 'motion/react'
import type { Lang } from '@/i18n'
import { useLanguage } from '@/contexts/language-context'
import { useNavigation } from '@/contexts/navigation-context'
import { useTheme } from '@/contexts/theme-context'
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

export default function Header({ translated }: { translated: boolean }) {
  const { preference, setPreference } = useTheme()
  const { lang, setLang, t } = useLanguage()
  const [active, setActive] = useState<string | null>(null)
  const menuRef = useRef<HTMLElement>(null)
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
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 460, damping: 36 }}>
      <header data-part="site-header">
        <a data-part="skip" href="#content">
          {t.controls.skip}
        </a>
        <a href={`${home}#home`} data-part="mark" aria-label="Marco D'Antonio, home">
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
                {active === id && <motion.i layoutId="nav-mark" aria-hidden="true" />}
              </a>
            ))}
          </nav>
        )}
        {translated && (
          <fieldset data-part="switch">
            <legend>{t.controls.language}</legend>
            {LANGS.map(({ id, name }) => (
              <button key={id} type="button" aria-label={name} aria-pressed={lang === id} onClick={() => setLang(id)}>
                {lang === id && <motion.i layoutId="lang-mark" aria-hidden="true" />}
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
              {preference === id && <motion.i layoutId="theme-mark" aria-hidden="true" />}
              <Icon aria-hidden="true" />
            </button>
          ))}
        </fieldset>
        {!onMap && (
          <button type="button" data-part="menu-open" popoverTarget="menu" aria-label={t.controls.menu}>
            <Menu aria-hidden="true" />
          </button>
        )}
        <nav
          id="menu"
          ref={menuRef}
          data-part="menu"
          popover="auto"
          aria-label={t.controls.sections}
          data-lenis-prevent
        >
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
    </MotionConfig>
  )
}
