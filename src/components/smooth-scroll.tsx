import { useEffect } from 'react'
import Lenis from 'lenis'
import { gsap, ScrollTrigger } from '@/lib/gsap'
import { useMotionSetting } from '@/hooks/use-motion-setting'
import { prefersReducedMotion } from '@/lib/motion'

/**
 * Inertial smooth scrolling via Lenis driven by GSAP's ticker (official
 * ScrollTrigger integration recipe): one rAF for all scroll work. Disabled
 * entirely under reduced-motion (native scroll). A link to the next or the
 * previous chapter glides slowly. A link to a far chapter fades the text, moves
 * the page at once, and lets the stage change straight to the new shape.
 */

/** Longest glide, in screens. A longer way would show too many shapes. */
const GLIDE = 2.1

export default function SmoothScroll() {
  const motionSetting = useMotionSetting()

  useEffect(() => {
    if (prefersReducedMotion()) {
      return
    }

    const lenis = new Lenis({
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    })

    lenis.on('scroll', ScrollTrigger.update)
    const drive = (time: number) => lenis.raf(time * 1000)
    gsap.ticker.add(drive)
    gsap.ticker.lagSmoothing(0)

    const root = document.documentElement
    let timer = 0

    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement)?.closest?.('a')
      if (!anchor) return
      const href = anchor.getAttribute('href')
      if (!href || !href.includes('#')) return
      const id = href.slice(href.indexOf('#') + 1)
      if (!id) return
      const target = document.getElementById(id)
      if (!target) return
      event.preventDefault()
      const chapters = Array.from(document.querySelectorAll<HTMLElement>('main [data-chapter]'))
      const top = target.getBoundingClientRect().top / window.innerHeight
      const here = chapters.findLastIndex((chapter) => chapter.getBoundingClientRect().top <= window.innerHeight / 2)
      const there = chapters.indexOf(target.closest<HTMLElement>('[data-chapter]')!)

      window.clearTimeout(timer)

      if (there < 0 || (Math.abs(there - here) <= 1 && Math.abs(top) <= GLIDE)) {
        delete root.dataset.warp
        lenis.scrollTo(target, {
          duration: 1.6 + Math.min(GLIDE, Math.abs(top)) * 0.8,
          easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2),
        })
      } else {
        root.dataset.warp = ''
        timer = window.setTimeout(() => {
          lenis.scrollTo(target, { immediate: true, force: true })
          timer = window.setTimeout(() => {
            delete root.dataset.warp
          }, 650)
        }, 320)
      }

      if (target.hasAttribute('tabindex')) target.focus({ preventScroll: true })
      const path = `${window.location.pathname}${window.location.search}#${id}`
      history.replaceState(null, '', path)
    }
    document.addEventListener('click', onClick)

    return () => {
      document.removeEventListener('click', onClick)
      window.clearTimeout(timer)
      delete root.dataset.warp
      gsap.ticker.remove(drive)
      lenis.destroy()
    }
  }, [motionSetting])

  return null
}
