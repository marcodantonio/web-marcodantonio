// Checks the public site after a release: every host answers, and an unknown page is a 404.
import { setTimeout as wait } from 'node:timers/promises'
import { hosts } from '../worker/lib/hosts.ts'

const TRIES = 6
const PAGES = [
  { path: '/en', status: 200, title: /<title>Marco D(?:'|&#39;)Antonio - / },
  { path: '/en/no-such-page', status: 404, title: /<title>Page not found - / },
]

async function findProblem(url, { status, title }) {
  try {
    const response = await fetch(url, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(10_000) })
    const text = await response.text()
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
    if (!problem) return null
    if (attempt < TRIES) await wait(5000)
  }
  return `${url}: ${problem}`
}

const problems = (await Promise.all(hosts.flatMap((host) => PAGES.map((page) => check(host, page))))).filter(Boolean)
if (problems.length) {
  console.error(`The public site is not correct after the release:\n${problems.join('\n')}`)
  process.exit(1)
}
console.log(`Online: ${hosts.join(', ')}`)
