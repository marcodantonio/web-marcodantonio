import { hosts } from '../../worker/lib/hosts.ts'
import { requirePublic } from './check-public.mjs'

/** The published site as a visitor sees it. */
export function checkOnline() {
  return requirePublic({
    hosts,
    pages: [
      { path: '/api/health/ready', status: 200, ready: true },
      { path: '/en', status: 200, title: /^Marco D(?:'|&#39;)Antonio - /u },
      { path: '/en/no-such-page', status: 404, title: /^Page not found - /u },
    ],
    attempts: 6,
    // All hosts serve the same Worker. Only a domain firewall returns 403 for these pages.
    allowFirewall: true,
  })
}

if (import.meta.main) {
  await checkOnline()
}
