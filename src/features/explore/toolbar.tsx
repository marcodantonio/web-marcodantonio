import { Camera, CircleHelp, Flag, Map as MapIcon, Volume2, VolumeX } from '@/components/ui/icons'
import { HELP } from '@/features/explore/help'
import { MISSION_LIST } from '@/features/explore/missions'
import { useLanguage } from '@/contexts/language-context'

type ToolbarProps = {
  /** Without 3D only the help stays. */
  plays: boolean
  overview: boolean
  sounds: boolean
  onMap: () => void
  onPhoto: () => void
  onSound: () => void
}

/** The five tools of the map, always at the same place. */
export default function Toolbar({ plays, overview, sounds, onMap, onPhoto, onSound }: ToolbarProps) {
  const { t } = useLanguage()
  const { map, missions, photo, sound, help } = t.explore
  const Sound = sounds ? Volume2 : VolumeX

  return (
    <menu data-part="toolbar">
      {plays && (
        <>
          <li>
            <button type="button" aria-pressed={overview} onClick={onMap}>
              <MapIcon aria-hidden="true" />
              {map}
            </button>
          </li>
          <li>
            <button type="button" popoverTarget={MISSION_LIST}>
              <Flag aria-hidden="true" />
              {missions.title}
            </button>
          </li>
          <li>
            <button type="button" onClick={onPhoto}>
              <Camera aria-hidden="true" />
              {photo.title}
            </button>
          </li>
          <li>
            <button type="button" role="switch" aria-checked={sounds} onClick={onSound}>
              <Sound aria-hidden="true" />
              {sound}
            </button>
          </li>
        </>
      )}
      <li>
        <button type="button" popoverTarget={HELP}>
          <CircleHelp aria-hidden="true" />
          {help.title}
        </button>
      </li>
    </menu>
  )
}
