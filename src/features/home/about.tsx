import ElasticTitle from '@/features/stage/elastic-title'
import { useLanguage } from '@/contexts/language-context'
import { TEXT_SIDE } from '@/features/stage/lib/palette'

export default function About() {
  const { lang, t } = useLanguage()

  return (
    <section data-chapter="about" id="about" aria-labelledby="about-title">
      {/* The stage redraws this photo in blocks. It shows itself when the stage cannot draw. */}
      <img
        data-part="portrait"
        src="/portrait.jpg"
        alt="Marco D'Antonio"
        width={480}
        height={480}
        loading="lazy"
        decoding="async"
      />
      <div data-part="sheet" data-side={TEXT_SIDE.about}>
        <ElasticTitle id="about-title" text={t.about.title} />
        <div key={lang} data-part="copy" data-size="large">
          {t.about.bio.map((line) => (
            <p key={line} dangerouslySetInnerHTML={{ __html: line }} />
          ))}
        </div>
      </div>
    </section>
  )
}
