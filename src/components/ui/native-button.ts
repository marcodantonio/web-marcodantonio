type NativeButtonOptions = {
  type?: 'button' | 'submit' | 'reset' | null | undefined
  loading?: boolean | undefined
  disabled?: boolean | string | null | undefined
  'aria-busy'?: boolean | 'true' | 'false' | null | undefined
}

/** Preserve explicit form actions and keep an independently disabled control disabled after loading. */
export function nativeButton({ type, loading, disabled, 'aria-busy': busy }: NativeButtonOptions) {
  return {
    type: type ?? 'button',
    'data-native-button': '',
    'data-loading': loading || undefined,
    disabled: loading || (typeof disabled === 'string' ? true : (disabled ?? undefined)),
    'aria-busy': loading || (busy ?? undefined),
  } as const
}

/** Apply the same pending state to existing DOM controls for the lifetime of one exclusive action. */
export function pendingButtons(buttons: Iterable<HTMLButtonElement>) {
  const previous = Array.from(buttons, (button) => ({
    button,
    disabled: button.disabled,
    busy: button.getAttribute('aria-busy'),
    loading: button.getAttribute('data-loading'),
  }))
  const state = nativeButton({ loading: true })

  for (const { button } of previous) {
    button.disabled = Boolean(state.disabled)
    button.setAttribute('aria-busy', String(state['aria-busy']))
    button.setAttribute('data-loading', String(state['data-loading']))
  }

  return () => {
    for (const { button, disabled, busy, loading } of previous) {
      button.disabled = disabled
      restoreAttribute(button, 'aria-busy', busy)
      restoreAttribute(button, 'data-loading', loading)
    }
  }
}

function restoreAttribute(button: HTMLButtonElement, name: string, value: string | null) {
  if (value === null) {
    button.removeAttribute(name)
  } else {
    button.setAttribute(name, value)
  }
}
