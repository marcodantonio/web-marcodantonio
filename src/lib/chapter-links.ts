import { prefersReducedMotion } from '@/lib/motion'

/** Longest glide, in screens. A longer way would show too many shapes. */
const GLIDE = 2.1

/**
 * Move between the chapters of the page. The browser glides to the next or the
 * previous chapter. A link to a far chapter fades the text, moves the page at
 * once, and lets the stage change straight to the new shape. With reduced
 * motion the browser follows the link itself.
 */
export function bindChapterLinks() {
  const root = document.documentElement
  let timer = 0

  document.addEventListener('click', (event) => {
    const anchor = (event.target as Element).closest('a')
    const href = anchor?.getAttribute('href')

    // Another document can have the same fragment, especially a translation.
    if (
      !anchor ||
      !href?.includes('#') ||
      anchor.origin !== location.origin ||
      anchor.pathname !== location.pathname ||
      prefersReducedMotion()
    ) {
      return
    }

    const id = href.slice(href.indexOf('#') + 1)
    const target = id && document.getElementById(id)

    if (!target) {
      return
    }

    event.preventDefault()
    const chapters = Array.from(document.querySelectorAll<HTMLElement>('main [data-chapter]'))
    const top = target.getBoundingClientRect().top / window.innerHeight
    const here = chapters.findLastIndex((chapter) => chapter.getBoundingClientRect().top <= window.innerHeight / 2)
    const there = chapters.indexOf(target.closest<HTMLElement>('[data-chapter]')!)

    window.clearTimeout(timer)

    if (there < 0 || (Math.abs(there - here) <= 1 && Math.abs(top) <= GLIDE)) {
      delete root.dataset.warp
      target.scrollIntoView({ behavior: 'smooth' })
    } else {
      root.dataset.warp = ''
      timer = window.setTimeout(() => {
        target.scrollIntoView({ behavior: 'instant' })
        timer = window.setTimeout(() => {
          delete root.dataset.warp
        }, 650)
      }, 320)
    }

    if (target.hasAttribute('tabindex')) {
      target.focus({ preventScroll: true })
    }

    history.replaceState(null, '', `${location.pathname}${location.search}#${id}`)
  })
}
