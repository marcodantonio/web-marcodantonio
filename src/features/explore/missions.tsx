import { Check } from '@/components/ui/icons'
import Drawer from '@/features/explore/drawer'
import { useLanguage } from '@/contexts/language-context'
import { type MissionId, MISSIONS } from '@/features/explore/lib/missions'

/** Popover ID shared by the mission drawer and its controls. */
export const MISSION_LIST = 'explore-missions'

type MissionsProps = { now: MissionId | null; done: MissionId[]; onPick: (id: MissionId | null) => void }

/** The list of the missions. A click starts one, and the list closes. */
export default function Missions({ now, done, onPick }: MissionsProps) {
  const { t } = useLanguage()
  const { title, intro, stop, again, done: finished, items } = t.explore.missions

  return (
    <Drawer id={MISSION_LIST} title={title}>
      <p>{intro}</p>
      <ol>
        {MISSIONS.map((id, i) => (
          <li key={id}>
            <button
              type="button"
              popoverTarget={MISSION_LIST}
              popoverTargetAction="hide"
              aria-current={now === id || undefined}
              onClick={() => onPick(id)}
            >
              <strong>{items[id].name}</strong>
              <span>{t.projects.items[i]?.title}</span>
              {done.includes(id) && (
                <small>
                  <Check aria-hidden="true" />
                  {finished}. {again}
                </small>
              )}
            </button>
          </li>
        ))}
      </ol>
      {now && (
        <button
          type="button"
          data-part="action"
          data-tone="quiet"
          popoverTarget={MISSION_LIST}
          popoverTargetAction="hide"
          onClick={() => onPick(null)}
        >
          {stop}
        </button>
      )}
    </Drawer>
  )
}
