/** @param {string} databaseId */
export function d1MigrationBase(databaseId) {
  return ['d1', 'migrations', 'apply', databaseId, '--dir', 'migrations']
}

/**
 * @param {string} databaseId
 * @param {string} target
 * @param {string} [persistTo]
 */
export function d1MigrationArgs(databaseId, target, persistTo) {
  const args = d1MigrationBase(databaseId)

  if (target === 'local') {
    return [...args, '--local', ...(persistTo ? ['--persist-to', persistTo] : [])]
  }

  if (target !== 'production' && target !== 'staging') {
    throw new Error('D1 target must be local, staging or production')
  }

  return args
}
