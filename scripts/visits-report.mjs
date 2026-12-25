// Prints the statistics of the last 30 days. It needs a Cloudflare login: npm run stats
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import config from '../cloudflare.config.ts'

const { id } = config({ isPreview: false, mode: 'production' }).worker.env.VISITS
const report = readFileSync(new URL('visits-report.sql', import.meta.url), 'utf8')

// The tool returns only the last answer of a call, so each question is a call.
for (const question of report
  .split(';')
  .map((part) => part.trim())
  .filter(Boolean)) {
  const [{ results }] = JSON.parse(
    execFileSync('npx', ['cf', 'd1', 'raw', id, `--sql=${question}`], {
      encoding: 'utf8',
      env: { ...process.env, CF_SEND_TELEMETRY: 'false' },
    })
  )

  console.table(results.rows.map((row) => Object.fromEntries(results.columns.map((column, at) => [column, row[at]]))))
}
