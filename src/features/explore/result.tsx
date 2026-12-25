import Modal from '@/features/explore/modal'
import Scores from '@/features/explore/scores'
import { useLanguage } from '@/contexts/language-context'
import { type Game, timeOf } from '@/features/explore/lib/scores'

type ResultProps = { game: Game; value: number; onClose: () => void; onAgain: () => void }

/** The end of a game: the result, the form for the list, and one more try. */
export default function Result({ game, value, onClose, onAgain }: ResultProps) {
  const { t } = useLanguage()
  const { race, dance, scores, close } = t.explore

  return (
    <Modal title={game === 'race' ? race.title : dance.title} onClose={onClose}>
      <output>{game === 'race' ? timeOf(value) : `${value} ${scores.rounds}`}</output>
      {/* A dance without one good round is not a result. */}
      <Scores game={game} value={value > 0 ? value : undefined} />
      <menu>
        <li>
          <button type="button" data-part="action" data-tone="quiet" onClick={onClose}>
            {close}
          </button>
        </li>
        {game === 'dance' && (
          <li>
            <button type="button" data-part="action" onClick={onAgain}>
              {scores.again}
            </button>
          </li>
        )}
      </menu>
    </Modal>
  )
}
