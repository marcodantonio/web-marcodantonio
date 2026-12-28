import { RotateCcw } from '@/components/ui/icons'
import { useLanguage } from '@/contexts/language-context'

/** Shown when a page breaks. It has no 3D stage, because the stage can be the part that broke. */
export default function Crash({ reset }: { reset: () => void }) {
  const { t } = useLanguage()

  return (
    <main id="content" data-part="page" tabIndex={-1}>
      <h1 data-part="title">{t.crash.title}</h1>
      <p data-part="copy" data-size="large">
        {t.crash.sub}
      </p>
      <button type="button" data-part="action" onClick={reset}>
        {t.crash.retry}
        <RotateCcw aria-hidden="true" />
      </button>
    </main>
  )
}
