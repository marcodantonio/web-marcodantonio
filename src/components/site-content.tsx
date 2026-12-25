import About from '@/features/home/about'
import Ask from '@/features/home/ask'
import Contact from '@/features/home/contact'
import Hero from '@/features/home/hero'
import Path from '@/features/home/path'
import Projects from '@/features/home/projects'
import Skills from '@/features/home/skills'
import Scene from '@/features/stage/scene'

/** Chapter order must match CHAPTERS in lib/stage/palette.ts. */
export default function SiteContent() {
  return (
    <Scene>
      <Hero />
      <About />
      <Projects />
      <Path />
      <Skills />
      <Ask />
      <Contact />
    </Scene>
  )
}
