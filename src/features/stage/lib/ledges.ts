type Edge = { left: number; right: number; top: number }
type Solid = Edge & { bottom: number }
/** A place on the page: an element, the share of its width, and the distance from its box to its visible top. */
export type Ledge = { element: Element; share: number; inset: number }

const SURFACES =
  "h1 [data-part='glyph'], [data-part='title'] [data-part='word'], h3, [data-part='action'], input, textarea, [data-part='prompts'] button, [data-part='tags'] li, [data-part='taste'] li, [data-part='stops'] button"
const SOLIDS =
  "h1 [data-part='glyph'], [data-part='word'], h3, p, dt, dd, a, button, label, input, textarea, li:not(:has(*)), header, output"
const TEXT = "[data-part='glyph'], [data-part='word'], h3"

/** Picks a surface and a point on it where a box of `size` pixels stands free. */
export function freeSpot(
  surfaces: readonly Edge[],
  solids: readonly Solid[],
  size: number,
  random: () => number
): { at: number; x: number } | null {
  const half = size / 2
  const spots = surfaces
    .flatMap(({ left, right, top }, at) => {
      const from = Math.min(left + half, (left + right) / 2)
      const to = Math.max(right - half, (left + right) / 2)

      return right - left < size * 0.6
        ? []
        : Array.from({ length: 9 }, (_, i) => ({ at, top, x: from + ((to - from) * (i + 0.5)) / 9 }))
    })
    .filter(({ x, top }) =>
      solids.every(
        (solid) =>
          solid.right <= x - half || solid.left >= x + half || solid.top >= top - 2 || solid.bottom <= top - size * 1.25
      )
    )

  return spots.length ? spots[Math.floor(random() * spots.length)]! : null
}

const pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')

/** Distance from the box of a text to the top of some of its letters. */
function inkInset(element: Element, letters = 'M') {
  const { fontWeight, fontSize, fontFamily, lineHeight } = getComputedStyle(element)
  const line = parseFloat(lineHeight) || parseFloat(fontSize) * 1.2

  pen!.font = `${fontWeight} ${fontSize} ${fontFamily}`
  const {
    fontBoundingBoxAscent: up,
    fontBoundingBoxDescent: down,
    actualBoundingBoxAscent: ink,
  } = pen!.measureText(letters)

  return (line - up - down) / 2 + up - ink
}

/** The letters of the first line between two points of the page. */
function lettersAt(element: Element, from: number, to: number) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let found = ''
  let line: number | null = null

  while (walker.nextNode()) {
    const text = walker.currentNode as Text

    for (let i = 0; i < text.length; i++) {
      range.setStart(text, i)
      range.setEnd(text, i + 1)
      const { left, right, top, height } = range.getBoundingClientRect()

      line ??= top

      if (top < line + height / 2 && right > from && left < to) {
        found += text.data[i]
      }
    }
  }

  return found.trim()
}

/** Finds a place for a crate on the text and controls of a chapter. The parachute needs `room` pixels under the header. */
export function findLedge(chapter: string, size: number, room: number): Ledge | null {
  const root = document.querySelector(`main [data-chapter="${chapter}"]`)
  const shown = (node: Element) => {
    const state = node.closest<HTMLElement>('[data-state]')?.dataset.state
    const box = node.getBoundingClientRect()

    return (!state || state === 'active') && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight
  }

  if (!root) {
    return null
  }

  const surfaces = Array.from(root.querySelectorAll(SURFACES))
    .filter(shown)
    .map((element) => {
      const { left, right, top } = element.getBoundingClientRect()
      const inset = element.matches(TEXT) ? inkInset(element) : 0
      let end = right

      // A heading can be shorter than its box.
      if (element.matches('h3')) {
        const range = document.createRange()

        range.selectNodeContents(element)
        end = range.getClientRects()[0]?.right ?? right
      }

      return { element, inset, left, right: end, top: top + inset }
    })
    .filter(({ top }) => top < window.innerHeight - 24 && top > 84 + room)
  const solids = [
    ...document.querySelectorAll("[data-part='site-header']"),
    ...Array.from(root.querySelectorAll(SOLIDS)).filter(shown),
  ].map((node) => {
    const { left, right, top, bottom } = node.getBoundingClientRect()

    // The box of a text is higher than its letters. Without this, a title blocks its own top.
    return { left, right, top: top + (node.matches(TEXT) ? inkInset(node) : 0), bottom }
  })
  const spot = freeSpot(surfaces, solids, size, Math.random)

  if (!spot) {
    return null
  }

  const { element } = surfaces[spot.at]!
  const box = element.getBoundingClientRect()
  // The crate stands on the letters under it. A small letter is lower than a capital.
  const inset = element.matches(TEXT)
    ? inkInset(element, lettersAt(element, spot.x - size * 0.3, spot.x + size * 0.3) || 'x')
    : 0

  return { element, inset, share: (spot.x - box.left) / box.width }
}

/** Where the ledge is now, in CSS pixels. Null when it has left the page or the screen. */
export function ledgePoint({ element, share, inset }: Ledge): { x: number; y: number } | null {
  const box = element.getBoundingClientRect()
  const state = element.closest<HTMLElement>('[data-state]')?.dataset.state

  return element.isConnected &&
    box.width &&
    box.bottom > 0 &&
    box.top < window.innerHeight + 60 &&
    (!state || state === 'active')
    ? { x: box.left + box.width * share, y: box.top + inset }
    : null
}
