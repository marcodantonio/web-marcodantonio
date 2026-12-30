import type { AstroUserConfig } from 'astro'
import { fontProviders } from 'astro/config'

type LocalProvider = ReturnType<typeof fontProviders.local>
type LocalFonts = NonNullable<AstroUserConfig<never, never, LocalProvider[]>['fonts']>

type Face = Pick<LocalFonts[number], 'name' | 'cssVariable' | 'options'>

/** Keep the site's declared variant order, including language subsets and preload priority. */
export function localFonts(faces: Face[]): LocalFonts {
  return faces.map((face) => ({
    ...face,
    provider: fontProviders.local(),
    display: 'swap' as const,
    fallbacks: [],
    optimizedFallbacks: false,
  }))
}
