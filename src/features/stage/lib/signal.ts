import type { Chapter } from '@/features/stage/lib/palette'

/** One object on screen: its center and size in CSS pixels. */
export type Sighting = {
  name: 'face' | 'crate' | 'spray' | 'pump' | 'jar' | 'tube' | 'drone' | 'parrot' | 'skill'
  x: number
  y: number
  width: number
  height: number
  /** Number of the skill. */ index?: number
}

/**
 * What the page tells the 3D stage. Plain mutable state: it changes on every
 * scroll frame, so it stays outside the DOM.
 */
export const stageSignal = {
  progress: 0,
  chapter: 'home' as Chapter,
  /** Skill category in focus. -1 means none. */
  group: -1,
  /** Skill under the pointer, in the list or on the canvas, counted across all categories. -1 means none. */
  skill: -1,
  /** The year at the gate of the timeline, with its fraction. */
  when: 2023,
  /** Who moves the gate: the scroll (""), the pointer, or nobody because a click fixed it. */
  hold: '' as Hold,
  /** Coins from broken crates in this visit. */
  coins: 0,
  /** Project on screen. Its world flies in when it changes. */
  project: 0,
  /** True while the chat waits for an answer. The sphere stirs. */
  busy: false,
  /** How well each thing to do matches the taste of the visitor, from 0 to 1. */
  taste: [1, 0.2, 0, 0, 0.6] as readonly number[],
  /** Everything the camera sees and knows by name. */
  seen: [] as readonly Sighting[],
}

/** Fired after a question is sent and after its answer arrives. */
export const PULSE_EVENT = 'stage:pulse'
/** Trigger the stage response to a chat turn. */
export const pulseStage = () => window.dispatchEvent(new Event(PULSE_EVENT))

/** Fired to spell another word with the blocks, for example after an email is sent. */
export const WORD_EVENT = 'stage:word'
/** Set the temporary word drawn by the stage. */
export const spellWord = (word: string) => window.dispatchEvent(new CustomEvent(WORD_EVENT, { detail: word }))

/** Fired when the skill in focus changes, so the list and the canvas agree. */
export const SKILL_EVENT = 'stage:skill'
/** Publish only changes of the highlighted skill. */
export const focusSkill = (index: number) => {
  if (stageSignal.skill !== index) {
    stageSignal.skill = index
    window.dispatchEvent(new Event(SKILL_EVENT))
  }
}

export type Hold = '' | 'follow' | 'anchor'

/** Fired when the pointer moves the gate of the timeline, fixes it or frees it. */
export const TIME_EVENT = 'stage:time'
/** Share the timeline position and pointer mode. */
export const moveGate = (when: number, hold: Hold) =>
  window.dispatchEvent(new CustomEvent<{ when: number; hold: Hold }>(TIME_EVENT, { detail: { when, hold } }))

/** Coins that turn the scene to gold. */
export const GOLD = 5
/** Fired when a coin reaches the counter. */
export const COIN_EVENT = 'stage:coin'
