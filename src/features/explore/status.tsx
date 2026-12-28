import { X } from '@/components/ui/icons'
import { useLanguage } from '@/contexts/language-context'
import type { QuestHud } from '@/features/explore/lib/quest'
import type { PlaceId } from '@/features/explore/lib/world'

type StatusProps = { place: PlaceId | null; quest: QuestHud | null; onRead: () => void; onStop: () => void }

/** Where the visitor is, and the mission that runs. The full card opens only when he asks for it. */
export default function Status({ place, quest, onRead, onStop }: StatusProps) {
  const { t } = useLanguage()
  const { places, read, missions } = t.explore

  return (
    <>
      <div aria-live="polite">
        {place && (
          <button key={place} type="button" data-part="here" onClick={onRead}>
            <strong>{places[place].name}</strong>
            <span>{places[place].spot}</span>
            <small>
              <kbd aria-hidden="true">I</kbd>
              {read}
            </small>
          </button>
        )}
      </div>
      {quest && (
        <section data-part="quest" aria-label={missions.title}>
          <header>
            <h2>{missions.items[quest.id].name}</h2>
            <button type="button" data-part="close" aria-label={missions.stop} onClick={onStop}>
              <X aria-hidden="true" />
            </button>
          </header>
          <p role="status">{missions.items[quest.id].steps[quest.step]}</p>
          <footer>
            <progress value={quest.step} max={quest.of} aria-hidden="true" />
            <span>
              {quest.step + 1}/{quest.of}
            </span>
            <strong>{quest.far} m</strong>
          </footer>
        </section>
      )}
    </>
  )
}
