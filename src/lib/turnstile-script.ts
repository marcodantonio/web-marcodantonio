/** Connect each subscriber to the explicit Turnstile script without starting a challenge. */
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

function createScript(id: string) {
  const script = document.createElement('script')
  script.id = id
  script.src = SCRIPT_URL
  script.async = true
  script.defer = true

  return script
}

/** Reuse the host's script and remove only this subscriber's listeners on detach. */
export function watchTurnstileScript(
  id: string,
  loaded: () => void,
  failed: () => void,
  find: (url: string) => HTMLElement | null = () => document.getElementById(id)
) {
  const existing = find(SCRIPT_URL)
  const script = existing ?? createScript(id)
  script.addEventListener('load', loaded)
  script.addEventListener('error', failed)

  if (!existing) {
    document.head.appendChild(script)
  }

  function detach(discard: boolean) {
    script.removeEventListener('load', loaded)
    script.removeEventListener('error', failed)

    if (discard) {
      script.remove()
    }
  }

  return { script, created: !existing, detach }
}
