import { useImperativeHandle, useRef, useState, type Ref } from 'react'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { turnstileSiteKey } from '@/site'
import { useTheme } from '@/contexts/theme-context'

export type GuardHandle = {
  /** Loads the check early, for example when a form gets focus. */
  prepare(): void
  /** Resolves with a fresh token. Rejects when the check fails or takes too long. */
  getToken(): Promise<string>
}

const LOAD_LIMIT = 15_000
const ANSWER_LIMIT = 30_000

/** Invisible anti-bot check. It costs nothing until its first use. */
export default function Guard({ id, ref }: { id: string; ref: Ref<GuardHandle> }) {
  const { theme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const widget = useRef<TurnstileInstance>(null)
  const ready = useRef(false)
  const fail = useRef<((reason: Error) => void) | null>(null)

  useImperativeHandle(
    ref,
    () => ({
      prepare: () => setMounted(true),
      async getToken() {
        setMounted(true)
        const start = performance.now()

        // The widget ignores execute() until its script has rendered it.
        while (!ready.current || !widget.current) {
          if (performance.now() - start > LOAD_LIMIT) {
            throw new Error('The check did not load')
          }

          await new Promise((resolve) => setTimeout(resolve, 50))
        }

        const failed = new Promise<never>((_, reject) => {
          fail.current = reject
        })

        widget.current.reset()
        widget.current.execute()

        return Promise.race([widget.current.getResponsePromise(ANSWER_LIMIT, 150), failed])
      },
    }),
    []
  )

  if (!mounted) {
    return null
  }

  return (
    <Turnstile
      id={id}
      ref={widget}
      siteKey={turnstileSiteKey}
      options={{ theme, size: 'invisible', execution: 'execute', appearance: 'execute' }}
      onWidgetLoad={() => {
        ready.current = true
      }}
      onError={(code) => fail.current?.(new Error(`The check failed: ${code}`))}
    />
  )
}
