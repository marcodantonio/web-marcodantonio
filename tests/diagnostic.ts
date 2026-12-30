/** Fail closed without echoing unexpected values into test output. */
export function matchesErrorLog(args: readonly unknown[], message: string, category?: string) {
  if (args.length !== 1 || typeof args[0] !== 'string') return false
  try {
    const event = JSON.parse(args[0])
    return (
      event.level === 'error' &&
      event.message === message &&
      event.category === category &&
      new Date(event.timestamp).toISOString() === event.timestamp &&
      Object.keys(event).length === (category === undefined ? 3 : 4)
    )
  } catch {
    return false
  }
}
