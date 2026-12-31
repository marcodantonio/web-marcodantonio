/** Public traffic enters only through the configured domains. Environment bindings stay site-specific. */
export function workerDefaults(options: { operationalLogs: boolean }) {
  const { operationalLogs } = options

  return {
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat', 'fetch_redirect_error'] as ('nodejs_compat' | 'fetch_redirect_error')[],
    workersDev: false,
    previewUrls: false,
    observability: {
      enabled: operationalLogs,
      redactQueryString: true,
      logs: { enabled: operationalLogs, invocationLogs: false, ...(operationalLogs ? {} : { persist: false }) },
      traces: { enabled: false, persist: false },
    },
  }
}
