import type { TrackId } from '../features/stage/lib/timeline.ts'
import type { Tint } from '../features/explore/lib/dance.ts'
import type { Action } from '../features/explore/lib/engine.ts'
import type { MissionId } from '../features/explore/lib/missions.ts'
import type { Game } from '../features/explore/lib/scores.ts'
import type { PlaceId } from '../features/explore/lib/world.ts'
import { createCatalog } from './catalog.ts'
import { en, homeSeo as enSeo } from './en.ts'
import { it, homeSeo as itSeo } from './it.ts'
import { createLocale } from './locale.ts'

/** Site language preferences and Intl formatters. */
export const locale = createLocale(['it', 'en'], 'it')
export type Lang = (typeof locale.languages)[number]
/** What can go wrong. The server sends the code, and the page shows the text of its language. */
export type ErrorCode = 'security' | 'limit' | 'invalid' | 'failed' | 'offline'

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

const catalog = createCatalog({
  it: { copy: it, seo: itSeo },
  en: { copy: en, seo: enSeo },
})

/** Resolve only the requested language. The animation and visit labels use just the page copy. */
export const dictionary: Record<Lang, Copy> = {
  get it() {
    return catalog('it').copy
  },
  get en() {
    return catalog('en').copy
  },
}

/** Text for the home page head, social preview and structured data. */
export const getHomeSeo = (lang: Lang) => catalog(lang).seo

/** Validate a language from a cookie or request before looking up its copy. */
export const isLang = locale.isLocale
