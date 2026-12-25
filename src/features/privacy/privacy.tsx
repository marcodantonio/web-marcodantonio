import { useLanguage } from '@/contexts/language-context'

/** What the site saves about a visitor, why and for how long. */
export default function Privacy() {
  const { t } = useLanguage()
  const { title, sub, parts } = t.privacy

  return (
    <main id="content" data-part="page" tabIndex={-1}>
      <h1 data-part="title">{title}</h1>
      <p data-part="copy" data-size="large">
        {sub}
      </p>
      {parts.map((part) => (
        <section key={part.title}>
          <h2>{part.title}</h2>
          <div data-part="copy">
            {part.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
