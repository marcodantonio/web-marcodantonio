import { type ComponentType, lazy, type ReactNode, Suspense, useEffect, useState } from 'react'
import Consent from '@/components/consent'
import CrashBoundary from '@/components/crash-boundary'
import Descent from '@/features/descent/descent'
import Footer from '@/components/footer'
import Header from '@/components/header'
import WebMCPTools from '@/components/webmcp-tools'
import LanguageProvider, { useLanguage } from '@/contexts/language-context'
import NavigationProvider, { useNavigation } from '@/contexts/navigation-context'
import ThemeContextProvider, { useTheme } from '@/contexts/theme-context'
import { useMotionSetting } from '@/hooks/use-motion-setting'
import type { Lang } from '@/i18n'
import { prefersReducedMotion } from '@/lib/motion'

const SmoothScroll = lazy(() => import('@/components/smooth-scroll'))
const ToastPortal = lazy(() => import('sonner').then(({ Toaster }) => ({ default: Toaster })))

type SiteShellProps = {
  lang: Lang
  /** Address of the page. The server does not know it while it writes the static files. */
  path: string
  /** False on a page that exists in one language. */
  translated?: boolean
  page: ComponentType
}

function CurrentPage() {
  const { Page } = useNavigation()

  return (
    <CrashBoundary>
      <Page />
    </CrashBoundary>
  )
}

/** Check the preference before React requests the scroll module, including on later changes. */
function ScrollWithMotion() {
  useMotionSetting()

  return prefersReducedMotion() ? null : <SmoothScroll />
}

/** Keep delivery feedback visible even when the visitor changes pages. */
function ContactToasts() {
  const { theme } = useTheme()
  const { t } = useLanguage()

  return (
    <ToastPortal
      theme={theme}
      containerAriaLabel={t.nav.contact}
      position="bottom-center"
      offset={16}
      gap={12}
      duration={4500}
      visibleToasts={20}
      expand
    />
  )
}

/** Tools that the page does not need for its first drawing. */
function Enhancements({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const start = () => setReady(true)

    // Safari has no idle callback.
    if (!('requestIdleCallback' in window)) {
      const timer = setTimeout(start, 1200)

      return () => clearTimeout(timer)
    }

    const idle = requestIdleCallback(start)

    return () => cancelIdleCallback(idle)
  }, [])

  return ready ? <Suspense>{children}</Suspense> : null
}

/** Everything around a page. It stays when the page changes. */
export default function SiteShell({ lang, path, translated = true, page }: SiteShellProps) {
  return (
    <NavigationProvider path={path} page={page}>
      <ThemeContextProvider>
        <LanguageProvider initialLang={lang}>
          <Enhancements>
            <ScrollWithMotion />
          </Enhancements>
          <Header translated={translated} />
          <CurrentPage />
          <Footer />
          <Descent />
          <Consent />
          <Enhancements>
            <WebMCPTools />
            <ContactToasts />
          </Enhancements>
        </LanguageProvider>
      </ThemeContextProvider>
    </NavigationProvider>
  )
}
