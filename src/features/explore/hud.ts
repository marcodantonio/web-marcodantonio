import type { Copy } from '@/i18n/resources'
import type { Hud } from './lib/engine'
import { timeOf } from './lib/scores'

/** Update running games without resetting the countdown animation or the action button. */
export function drawHud(main: HTMLElement, hud: Hud | null, text: Copy['explore']) {
  const panel = main.querySelector<HTMLElement>('[data-part="panel"]')!
  const prompt = main.querySelector<HTMLElement>('[data-part="prompt"]')!
  const game = hud?.game
  panel.hidden = !game
  prompt.hidden = !hud

  if (!hud) {
    panel.replaceChildren()
    return
  }

  const [keys, vehicle] = prompt.querySelectorAll('p')
  keys!.hidden = !!game || hud.moved
  vehicle!.hidden = true

  if (!game && (hud.ride === 'boat' || hud.ride === 'car')) {
    const next = text.hints[hud.ride]

    if (vehicle!.textContent !== next) {
      vehicle!.textContent = next
      vehicle!.getAnimations().forEach((animation) => {
        animation.currentTime = 0
      })
    }

    vehicle!.hidden = false
  }

  const act = prompt.querySelector('button')!
  act.hidden = !hud.action

  if (hud.action && act.lastChild?.textContent !== text.actions[hud.action]) {
    act.replaceChildren(act.querySelector('kbd')!, text.actions[hud.action])
  }

  if (!game) {
    panel.replaceChildren()
    return
  }

  const strong = document.createElement('strong')
  const detail = document.createElement('span')

  if (game.kind === 'race') {
    if (game.count > 0) {
      if (panel.querySelector('[data-part="count"]')?.textContent === String(game.count)) {
        return
      }

      strong.dataset.part = 'count'
      strong.textContent = String(game.count)
      panel.replaceChildren(strong)
      return
    }

    strong.textContent = game.ms < 1200 ? text.race.go : timeOf(game.ms)
    detail.textContent = text.race.lap + ' ' + game.lap + '/' + game.laps
    panel.replaceChildren(strong, detail)

    if (game.best !== null) {
      const best = document.createElement('span')
      best.textContent = text.race.best + ' ' + timeOf(game.best)
      panel.append(best)
    }
  } else if (game.tint) {
    strong.dataset.tint = game.tint
    strong.textContent = text.dance.stand + ' ' + text.dance.tints[game.tint]
    const progress = document.createElement('progress')
    progress.value = game.left
    progress.setAttribute('aria-hidden', 'true')
    detail.textContent = text.dance.round + ' ' + (game.round + 1)
    panel.replaceChildren(strong, progress, detail)
  } else {
    strong.textContent = game.round ? text.dance.well : text.dance.ready
    panel.replaceChildren(strong)
  }
}
