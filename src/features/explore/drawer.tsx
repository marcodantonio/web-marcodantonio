import type { ReactNode } from 'react'
import { X } from '@/components/ui/icons'
import { useLanguage } from '@/contexts/language-context'

type DrawerProps = { id: string; title: string; children: ReactNode }

/** A list or a help text that a button of the toolbar opens. On a phone it comes up from the lower edge. */
export default function Drawer({ id, title, children }: DrawerProps) {
  const { t } = useLanguage()

  return (
    <aside id={id} popover="auto" data-part="drawer" aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>{title}</h2>
        <button
          type="button"
          data-part="close"
          popoverTarget={id}
          popoverTargetAction="hide"
          aria-label={t.explore.close}
        >
          <X aria-hidden="true" />
        </button>
      </header>
      {children}
    </aside>
  )
}
