// Checks the public site after a release: every host answers, and an unknown page is a 404.
import { setTimeout as wait } from 'node:timers/promises'
import { hosts } from '../worker/lib/hosts.ts'

const TRIES = 6
// The Worker never answers 403 to a page. The firewall of a domain does, for example to a build machine outside Europe.
const BLOCKED = 'the firewall of the domain stopped this check'
const PAGES = [
  { path: '/en', status: 200, title: /<title>Marco D(?:'|&#39;)Antonio - / },
  { path: '/en/no-such-page', status: 404, title: /<title>Page not found - / },
]

async function findProblem(url, { status, title }) {
  try {
    const response = await fetch(url, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000) })
    const text = await response.text()
    if (response.status === 403) return BLOCKED
    if (response.status !== status) return `status ${response.status}, expected ${status}`
    return title.test(text) ? null : 'the title is not the expected one'
  } catch (error) {
    return `${error.message} ${error.cause?.code ?? ''}`.trim()
  }
}

async function check(host, page) {
  const url = `https://${host}${page.path}`
  let problem
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    problem = await findProblem(url, page)
    if (!problem || problem === BLOCKED) break
    if (attempt < TRIES) await wait(5000)
  }
  return { url, problem }
}

const results = await Promise.all(hosts.flatMap((host) => PAGES.map((page) => check(host, page))))
const blocked = results.filter(({ problem }) => problem === BLOCKED)
const wrong = results.filter(({ problem }) => problem && problem !== BLOCKED)
const list = (items) => items.map(({ url, problem }) => `${url}: ${problem}`).join('\n')

if (blocked.length) console.warn(list(blocked))
// All the hosts have the same Worker, so the ones that answer prove the release. At least one must answer.
if (wrong.length || blocked.length === results.length) {
  console.error(`The public site is not correct after the release:\n${list(wrong) || 'no host could be checked'}`)
  process.exit(1)
}
console.log(`Online: ${hosts.join(', ')}`)
