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
