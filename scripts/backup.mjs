import { targets } from './ci/d1-bindings.mjs'
import { runBackup } from './ci/d1-backup.mjs'

export { targets }

if (import.meta.main) {
  await runBackup(targets)
}
