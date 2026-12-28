/** Native SVG attributes include the React 19 ref. Size sets both dimensions unless overridden. */
import type { ComponentProps, ReactElement } from 'react'

export type IconProps = ComponentProps<'svg'> & {
  size?: number | string
  [name: `data-${string}`]: string | number | boolean | null | undefined
}

export type IconComponent = (props: IconProps) => ReactElement

/** Buttons name their own actions. Only expose an icon when the caller provides its own label. */
export function svgIcon(
  { size = 24, width = size, height = size, color = 'currentColor', children, ...props }: IconProps,
  drawing: ReactElement
) {
  const labeled = props['aria-label'] || props['aria-labelledby']

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={width}
      height={height}
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      role={labeled ? 'img' : undefined}
      aria-hidden={labeled ? undefined : true}
      {...props}
    >
      {children}
      {drawing}
    </svg>
  )
}
