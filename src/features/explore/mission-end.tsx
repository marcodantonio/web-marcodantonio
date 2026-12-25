import Modal from '@/features/explore/modal'
import { useLanguage } from '@/contexts/language-context'
import { type MissionId, MISSIONS } from '@/features/explore/lib/missions'
import { homePath } from '@/lib/locale'

/** The end of a mission: the project that it is about. */
export default function MissionEnd({ id, onClose }: { id: MissionId; onClose: () => void }) {
  const { lang, t } = useLanguage()
  const { missions, close } = t.explore
  const project = t.projects.items[MISSIONS.indexOf(id)]

  return (
    <Modal title={missions.end} onClose={onClose}>
      <h3>{project?.title}</h3>
      <p>{project?.description}</p>
      <p>{project?.output}</p>
      <menu>
        <li>
          <button type="button" data-part="action" data-tone="quiet" onClick={onClose}>
            {close}
          </button>
        </li>
        <li>
          <a data-part="action" href={`${homePath(lang)}#projects`}>
            {missions.more}
          </a>
        </li>
      </menu>
    </Modal>
  )
}
