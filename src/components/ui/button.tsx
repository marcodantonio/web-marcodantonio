import type { ComponentProps } from 'react'
import { nativeButton } from './native-button'

/** Native form actions and optional pending state. */
export type ButtonProps = Omit<ComponentProps<'button'>, 'className' | 'style'> & {
  loading?: boolean
}

/** Preserve the accessible name and block native activation while a request is pending. */
export function Button({ loading, ...props }: ButtonProps) {
  const native = nativeButton({ ...props, loading })

  return <button data-part="action" {...props} {...native} />
}
