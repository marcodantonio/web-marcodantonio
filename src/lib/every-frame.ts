/** Run before each paint with the time in seconds and the milliseconds since the last frame. Returns what stops it. */
export function everyFrame(run: (time: number, elapsed: number) => void): () => void {
  let last = performance.now()
  let frame = requestAnimationFrame(function next() {
    // Schedule first, so that `run` can stop the loop.
    frame = requestAnimationFrame(next)
    // The frame timestamp stops with the document timeline, so read the clock.
    const now = performance.now()
    const elapsed = now - last

    last = now
    run(now / 1000, elapsed)
  })

  return () => cancelAnimationFrame(frame)
}
