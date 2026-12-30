/** Public traffic enters only through the configured domains. Environment bindings stay site-specific. */
export function workerDefaults(options: { node: boolean; operationalLogs: boolean }) {
  const { node, operationalLogs } = options
  const compatibilityFlags: ('nodejs_compat' | 'fetch_redirect_error')[] = node
    ? ['nodejs_compat', 'fetch_redirect_error']
    : ['fetch_redirect_error']

  return {
    compatibilityDate: '2026-12-01',
    compatibilityFlags,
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
