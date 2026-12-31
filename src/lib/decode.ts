import { everyFrame } from '@/lib/every-frame'
import { prefersReducedMotion } from '@/lib/motion'
import { scramble } from '@/lib/scramble'

const SECONDS = 1.15

type Piece = { node: Text; text: string; noise: string[]; wait: number }

const pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
const widths = new Map<string, Map<string, number>>()

/** Text on screen that changes with the language. `kept` holds the texts of the other language. */
function collect(kept: string): Piece[] {
  const pieces: Piece[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)

  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    const parent = node.parentElement
    const text = node.data

    if (
      !parent ||
      !text.trim() ||
      !parent.closest('header, main, footer') ||
      parent.closest("h1, script, style, textarea, [data-part='log']")
    ) {
      continue
    }

    const box = parent.getBoundingClientRect()
    const whole = parent.closest('h2')?.getAttribute('aria-label') ?? text

    if (
      !box.width ||
      box.bottom < 0 ||
      box.top > window.innerHeight ||
      kept.includes(JSON.stringify(whole).slice(1, -1))
    ) {
      continue
    }

    const { fontWeight, fontSize, fontFamily } = getComputedStyle(parent)
    const font = `${fontWeight} ${fontSize} ${fontFamily}`
    const known = widths.get(font) ?? new Map<string, number>()

    widths.set(font, known)
    pen!.font = font
    const width = (letter: string) =>
      known.get(letter) ?? known.set(letter, pen!.measureText(letter).width).get(letter)!

    pieces.push({
      node,
      text,
      noise: Array.from({ length: 4 }, () => scramble(text, width, Math.random)),
      wait: Math.min(1, Math.max(0, box.top / window.innerHeight)) * 0.35,
    })
  }

  return pieces
}

function restore(pieces: readonly Piece[]) {
  for (const { node, text } of pieces) {
    node.data = text
  }
}

let stop: (() => void) | null = null

/** `amount` is 0 for clear text and 1 for noise. */
function draw(pieces: readonly Piece[], amount: (piece: Piece, share: number) => boolean, time: number) {
  for (const piece of pieces) {
    const noise = piece.noise[Math.floor(time * 16 + piece.wait * 40) % 4]!
    const long = piece.text.length
    let next = ''

    for (let i = 0; i < long; i++) {
      // Letters settle from left to right, with some that arrive late.
      next += amount(piece, long < 3 ? 0.4 : (i / long) * 0.8 + (((i * 7) % 5) / 5) * 0.2) ? noise[i] : piece.text[i]
    }

    piece.node.data = next
  }
}

/** Turns the page into code, applies the change, then reads the new text out of the code. */
export function decodeChange(change: () => void, before: string, after: string) {
  stop?.()

  if (prefersReducedMotion()) {
    change()

    return
  }

  const root = document.documentElement
  let pieces = collect(after)
  let time = 0
  let changed = false

  const tick = (_: number, elapsed: number) => {
    time += Math.min(elapsed, 50) / 1000

    if (!changed) {
      draw(pieces, (_piece, share) => time / 0.3 > share, time)

      if (time < 0.34) {
        return
      }

      // Restore the original text before updating localized nodes.
      restore(pieces)
      change()
      changed = true
      time = 0
      pieces = collect(before)
    }

    draw(pieces, ({ wait }, share) => time < wait + share * (SECONDS - 0.35), time + 1)

    if (time > SECONDS) {
      stop?.()
    }
  }

  root.dataset.decoding = ''
  const halt = everyFrame(tick)

  stop = () => {
    halt()
    restore(pieces)
    stop = null
    delete root.dataset.decoding

    if (!changed) {
      changed = true
      change()
    }
  }
}
