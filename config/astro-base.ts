import cloudflare, { type Options } from '@astrojs/cloudflare'
import type { AstroUserConfig } from 'astro'
import { envField, defineConfig, type fontProviders } from 'astro/config'
import { astroI18n } from './astro-i18n.ts'
import { developmentPort } from './local-ports.ts'
import { fonts } from './fonts.ts'

type SiteConfig = Pick<AstroUserConfig, 'integrations' | 'security' | 'server' | 'site'> & {
  publicBuildFields?: readonly string[]
  worker?: Omit<Options, 'imageService'>
  clientGroups?: { name: string; test: RegExp }[]
  vite?: Pick<NonNullable<AstroUserConfig['vite']>, 'build' | 'optimizeDeps' | 'plugins'>
}

/** Expose the local font provider through Astro's public configuration types. */
export type SiteAstroConfig = AstroUserConfig<
  ReturnType<typeof astroI18n>['locales'],
  never,
  ReturnType<typeof fontProviders.local>[]
>

/** Apply Worker defaults and let each site group its large browser dependencies. */
export function createAstroConfig({
  vite = {},
  worker,
  clientGroups,
  publicBuildFields = [],
  ...site
}: SiteConfig): SiteAstroConfig {
  return defineConfig({
    ...site,
    ...(publicBuildFields.length
      ? {
          env: {
            schema: Object.fromEntries(
              publicBuildFields.map((name) => [
                name,
                envField.string({ context: 'client', access: 'public', optional: true }),
              ])
            ),
          },
        }
      : {}),
    server: { host: 'localhost', ...site.server, port: developmentPort },
    fonts,
    prerenderConflictBehavior: 'error',
    prefetch: { prefetchAll: false, defaultStrategy: 'tap' },
    i18n: astroI18n(),
    // Generate static variants at build time without requiring an image service on requests.
    adapter: cloudflare({ ...worker, imageService: 'compile' }),
    // Keep the custom Worker entry even when all pages are prerendered.
    output: 'server',
    session: false,
    devToolbar: { enabled: false },
    trailingSlash: 'never',
    build: { format: 'file', inlineStylesheets: 'never' },
    vite: {
      ...vite,
      server: {
        strictPort: true,
        watch: {
          ignored: ['**/.cloudflare/**', '**/.wrangler/**', '**/.playwright-cli/**', '**/.playwright/**'],
        },
      },
      build: {
        ...vite.build,
        assetsInlineLimit: 0,
        cssTarget: ['safari18', 'ios18', 'chrome125', 'firefox128'],
      },
      environments: {
        client: {
          build: {
            rolldownOptions: {
              output: {
                codeSplitting: {
                  // The three rendering sites split the engine from their scene code.
                  groups: clientGroups ?? [{ name: 'three-core', test: /\/three\/build\/three\.core\.js$/ }],
                },
              },
            },
          },
        },
      },
    },
  })
}
