import { playwright } from '@vitest/browser-playwright'
import type { BrowserConfigOptions } from 'vitest/node'
import { browserHost } from './browser-server.ts'
import { localChrome } from './local-chrome.ts'
import { playwrightBase } from './playwright-base.ts'
import { projectFiles } from './vitest-base.ts'

const chromeFiles = projectFiles('chrome')

/** The browser suite and coverage reporter share the same pattern. */
export const browserPattern = chromeFiles.include[0]

/** Run components on loopback in an isolated Chrome context with no public asset server. */
export function browserProject(commands: BrowserConfigOptions['commands'] = {}, setupFiles: string[] = []) {
  return {
    extends: true as const,
    publicDir: false as const,
    test: {
      name: 'dom',
      include: [browserPattern],
      exclude: [...chromeFiles.exclude],
      setupFiles,
      api: { host: browserHost },
      browser: {
        enabled: true,
        commands,
        headless: true,
        screenshotFailures: false,
        viewport: { width: 1024, height: 768 },
        provider: playwright({
          launchOptions: { ...localChrome, channel: playwrightBase.use.channel },
        }),
        instances: [{ browser: playwrightBase.use.browserName, name: 'chrome' }],
      },
    },
  }
}
