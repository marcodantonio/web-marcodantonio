import type { TrackId } from '../features/stage/lib/timeline.ts'
import type { Tint } from '../features/explore/lib/dance.ts'
import type { Action } from '../features/explore/lib/engine.ts'
import type { MissionId } from '../features/explore/lib/missions.ts'
import type { Game } from '../features/explore/lib/scores.ts'
import type { PlaceId } from '../features/explore/lib/world.ts'
import { createCatalog, createDeferredCatalog } from './catalog.ts'
import { locale, type Lang } from './locales.ts'

export { isLang, locale, type Lang } from './locales.ts'

/** What can go wrong. The server sends the code, and the page shows the text of its language. */
export type ErrorCode = 'security' | 'limit' | 'invalid' | 'failed' | 'offline' | 'uncertain'

export type Copy = {
  nav: { about: string; skills: string; projects: string; experience: string; ask: string; contact: string }
  hero: {
    roles: string[]
    ctaWork: string
    ctaCV: string
  }

  about: { title: string; bio: string[] }
  skills: { title: string; categories: Record<string, string> }
  projects: {
    title: string
    role: string
    output: string
    items: Array<{ title: string; short: string; description: string; role: string; output: string }>
  }

  path: { title: string; items: Record<TrackId, { when: string; title: string; where: string; text: string }> }
  stage: { word: string; thanks: string }
  controls: {
    skip: string
    sections: string
    menu: string
    close: string
    language: string
    theme: string
    themes: { auto: string; light: string; dark: string }
  }

  detector: {
    link: string
    button: string
    field: string
    skill: string
    crate: string
    spray: string
    pump: string
    jar: string
    tube: string
    drone: string
    parrot: string
  }

  ask: { title: string; sub: string; placeholder: string; chips: string[]; send: string }
  coins: { goal: string; done: string }
  taste: { title: string; note: string; tags: string[]; items: string[] }
  contact: {
    title: string
    titleEm: string
    sub: string
    email: string
    message: string
    send: string
    sending: string
    sent: string
  }

  errors: Record<ErrorCode, string>
  /** `spot` names the building, `text` says what it stands for. */
  explore: {
    /** The way down in the footer, the word during a pull, and the way back. */
    enter: string
    tug: string
    up: string
    title: string
    sub: string
    loading: string
    off: string
    picture: string
    list: string
    map: string
    enlarge: string
    read: string
    here: string
    more: string
    close: string
    coins: string
    help: { title: string; keys: Array<[key: string, does: string]>; touch: string; goals: string }
    actions: Record<Action, string>
    hints: Record<'keys' | 'touch' | 'boat' | 'car', string>
    race: Record<'lap' | 'best' | 'go' | 'title', string>
    dance: Record<'round' | 'ready' | 'stand' | 'well' | 'title', string> & { tints: Record<Tint, string> }
    /** One text for each step, in the order of the map. The missions have the order of the projects. */
    missions: {
      title: string
      intro: string
      stop: string
      again: string
      done: string
      end: string
      more: string
      items: Record<MissionId, { name: string; steps: string[] }>
    }

    photo: Record<'title' | 'hint' | 'take' | 'leave' | 'ready' | 'save' | 'share' | 'again' | 'picture', string>
    sound: string
    crowd: string
    scores: Record<Game | 'rounds' | 'empty' | 'off' | 'name' | 'save' | 'saved' | 'refused' | 'again', string>
    places: Record<PlaceId, { name: string; spot: string; text: string }>
  }

  missing: { title: string; sub: string; home: string }
  crash: { title: string; sub: string; retry: string }
  consent: { title: string; text: string; yes: string; no: string; now: Record<'yes' | 'no', string>; settings: string }
  privacy: { title: string; sub: string; link: string; parts: Array<{ title: string; lines: string[] }> }
}

type PageCatalog = { copy: Copy; seo: typeof import('./it.ts').homeSeo }

const loaders = {
  async it() {
    const { it, homeSeo } = await import('./it.ts')

    return { copy: it, seo: homeSeo }
  },
  async en() {
    const { en, homeSeo } = await import('./en.ts')

    return { copy: en, seo: homeSeo }
  },
}

// Workers and standalone callers can read either language. Copy only the dictionary they use.
async function standaloneCatalog() {
  const [it, en] = await Promise.all([loaders.it(), loaders.en()])
  const read = createCatalog<Lang, PageCatalog>({ it, en })

  return { read, load: async (lang: Lang) => read(lang) }
}

const island = typeof document !== 'undefined' && document.querySelector('astro-island') !== null
const catalog = island ? createDeferredCatalog<Lang, PageCatalog>(loaders) : await standaloneCatalog()

if (island) {
  await catalog.load(locale.resolve(document.documentElement.lang))
}

/** Prepare the next language before changing copy or head metadata. */
export const loadLanguage = catalog.load

/** Bind the page copy to the language of this render. */
export const getTranslations = (lang: Lang): Copy => catalog.read(lang).copy

/** Keep the synchronous API for callers that index the prepared dictionary. */
export const dictionary: Record<Lang, Copy> = {
  get it() {
    return getTranslations('it')
  },
  get en() {
    return getTranslations('en')
  },
}

/** Text for the home page head, social preview and structured data. */
export const getHomeSeo = (lang: Lang) => catalog.read(lang).seo
