/**
 * Local copies of the shared modules must meet every threshold individually.
 * Keep the list independent of the presence of sibling repositories.
 */
export const sharedModules = [
  'src/components/ui/toast-host.ts',
  'src/i18n/catalog.ts',
  'src/i18n/locale.ts',
  'src/i18n/locales.ts',
  'src/i18n/toast.ts',
  'src/lib/adopted-styles.ts',
  'src/lib/browser-navigation.ts',
  'src/lib/consent-policy.ts',
  'src/lib/consent-state.ts',
  'src/lib/feedback.ts',
  'src/lib/http-client.ts',
  'src/lib/input-validation.ts',
  'src/lib/sitemap.ts',
  'src/lib/theme-icon.ts',
  'src/lib/theme-preference.ts',
  'src/lib/toast-feedback.ts',
  'src/lib/turnstile-script.ts',
  'src/lib/turnstile-token.ts',
  'src/lib/visit-data.ts',
  'src/lib/visit-tracking.ts',
  'src/lib/visits.ts',
  'worker/lib/api-error.ts',
  'worker/lib/d1-access.ts',
  'worker/lib/health.ts',
  'worker/lib/http-adapters.ts',
  'worker/lib/http-security.ts',
  'worker/lib/input-limit.ts',
  'worker/lib/input-validation.ts',
  'worker/lib/json-input.ts',
  'worker/lib/rate-limit-decision.ts',
  'worker/lib/rate-limit-http.ts',
  'worker/lib/route-path.ts',
  'worker/lib/safe-log.ts',
  'worker/lib/turnstile-request.ts',
  'worker/lib/turnstile-verification.ts',
  'worker/modules/mail-contract.ts',
  'worker/modules/mail-templates.ts',
  'worker/modules/visit-source.ts',
]

/** Preserve site and Worker minimums while adding a separate requirement for each shared module. */
export function withSharedThresholds<T extends object>(minimums: T) {
  const full = { statements: 100, branches: 100, functions: 100, lines: 100 }

  return {
    ...minimums,
    ...Object.fromEntries(sharedModules.map((file) => [file, { ...full }])),
  }
}
