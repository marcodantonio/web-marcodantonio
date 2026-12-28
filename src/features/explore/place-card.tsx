import { useEffect, useRef } from 'react'
import { ArrowRight, X } from '@/components/ui/icons'
import Scores from '@/features/explore/scores'
import { skillGroups, siteProfile, socialLinks } from '@/site'
import { useLanguage } from '@/contexts/language-context'
import type { PlaceId } from '@/features/explore/lib/world'
import { homePath } from '@/lib/locale'

/** Chapter of the home page that says more about a place. */
const CHAPTER: Partial<Record<PlaceId, string>> = {
  about: 'about',
  projects: 'projects',
  path: 'experience',
  education: 'experience',
  skills: 'skills',
  contact: 'contact',
}

type PlaceCardProps = { id: PlaceId; onClose: () => void }

/** What a place says. The facts are the ones of the home page. */
export default function PlaceCard({ id, onClose }: PlaceCardProps) {
  const { lang, t } = useLanguage()
  const { name, spot, text } = t.explore.places[id]
  const ref = useRef<HTMLElement>(null)
  const moment = (key: keyof typeof t.path.items) => ({
    title: t.path.items[key].title,
    note: `${t.path.items[key].where}. ${t.path.items[key].when}`,
  })
  const facts: Partial<Record<PlaceId, { title: string; note: string }[]>> = {
    projects: t.projects.items.map(({ title, short }) => ({ title, note: short })),
    path: [moment('netsons'), moment('aptar')],
    education: [moment('msc'), moment('thesis'), moment('bsc')],
    skills: skillGroups.map(({ category, skills }) => ({
      title: t.skills.categories[category] ?? category,
      note: skills.slice(0, 4).join(', '),
    })),
  }

  // The visitor asked for the card, so the keyboard and the screen reader go to it.
  useEffect(() => ref.current?.focus({ preventScroll: true }), [])

  return (
    <article ref={ref} data-part="place" tabIndex={-1} aria-labelledby="place-name">
      <button type="button" data-part="close" aria-label={t.explore.close} onClick={onClose}>
        <X aria-hidden="true" />
      </button>
      <p>{spot}</p>
      <h2 id="place-name">{name}</h2>
      <p data-part="copy">{text}</p>
      {facts[id] && (
        <dl>
          {facts[id].map(({ title, note }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{note}</dd>
            </div>
          ))}
        </dl>
      )}
      {id === 'contact' && (
        <ul>
          <li>
            <a href={`mailto:${siteProfile.email}`}>{siteProfile.email}</a>
          </li>
          {socialLinks.map(({ href, label }) => (
            <li key={href}>
              <a href={href}>{label}</a>
            </li>
          ))}
        </ul>
      )}
      {id === 'tesla' && <Scores game="race" />}
      {id === 'dance' && <Scores game="dance" />}
      {CHAPTER[id] && (
        <a data-part="action" href={`${homePath(lang)}#${CHAPTER[id]}`}>
          {t.explore.more}
          <ArrowRight aria-hidden="true" />
        </a>
      )}
    </article>
  )
}
