/** Start synchronously, including inside user gestures. Discard overlapping calls without queuing a replay. */
export function exclusiveAction() {
  let pending = false

  return async (action: () => Promise<void>): Promise<void> => {
    if (pending) {
      return
    }

    pending = true

    try {
      await action()
    } finally {
      pending = false
    }
  }
}
