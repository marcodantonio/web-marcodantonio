import type { ComponentProps } from 'react'

type ButtonProps = Omit<ComponentProps<'button'>, 'className' | 'style'> & {
  loading?: boolean
}

/** Preserve the accessible name and block native activation while a request is pending. */
export function Button({ type = 'button', loading, disabled, 'aria-busy': busy, ...props }: ButtonProps) {
  return (
    <button
      data-part="action"
      data-native-button=""
      {...props}
      type={type}
      disabled={loading || disabled}
      aria-busy={loading || busy}
    />
  )
}
