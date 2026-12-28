import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'
import { browserProject } from './config/browser-project.ts'
import { projectFiles, vitestBase } from './config/vitest-base.ts'
import { site, workerOptions } from './config/vitest-site.ts'

export default defineConfig({
  ...vitestBase,
  ...site.vite,
  test: {
    ...vitestBase.test,
    ...site.test,
    projects: [
      {
        extends: true,
        ...site.node,
        test: { ...site.node?.test, name: 'node', ...projectFiles('node') },
      },
      {
        extends: true,
        ...site.worker,
        plugins: [
          cloudflareTest(async () => ({
            ...(await workerOptions()),
            config: true,
            remoteBindings: false,
          })),
        ],
        test: { ...site.worker?.test, name: 'worker', ...projectFiles('worker') },
      },
      {
        ...browserProject(site.browser?.commands, site.browser?.setupFiles),
        ...site.browser?.vite,
      },
    ],
  },
})
