/** Probe a disposable canvas so the visible canvas stays available to a 2D painter. */
export function hasWebGL2() {
  try {
    const context = document.createElement('canvas').getContext('webgl2')

    context?.getExtension('WEBGL_lose_context')?.loseContext()

    return Boolean(context)
  } catch {
    return false
  }
}

/** End this canvas lifetime before switching renderers. React consumers can observe motion separately. */
export function watchThreeCanvas(canvas: EventTarget, fallback: () => void, onMotion?: () => void) {
  const controller = new AbortController()
  const { signal } = controller
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const dispose = () => controller.abort()

  if (onMotion) {
    motion.addEventListener('change', onMotion, { signal })
  }

  canvas.addEventListener(
    'webglcontextlost',
    () => {
      dispose()
      fallback()
    },
    { signal, once: true }
  )

  return { signal, motion, dispose }
}
