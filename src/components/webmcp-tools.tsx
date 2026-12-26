import { useEffect } from 'react'
import { useLanguage } from '@/contexts/language-context'
import { useNavigation } from '@/contexts/navigation-context'
import { isLang, type Lang } from '@/i18n'
import { siteProfile } from '@/site'
import { homePath } from '@/lib/locale'
import { type ModelContextTool, registerModelTools } from '@/lib/model-context'
import { prefersReducedMotion } from '@/lib/motion'

async function scrollToSection({ section }: { section?: string }) {
  const target = section === 'top' ? null : document.getElementById(section ?? '')
  const behavior = prefersReducedMotion() ? 'instant' : 'smooth'

  if (!target) {
    window.scrollTo({ top: 0, behavior })

    return 'Scrolled to the top of the page.'
  }

  target.scrollIntoView({ behavior, block: 'start' })

  return `Scrolled to section: ${section}.`
}

function homeTools(lang: Lang): ModelContextTool[] {
  const annotations = { readOnlyHint: false, untrustedContentHint: false }

  return [
    {
      name: 'scroll_to_section',
      description: 'Scroll the portfolio to a named section.',
      inputSchema: {
        type: 'object',
        properties: {
          section: {
            type: 'string',
            enum: ['top', 'about', 'skills', 'projects', 'experience', 'ask', 'contact'],
          },
        },
        required: ['section'],
      },
      execute: scrollToSection,
      annotations,
    },
    {
      name: 'focus_contact_form',
      description: 'Jump to the contact section and focus the email field.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      execute: async () => {
        const section = document.getElementById('contact')
        section?.scrollIntoView({ behavior: prefersReducedMotion() ? 'instant' : 'smooth', block: 'start' })
        const input = document.querySelector<HTMLInputElement>('input[name="senderEmail"]')
        input?.focus()

        return 'Focused the contact email field.'
      },
      annotations,
    },
    {
      name: 'download_cv',
      description: 'Open the localized CV PDF for the current locale or a chosen locale.',
      inputSchema: {
        type: 'object',
        properties: {
          lang: {
            type: 'string',
            enum: ['it', 'en'],
          },
        },
      },
      execute: async ({ lang: requestedLang }) => {
        const targetLang = isLang(requestedLang) ? requestedLang : lang
        window.open(`/cv/${targetLang}`, '_blank', 'noopener,noreferrer')

        return `Opened the ${targetLang.toUpperCase()} CV download.`
      },
      annotations,
    },
    {
      name: 'copy_email',
      description: "Copy Marco's public email address to the clipboard.",
      inputSchema: {
        type: 'object',
        properties: {},
      },
      execute: async () => {
        await navigator.clipboard.writeText(siteProfile.email)

        return `Copied ${siteProfile.email}.`
      },
      annotations,
    },
  ]
}

/** The shell stays mounted when the map replaces the home page. */
export default function WebMCPTools() {
  const { lang } = useLanguage()
  const { path } = useNavigation()

  useEffect(() => {
    if (path !== homePath(lang)) {
      return
    }

    return registerModelTools(() => homeTools(lang))
  }, [lang, path])

  return null
}
