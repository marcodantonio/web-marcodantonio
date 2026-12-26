import { hosts } from '../worker/lib/hosts.ts'
import { checkPublic } from './ci/check-public.mjs'

const { verified, blocked, problems } = await checkPublic({
  hosts,
  pages: [
    { path: '/en', status: 200, title: /^Marco D(?:'|&#39;)Antonio - /u },
    { path: '/en/no-such-page', status: 404, title: /^Page not found - /u },
  ],
  attempts: 6,
  // All hosts serve the same Worker. Only a domain firewall returns 403 for these pages.
  allowFirewall: true,
})

if (blocked.length) {
  console.warn(`Firewall blocked all paths (403), unverified: ${blocked.join(', ')}`)
}

if (problems.length) {
  console.error(`The public site is not correct after the release:\n${problems.join('\n')}`)
  process.exit(1)
}

console.log(`Online: ${verified.join(', ')}`)
