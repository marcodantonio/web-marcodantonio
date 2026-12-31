import timers from 'node:timers/promises'

/**
 * @typedef {{path: string, status: number, title?: string | RegExp, canonical?: boolean, ready?: boolean, locations?: string[]}} Page
 * @typedef {{hosts: string[], pages: Page[], attempts: number, allowFirewall?: boolean, retryAll?: boolean,
 * onRetry?: (attempt: number, attempts: number) => void}} Checks
 */

/** @param {string} url @param {Page} page @param {boolean} allowFirewall */
async function checkPage(url, page, allowFirewall) {
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    })
    const text = page.title || page.canonical || page.ready ? await response.text() : ''

    if (!response.bodyUsed) {
      await response.body?.cancel()
    }

    if (response.status !== page.status) {
      const blocked = allowFirewall && response.status === 403
      const note = blocked ? ' (firewall exception requires 403 on all paths on the first attempt)' : ''

      return { blocked, problem: `${url}: status ${response.status}, expected ${page.status}${note}` }
    }

    if (page.locations && !page.locations.includes(response.headers.get('location') ?? '')) {
      return { problem: url + ': unexpected redirect location' }
    }

    if (page.title) {
      const title = /<title>([^<]*)<\/title>/u.exec(text)?.[1]
      const matches = typeof page.title === 'string' ? title === page.title : title && page.title.test(title)

      if (!matches) {
        return { problem: url + ': unexpected title' }
      }
    }

    if (page.canonical && !text.includes(`<link rel="canonical" href="${url}"`)) {
      return { problem: url + ': missing or incorrect canonical' }
    }

    if (page.ready && JSON.parse(text)?.ok !== true) {
      return { problem: url + ': the service is not ready' }
    }

    return {}
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError'

    return { problem: url + (timedOut ? ': request timed out' : ': request failed') }
  }
}

/** @param {string} host @param {Page[]} pages @param {Checks} options */
async function checkGroup(host, pages, { attempts, allowFirewall = false, onRetry }) {
  for (let attempt = 1; ; attempt++) {
    const results = await Promise.all(
      pages.map((page) => checkPage(`https://${host}${page.path}`, page, allowFirewall))
    )
    const retry = results.some((result) => result.problem && !result.blocked)

    if (!retry || attempt >= attempts) {
      // A 403 after a different failure is not a uniform firewall block.
      const blocked = attempt === 1 && results.every((result) => result.blocked)

      return { blocked, problems: results.flatMap((result) => result.problem ?? []) }
    }

    onRetry?.(attempt, attempts)
    await timers.setTimeout(5000)
  }
}

/** @param {string} host @param {Checks} options */
async function checkHost(host, options) {
  const groups = options.retryAll ? [options.pages] : options.pages.map((page) => [page])
  const results = await Promise.all(groups.map((group) => checkGroup(host, group, options)))

  return {
    host,
    blocked: results.every((group) => group.blocked),
    problems: results.flatMap((group) => group.problems),
  }
}

/** Every host must pass every page or be uniformly blocked. At least one host must pass.
 * @param {Checks} options
 */
export async function checkPublic(options) {
  const hosts = options.pages.length ? options.hosts : []
  const results = await Promise.all(hosts.map((host) => checkHost(host, options)))
  const verified = results.filter((result) => !result.problems.length).map((result) => result.host)
  const blocked = results.filter((result) => result.blocked).map((result) => result.host)
  const problems = results.flatMap((result) => (result.blocked ? [] : result.problems))

  if (!verified.length) {
    problems.push('no host could be checked in full')
  }

  return { verified, blocked, problems }
}

/** Stop the release when a published host does not answer as expected. @param {Checks} options */
export async function requirePublic(options) {
  const { verified, blocked, problems } = await checkPublic({
    onRetry: (attempt, attempts) => console.log(`The site is not ready, check ${attempt} of ${attempts}`),
    ...options,
  })

  if (blocked.length) {
    console.warn('Firewall blocked all paths (403), unverified: ' + blocked.join(', '))
  }

  if (problems.length) {
    throw new Error('The release is online, but the public site is not correct:\n' + problems.join('\n'))
  }

  console.log('Online: ' + verified.join(', '))
}
