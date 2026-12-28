import ElasticTitle from '@/features/stage/elastic-title'
import { useLanguage } from '@/contexts/language-context'
import { usePortfolioImages } from '@/contexts/portfolio-images'
import { TEXT_SIDE } from '@/features/stage/lib/palette'

/** The static portrait remains available when the stage cannot draw. */
export default function About() {
  const { lang, t } = useLanguage()
  const { portrait, italian, english } = usePortfolioImages()

  return (
    <section data-chapter="about" id="about" aria-labelledby="about-title">
      {portrait}
      <div data-part="sheet" data-side={TEXT_SIDE.about}>
        <ElasticTitle id="about-title" text={t.about.title} />
        <div key={lang} data-part="copy" data-size="large">
          {lang === 'it' ? italian : english}
        </div>
      </div>
    </section>
  )
}
