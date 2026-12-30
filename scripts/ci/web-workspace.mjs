import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import ts from 'typescript'

const roots = ['web-ameliepetrillo', 'web-aircheck', 'web-audio/web', 'web-marcodantonio']

/**
 * @param {string} cwd
 * @param {string[]} args
 * @param {(path: string) => boolean} [exists]
 */
export function projectRoots(cwd, args, exists = existsSync) {
  const local = resolve(cwd)

  if (!args.includes('--workspace')) {
    return [...new Set([local, ...args.map((dir) => resolve(local, dir))])]
  }

  if (args.length !== 1) {
    throw new Error('Use --workspace alone')
  }

  const parent = resolve(local, local === resolve(local, '../../web-audio/web') ? '../..' : '..')
  const peers = roots.map((dir) => resolve(parent, dir))

  if (!peers.includes(local)) {
    throw new Error('Unknown web workspace root')
  }

  for (const dir of peers) {
    if (!exists(resolve(dir, 'package.json'))) {
      throw new Error(`Missing workspace package at ${dir}`)
    }
  }

  return [local, ...peers.filter((dir) => dir !== local)]
}

/** @param {string} file @param {string} source */
function publicNames(file, source) {
  const names = new Set()
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest)

  for (const node of tree.statements) {
    if (ts.isExportDeclaration(node)) {
      if (!node.isTypeOnly && node.exportClause && ts.isNamedExports(node.exportClause)) {
        for (const item of node.exportClause.elements) {
          if (!item.isTypeOnly) {
            names.add(item.name.text)
          }
        }
      }

      continue
    }

    const modifiers = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined

    if (
      !modifiers?.some((item) => item.kind === ts.SyntaxKind.ExportKeyword) ||
      modifiers.some((item) => item.kind === ts.SyntaxKind.DefaultKeyword)
    ) {
      continue
    }

    if (ts.isVariableStatement(node)) {
      for (const { name } of node.declarationList.declarations) {
        if (ts.isIdentifier(name)) {
          names.add(name.text)
        } else if (ts.isObjectBindingPattern(name)) {
          for (const item of name.elements) {
            if (ts.isIdentifier(item.name)) {
              names.add(item.name.text)
            }
          }
        }
      }
    } else if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name) {
      names.add(node.name.text)
    }
  }

  return names
}

/**
 * @typedef {{name:string, has:(file:string)=>boolean, read:(file:string)=>string}} Site
 * @param {Site} project
 * @param {Record<string, string[]>} modules
 */
export function requireExports(project, modules) {
  for (const [file, required] of Object.entries(modules)) {
    if (!project.has(file)) {
      throw new Error(`${project.name} is missing ${file}`)
    }

    const names = publicNames(file, project.read(file))

    for (const name of required) {
      if (!names.has(name)) {
        throw new Error(`${project.name}/${file} must export ${name}`)
      }
    }
  }
}

/** @param {Site & {manifest:{dependencies?:Record<string,string>}}} project */
export function checkStructure(project) {
  const required = [
    'src/pages',
    'src/layouts',
    'src/features',
    'src/styles',
    'config',
    'tests/e2e',
    'tests/router-equivalence.test.ts',
    'tests/web-journey.test.ts',
    'tests/e2e/web-journey.spec.ts',
    'tests/dom/i18n-loading.browser.test.ts',
    'scripts/ci/frontend-layout.test.mjs',
    'tests/http-equivalence.test.ts',
    'tests/catalog-equivalence.test.ts',
    'tests/delivery-equivalence.test.ts',
    'tests/dom/site-equivalence.browser.test.ts',
  ]

  for (const dir of required) {
    if (!project.has(dir)) {
      throw new Error(`${project.name} is missing ${dir}`)
    }
  }

  requireExports(project, {
    'src/i18n/index.ts': ['locale', 'getTranslations', 'loadLanguage', 'loadLanguageResources'],
    'src/i18n/catalog.ts': ['createCatalogLoader', 'prepareCatalog', 'bindTranslations'],
    'src/components/ui/native-field.ts': ['nativeField'],
    'src/lib/resources/exclusive-action.ts': ['exclusiveAction'],
    'src/lib/resources/shared-read.ts': ['sharedRead'],
    'worker/lib/route-policy.ts': ['routePolicy', 'routeSource'],
    'worker/lib/route-selection.ts': ['resolveRoute'],
    'src/components/ui/native-button.ts': ['nativeButton'],
    'src/middleware-http.server.ts': ['finalizeHttp'],
    'src/components/ui/toast-host.ts': ['showToast'],
    'src/lib/consent-policy.ts': ['readChoice'],
    'src/lib/consent-state.ts': ['submitConsent', 'watchVisitConsent'],
    'src/lib/theme-preference.ts': ['resolveTheme', 'createThemePreference', 'watchThemeRestore'],
    'src/lib/visit-adapter.ts': ['visitAdapter'],
    'src/lib/visit-tracking.ts': ['createVisitClient'],
    'src/lib/visits.ts': ['startVisits', 'forgetVisits'],
    'src/middleware.ts': ['onRequest'],
    'worker/lib/native-router-core.ts': ['applicationRoutes', 'dispatchRoutes'],
    'worker/lib/api-error.ts': ['apiError'],
    'worker/lib/safe-log.ts': ['logFailure'],
    'worker/lib/rate-limit-decision.ts': ['decideBinding', 'rateLimitResponse'],
    'worker/modules/mail-contract.ts': ['prepareMailDelivery', 'decideMailDelivery', 'deliverMailOnce'],
    'worker/modules/visit-context.ts': ['visitContext'],
  })

  if (project.has('src/lib/password-policy.ts') || project.manifest.dependencies?.['@simplewebauthn/server']) {
    if (!project.has('src/features/auth') || !project.has('tests/auth-equivalence.test.ts')) {
      throw new Error(`${project.name} is missing src/features/auth or its equivalence suite`)
    }

    requireExports(project, {
      'src/lib/auth-flow.ts': ['getCredentialSetup', 'getChallengeActions'],
      'worker/lib/session-lifecycle.ts': ['nextSessionStep', 'revokeSessionCredentials'],
      'src/lib/password-policy.ts': ['getPasswordStrength', 'getLoginAction'],
      'src/lib/login-state.ts': ['getAuthAction', 'getLoginState'],
      'worker/lib/recognized-browser.ts': ['selectRecognizedBrowserSlot'],
      'worker/lib/passkey-login.ts': ['isValidPasskeyCounter'],
      'worker/lib/session-cookie.ts': ['readCookie'],
      'worker/lib/totp-core.ts': ['hotp', 'encodeTotpSecret'],
      'worker/lib/token-crypto.ts': ['encryptAesGcm', 'decryptAesGcm'],
    })
  }
}
