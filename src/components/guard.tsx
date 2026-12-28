/** Lazy Turnstile check for the chat and the contact form. */
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { useTheme } from '@/contexts/theme-context'
import { createTurnstile, type TurnstileAction } from '@/lib/turnstile'

export type GuardHandle = {
  /** Loads the check early, for example when a form gets focus. */
  prepare(): void
  /** Resolves with a fresh token. Rejects when the check fails or takes too long. */
  getToken(): Promise<string>
}

/** A change of theme replaces the widget and releases the previous one. */
export default function Guard({ id, action, ref }: { id: string; action: TurnstileAction; ref: Ref<GuardHandle> }) {
  const { theme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const widget = useMemo(() => createTurnstile(theme, action), [theme, action])

  useEffect(() => {
    if (!mounted || !container.current) {
      return
    }

    return widget.mount(container.current)
  }, [mounted, widget])

  useImperativeHandle(
    ref,
    () => ({
      prepare: () => setMounted(true),
      getToken() {
        setMounted(true)

        return widget.getToken()
      },
    }),
    [widget]
  )

  return mounted ? <div id={id} ref={container} data-part="guard" /> : null
}
