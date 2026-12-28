import type { AstroUserConfig } from 'astro'
import { fontProviders } from 'astro/config'

type LocalProvider = ReturnType<typeof fontProviders.local>
type LocalFonts = NonNullable<AstroUserConfig<never, never, LocalProvider[]>['fonts']>

/** Local variable faces with the original ranges. Put Latin last per style for matching and preloads. */
export const fonts: LocalFonts = [
  {
    name: 'Anybody Variable',
    cssVariable: '--site-display',
    provider: fontProviders.local(),
    display: 'swap',
    fallbacks: [],
    optimizedFallbacks: false,
    options: {
      variants: [
        {
          src: ['./src/assets/fonts/anybody/anybody-latin-ext-standard-normal.woff2'],
          weight: '100 900',
          style: 'normal',
          stretch: '50% 150%',
          unicodeRange: [
            'U+D, U+20, U+A0, U+100-130, U+132-148, U+14A-151, U+154-17E, U+18F, U+192, U+1A0-1A1, U+1AF-1B0, U+1C4-1DC, U+1E6-1E7, U+1EA-1EB, U+1FA-21B, U+22A-22D, U+230-233, U+237, U+259, U+2BC, U+2C7, U+2C9, U+2DD, U+300-301, U+303-304, U+308-309, U+323, U+1E08-1E09, U+1E0C-1E0F, U+1E14-1E17, U+1E1C-1E1D, U+1E20-1E21, U+1E24-1E25, U+1E2A-1E2B, U+1E2E-1E2F, U+1E36-1E37, U+1E3A-1E3B, U+1E42-1E49, U+1E4C-1E53, U+1E5A-1E5B, U+1E5E-1E69, U+1E6C-1E6F, U+1E78-1E7B, U+1E80-1E85, U+1E8E-1E8F, U+1E92-1E93, U+1E97, U+1E9E, U+1EF2-1EF9, U+2020, U+20A1, U+20A3-20A4, U+20A6-20A7, U+20A9, U+20AB, U+20AD, U+20B1-20B2, U+20B5, U+20B9-20BA, U+20BC-20BD',
          ],
        },
        {
          src: ['./src/assets/fonts/anybody/anybody-vietnamese-standard-normal.woff2'],
          weight: '100 900',
          style: 'normal',
          stretch: '50% 150%',
          unicodeRange: [
            'U+D, U+20, U+A0, U+102-103, U+110-111, U+128-129, U+168-169, U+1A0-1A1, U+1AF-1B0, U+300-301, U+303-304, U+308-309, U+323, U+1EA0-1EF9, U+20AB',
          ],
        },
        {
          src: ['./src/assets/fonts/anybody/anybody-extra-standard-normal.woff2'],
          weight: '100 900',
          style: 'normal',
          stretch: '50% 150%',
          unicodeRange: [
            'U+2D8-2D9, U+2DB, U+302, U+306-307, U+30A-30C, U+30F, U+311-312, U+31B, U+324, U+326-328, U+32E, U+331, U+335-338, U+2007-2008, U+200A, U+2021, U+2030, U+2070, U+2074-2079, U+2116, U+215B-215E, U+2219, U+2248, U+2260, U+2264-2265, U+25CA, U+FB01-FB02',
          ],
        },
        {
          src: ['./src/assets/fonts/anybody/anybody-latin-standard-normal.woff2'],
          weight: '100 900',
          style: 'normal',
          stretch: '50% 150%',
          unicodeRange: [
            'U+D, U+20-7E, U+A0-FF, U+131, U+152-153, U+2BC, U+2C6, U+2DA, U+2DC, U+300-301, U+303-304, U+308-309, U+323, U+2009, U+200B, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2039-203A, U+2044, U+20AC, U+2122, U+2212, U+2215',
          ],
        },
      ],
    },
  },
  {
    name: 'Instrument Sans Variable',
    cssVariable: '--site-text',
    provider: fontProviders.local(),
    display: 'swap',
    fallbacks: [],
    optimizedFallbacks: false,
    options: {
      variants: [
        {
          src: ['./src/assets/fonts/instrument-sans/instrument-sans-latin-ext-wght-normal.woff2'],
          weight: '400 700',
          style: 'normal',
          unicodeRange: [
            'U+20, U+A0, U+100-107, U+10A-113, U+116-11B, U+11E-123, U+126-127, U+12A-12B, U+12E-130, U+132-133, U+136-137, U+139-13E, U+141-148, U+14A-14D, U+150-151, U+154-15B, U+15E-161, U+164-165, U+16A-17E, U+1CD-1CE, U+218-21B, U+237, U+2C7, U+2DD, U+300-301, U+303-304, U+308, U+1E80-1E85, U+1E9E, U+1EF2-1EF3',
          ],
        },
        {
          src: ['./src/assets/fonts/instrument-sans/instrument-sans-extra-wght-normal.woff2'],
          weight: '400 700',
          style: 'normal',
          unicodeRange: [
            'U+2D8-2D9, U+2DB, U+302, U+306-307, U+30A-30C, U+312, U+326-328, U+2030, U+2190, U+2192, U+2194-2199',
          ],
        },
        {
          src: ['./src/assets/fonts/instrument-sans/instrument-sans-latin-wght-normal.woff2'],
          weight: '400 700',
          style: 'normal',
          unicodeRange: [
            'U+20-7E, U+A0-A3, U+A5, U+A7-AB, U+AE-B0, U+B4, U+B6-B8, U+BA-BB, U+BF-FF, U+131, U+152-153, U+2C6, U+2DA, U+2DC, U+300-301, U+303-304, U+308, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2039-203A, U+20AC, U+2122, U+2191, U+2193, U+2212',
          ],
        },
      ],
    },
  },
]
