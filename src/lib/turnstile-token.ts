/** Keep the widget and Siteverify boundary on the same token contract. */
export function normalizeTurnstileToken(value: unknown): string | undefined {
  const token = typeof value === 'string' ? value.trim() : ''

  return token && token.length <= 2048 ? token : undefined
}
