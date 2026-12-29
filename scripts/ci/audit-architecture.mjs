import { globSync, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\r\n])\s*\/\/.*(?=[\r\n]|$)/g, '$1')
}

/** Preserve category order for the AirCheck inventory. Signals request review and are not policy failures. */
export function architectureSignals(area, text) {
  const code = stripComments(text)
  const signals = []
  const add = (name, expression, source = text) => {
    if (expression.test(source)) {
      signals.push(name)
    }
  }

  if (area === 'server') {
    add('db-query', /\b(?:SELECT|INSERT|UPDATE|DELETE)\b|queryFirst\(|execute\(/i)
    add('auth-or-tenant-boundary', /authenticate|requireTenant|tenantId|permission|authorize/i)
    add('secret-or-external-integration', /secret|token|api[_-]?key|stripe|paypal|twilio|turnstile|sendEmail/i)
    add('state-or-money-rule', /status|price|amount|total|refund|payment|quantity|scheduledAt|checkin|checkout/i)
    add('fallback-json', /json\(\)\.catch\(\(\)\s*=>\s*\(\{\}\)\)|req\.json\(\)\.catch\(\(\)\s*=>\s*\(\{\}\)\)/)
    add('unsafe-cast', /\bas\s+(?:any|unknown|JsonObject)\b/, code)
  }

  if (area === 'client') {
    add('direct-fetch', /\bfetch\s*\(/)
    add('client-money-calculation', /price|total|amount|quantity|currency/i)
    add('client-security-bypass', /isLocalDev|localhost|bypass|skipAuth|disable.*gate/i)
    add('client-date-or-state-rule', /scheduledAt|checkin|checkout|isReviewEligible|canCancel|canModify|status/i)
    add('fallback-json', /json\(\)\.catch\(\(\)\s*=>\s*\(\{\}\)\)/)
    add('unsafe-cast', /\bas\s+(?:any|unknown|JsonObject)\b/, code)
  }

  return signals
}

/** Count affected files once per category without storing any source text in the report. */
export function summarizeArchitecture(files) {
  const report = {
    client: { files: 0, review: 0, signals: {} },
    server: { files: 0, review: 0, signals: {} },
  }

  for (const { area, text } of files) {
    const row = report[area]
    const signals = architectureSignals(area, text)
    row.files += 1

    if (signals.length) {
      row.review += 1
    }

    for (const name of signals) {
      row.signals[name] = (row.signals[name] ?? 0) + 1
    }
  }

  return report
}

function* sources() {
  const cwd = resolve(import.meta.dirname, '../..')

  for (const [directory, area] of [
    ['src', 'client'],
    ['worker', 'server'],
  ]) {
    const files = globSync(directory + '/**/*.{astro,cjs,css,js,jsx,mjs,mts,cts,sql,ts,tsx}', { cwd })

    if (!files.length) {
      throw new Error('Missing source directory')
    }

    for (const relative of files.sort()) {
      const file = resolve(cwd, relative)

      if (!lstatSync(file).isFile() || realpathSync(file) !== file) {
        throw new Error('Expected regular source files inside the checkout')
      }

      const bytes = readFileSync(file)

      if (!bytes.includes(0)) {
        yield { area, text: bytes.toString('utf8') }
      }
    }
  }
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(summarizeArchitecture(sources()), null, 2))
  } catch {
    console.error('Architecture audit could not inspect local sources.')
    process.exitCode = 1
  }
}
