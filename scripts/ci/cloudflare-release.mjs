/** @typedef {{name:string,id:string}} Database */
/** @typedef {{production:()=>Database, staging?:()=>Database}} Targets */

/** @param {Database} database */
export function checkedDatabase(database) {
  if (
    typeof database?.name !== 'string' ||
    !/^[A-Za-z0-9_-]{1,64}$/u.test(database.name) ||
    typeof database.id !== 'string' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(database.id)
  ) {
    throw new Error('Invalid D1 database name or UUID')
  }

  return database
}

/** Resolve only declared remote bindings, without contacting Cloudflare.
 * @param {Targets} targets @param {string} target
 */
export function preflight(targets, target) {
  if (target !== 'production' && (target !== 'staging' || !targets.staging)) {
    throw new Error('Unsupported D1 target')
  }

  const production = checkedDatabase(targets.production())

  if (!targets.staging) {
    return production
  }

  // Remote lookup uses the name, while migrations use the UUID. Both must be unambiguous.
  const staging = checkedDatabase(targets.staging())

  if (staging.name === production.name || staging.id.toLowerCase() === production.id.toLowerCase()) {
    throw new Error('Staging and production must use distinct D1 databases')
  }

  return target === 'production' ? production : staging
}

/** @param {boolean} dryRun @param {string} [mode] @param {string} [tree] */
export function deployArgs(dryRun, mode, tree) {
  if (mode === undefined && tree === undefined) {
    return ['deploy', '--no-provision', ...(dryRun ? ['--dry-run'] : [])]
  }

  if (dryRun || !mode || !tree) {
    throw new Error('Tagged releases require a mode and tree without dry-run')
  }

  return ['deploy', '--mode', mode, '--no-provision', '--tag', tree]
}

/** Omitted flags can retain a previous deployment's public previews.
 * @param {{workersDev?:unknown,previewUrls?:unknown}} worker
 */
export function previewsDisabled(worker) {
  return worker.workersDev === false && worker.previewUrls === false
}
