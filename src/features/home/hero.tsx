import { useEffect, useRef } from 'react'
import { ArrowDownToLine, ArrowRight } from 'lucide-react'
import { useLanguage } from '@/contexts/language-context'
import { getCvDownloadPath } from '@/lib/cv'
import { gsap } from '@/lib/gsap'
import { useMotionSetting } from '@/hooks/use-motion-setting'
import { isFinePointer, prefersReducedMotion } from '@/lib/motion'

const LINES = ['Marco', 'D’Antonio']

/** Letters trade width with their neighbors, so each line keeps its length. */
function useElasticName() {
  const ref = useRef<HTMLHeadingElement>(null)
  const motionSetting = useMotionSetting()

  useEffect(() => {
    const name = ref.current

    if (!name || prefersReducedMotion()) {
      return
    }

    const lines = Array.from(name.querySelectorAll<HTMLElement>("[data-part='line']"), (line) => ({
      line,
      glyphs: Array.from(line.querySelectorAll<HTMLElement>("[data-part='glyph']")),
    }))
    const fine = isFinePointer()
    const pointer = { x: -1, y: -1, pull: 0, target: 0 }
    const lengths = lines.map(() => 0)
    let visible = true
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? visible
    })

    observer.observe(name)
    // From here, transforms place the letters, so a changing width never shifts the layout.
    const homes = lines.map(({ glyphs }) => glyphs.map((glyph) => glyph.offsetLeft))

    lines.forEach(({ line, glyphs }, row) => {
      glyphs.forEach((glyph, i) => {
        glyph.style.left = `${homes[row]![i]}px`
      })
      line.dataset.live = 'true'
    })

    const onMove = (event: PointerEvent) => {
      const box = name.getBoundingClientRect()

      pointer.x = event.clientX
      pointer.y = event.clientY
      pointer.target = event.clientY > box.top - 80 && event.clientY < box.bottom + 80 ? 1 : 0
    }

    if (fine) {
      window.addEventListener('pointermove', onMove, { passive: true })
    }

    const tick = (time: number) => {
      if (!visible) {
        return
      }

      pointer.pull += (pointer.target - pointer.pull) * 0.07
      const opened = Math.min(1, time < 0 ? 0 : (time - started) / 1.8)
      const intro = 1 - (1 - opened) ** 4

      lines.forEach(({ line, glyphs }, row) => {
        const frame = line.getBoundingClientRect()
        const box = { left: frame.left, top: frame.top, height: frame.height, width: lengths[row] || 1 }
        const wave = ((time * 0.13 + row * 0.45) % 1.5) - 0.25
        const near = 1 - Math.min(1, Math.abs(pointer.y - (box.top + box.height / 2)) / box.height) * 0.7
        const at = (pointer.x - box.left) / box.width
        const bumps = glyphs.map((_, i) => {
          const x = (i + 0.5) / glyphs.length
          const idle = Math.exp(-((x - wave) ** 2) / 0.03) * 0.55
          const hover = Math.exp(-((x - at) ** 2) / 0.02) * near

          return idle * (1 - pointer.pull) + hover * pointer.pull
        })
        const mean = bumps.reduce((sum, value) => sum + value, 0) / bumps.length

        glyphs.forEach((glyph, i) => {
          const width = 50 + intro * (46 + (bumps[i]! - mean) * 78)
          const weight = 250 + intro * (470 + (bumps[i]! - mean) * 260)

          glyph.style.fontVariationSettings = `"wdth" ${Math.max(50, width).toFixed(1)}, "wght" ${Math.min(900, weight).toFixed(0)}`
        })
      })

      // Read all widths first, then move the letters: one layout pass for each frame.
      const widths = lines.map(({ glyphs }) => glyphs.map((glyph) => glyph.getBoundingClientRect().width))

      lines.forEach(({ glyphs }, row) => {
        let x = 0

        glyphs.forEach((glyph, i) => {
          glyph.style.transform = `translateX(${(x - homes[row]![i]!).toFixed(2)}px)`
          x += widths[row]![i]!
        })
        lengths[row] = x
      })
    }

    const started = gsap.ticker.time

    tick(started)
    gsap.ticker.add(tick)

    return () => {
      gsap.ticker.remove(tick)
      lines.forEach(({ line, glyphs }) => {
        delete line.dataset.live
        glyphs.forEach((glyph) => glyph.removeAttribute('style'))
      })
      observer.disconnect()
      window.removeEventListener('pointermove', onMove)
    }
  }, [motionSetting])

  return ref
}

export default function Hero() {
  const { lang, t } = useLanguage()
  const nameRef = useElasticName()

  return (
    <section data-chapter="home" id="home">
      <h1 ref={nameRef} aria-label="Marco D'Antonio">
        {LINES.map((line) => (
          <span key={line} data-part="line" aria-hidden="true">
            {Array.from(line).map((glyph, i) => (
              <span key={i} data-part="glyph">
                {glyph}
              </span>
            ))}
          </span>
        ))}
      </h1>
      <div data-part="hero-foot">
        <p key={lang} data-part="copy">
          {t.hero.roles.join(', ')}.
        </p>
        <nav aria-label={t.hero.ctaWork}>
          <a data-part="action" href="#contact">
            {t.hero.ctaWork}
            <ArrowRight aria-hidden="true" />
          </a>
          <a data-part="action" data-tone="quiet" href={getCvDownloadPath(lang)} download>
            {t.hero.ctaCV}
            <ArrowDownToLine aria-hidden="true" />
          </a>
        </nav>
      </div>
    </section>
  )
}
