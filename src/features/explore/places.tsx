import { X } from '@/components/ui/icons'
import { useLanguage } from '@/contexts/language-context'
import { PLACES, type PlaceId } from '@/features/explore/lib/world'

type PlacesProps = {
  shown: boolean
  /** Without 3D there is no map to close. */
  off: boolean
  here: PlaceId | null
  onGo: (id: PlaceId) => void
  /** The place under the pointer, so its sign on the map can answer. */
  onHint: (id: PlaceId | null) => void
  onClose: () => void
}

/** The list next to the open map: a click is a quick trip. */
export default function Places({ shown, off, here, onGo, onHint, onClose }: PlacesProps) {
  const { t } = useLanguage()
  const { title, sub, off: sorry, list, close, here: mark, places } = t.explore

  return (
    <section data-part="places" data-shown={shown || undefined} aria-labelledby="explore-title">
      <header>
        <h1 id="explore-title">{title}</h1>
        {!off && (
          <button type="button" data-part="close" aria-label={close} onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        )}
      </header>
      <p role="status">{off ? sorry : sub}</p>
      <ol aria-label={list}>
        {PLACES.map((id, i) => (
          <li key={id}>
            <button
              type="button"
              aria-current={here === id ? 'location' : undefined}
              onClick={() => onGo(id)}
              onPointerEnter={() => onHint(id)}
              onPointerLeave={() => onHint(null)}
              onFocus={() => onHint(id)}
              onBlur={() => onHint(null)}
            >
              <kbd aria-hidden="true">{i + 1}</kbd>
              <strong>{places[id].name}</strong>
              <span>{here === id ? mark : places[id].spot}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
