import About from "@/components/chapters/about";
import Ask from "@/components/chapters/ask";
import Contact from "@/components/chapters/contact";
import Hero from "@/components/chapters/hero";
import Path from "@/components/chapters/path";
import Projects from "@/components/chapters/projects";
import Skills from "@/components/chapters/skills";
import Scene from "@/components/stage/scene";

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
  );
}
