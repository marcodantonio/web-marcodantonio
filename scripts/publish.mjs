import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { publish } from './ci/publish.mjs'
import { migrate } from './cf.mjs'
import { runCf } from './ci/cf-command.mjs'

export { publish }

if (import.meta.main) {
  await publish(process.argv.slice(2), {
    prepare: () =>
      execFileSync(process.execPath, ['scripts/sync-personai-knowledge.mjs'], { stdio: 'inherit', timeout: 120_000 }),
    migrate,
    runCf,
    check: () => import('./check-online.mjs'),
  })
}
