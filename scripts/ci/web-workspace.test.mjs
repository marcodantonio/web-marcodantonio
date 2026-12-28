import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { checkStructure, projectRoots, requireExports } from './web-workspace.mjs'

test('workspace resolves the nested Audio package in either direction', () => {
  const parent = resolve('checkout')
  const audio = resolve(parent, 'web-audio/web')
  const air = resolve(parent, 'web-aircheck')
  const roots = projectRoots(audio, ['--workspace'], () => true)
  assert.equal(roots.length, 4)
  assert.equal(roots[0], audio)
  assert.ok(roots.includes(air))
  assert.deepEqual(new Set(projectRoots(air, ['--workspace'], () => true)), new Set(roots))
  assert.throws(() => projectRoots(audio, ['--workspace'], () => false), /web-ameliepetrillo/)
})

test('ordinary checks stay isolated and explicit directories take precedence', () => {
  const root = resolve('web-marcodantonio')
  assert.deepEqual(projectRoots(root, []), [root])
  assert.deepEqual(projectRoots(root, ['../peer', '../peer', '.']), [root, resolve('peer')])
  assert.throws(() => projectRoots(root, ['--workspace', '../peer']), /alone/)
})

test('public module contracts require named values without executing peer code', () => {
  const source = `throw new Error('must never execute')
    export const {read: getTranslations} = dictionary
    export {local as loadLanguage}
    export function start() {}
    export type Policy = string
    export default function internal() {}`
  const project = { name: 'site', has: () => true, read: () => source }
  requireExports(project, { 'index.ts': ['getTranslations', 'loadLanguage', 'start'] })

  for (const key of ['Policy', 'internal', 'absent']) {
    assert.throws(() => requireExports(project, { 'index.ts': [key] }), new RegExp(key))
  }

  assert.throws(() => requireExports({ ...project, has: () => false }, { 'missing.ts': [] }), /missing.ts/)
})

test('every site keeps local behavior suites alongside the common implementation', () => {
  for (const absent of [
    'tests/router-equivalence.test.ts',
    'tests/web-journey.test.ts',
    'tests/e2e/web-journey.spec.ts',
    'tests/dom/i18n-loading.browser.test.ts',
    'scripts/ci/frontend-layout.test.mjs',
  ]) {
    const project = {
      name: 'site',
      manifest: {},
      has: (file) => file !== absent,
      read: () => assert.fail('Unexpected read'),
    }

    assert.throws(
      () => checkStructure(project),
      (error) => error.message.includes(absent)
    )
  }
})
