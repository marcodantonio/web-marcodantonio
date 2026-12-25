import type { ReactNode } from 'react'
import { useLanguage } from '@/contexts/language-context'
import type { Hud as HudState } from '@/features/explore/lib/engine'
import { timeOf } from '@/features/explore/lib/scores'

type HudProps = { hud: HudState; onAct: () => void }

/** What the visitor needs now: the running game at the top, and a hint and the button for the thing that is near at the bottom. */
export default function Hud({ hud: { action, ride, moved, game }, onAct }: HudProps) {
  const { t } = useLanguage()
  const { hints, race, dance, actions } = t.explore
  const vehicle = ride === 'boat' || ride === 'car' ? ride : null
  let panel: ReactNode = null

  if (game?.kind === 'race') {
    panel =
      game.count > 0 ? (
        <strong data-part="count" key={game.count}>
          {game.count}
        </strong>
      ) : (
        <>
          <strong>{game.ms < 1200 ? race.go : timeOf(game.ms)}</strong>
          <span>
            {race.lap} {game.lap}/{game.laps}
          </span>
          {game.best !== null && (
            <span>
              {race.best} {timeOf(game.best)}
            </span>
          )}
        </>
      )
  } else if (game?.kind === 'dance') {
    panel = game.tint ? (
      <>
        <strong data-tint={game.tint}>
          {dance.stand} {dance.tints[game.tint]}
        </strong>
        <progress value={game.left} aria-hidden="true" />
        <span>
          {dance.round} {game.round + 1}
        </span>
      </>
    ) : (
      <strong>{game.round ? dance.well : dance.ready}</strong>
    )
  }

  return (
    <>
      {panel && <p data-part="panel">{panel}</p>}
      <div data-part="prompt">
        {!game && !moved && (
          <p data-part="hint">
            <span data-for="keys">{hints.keys}</span>
            <span data-for="touch">{hints.touch}</span>
          </p>
        )}
        {/* The key starts the fade again for each vehicle. */}
        {!game && vehicle && (
          <p key={vehicle} data-part="hint" data-brief="">
            {hints[vehicle]}
          </p>
        )}
        {action && (
          <button type="button" data-part="act" onClick={onAct}>
            <kbd aria-hidden="true">E</kbd>
            {actions[action]}
          </button>
        )}
      </div>
    </>
  )
}
