import type { Language } from '@/i18n'
import type { Copy } from '@/i18n/resources'
import { homePath } from '@/lib/locale'
import { type Game, timeOf } from './lib/scores'
import { MISSIONS, type MissionId } from './lib/missions'
import { bindScores } from './scores'

function dialog(main: HTMLElement, title: string, signal: AbortSignal, dispose?: () => void) {
  const node = document.createElement('dialog')
  node.dataset.part = 'result'
  const heading = document.createElement('h2')
  heading.id = 'result-title-' + main.querySelectorAll('dialog').length
  heading.textContent = title
  node.setAttribute('aria-labelledby', heading.id)
  const menu = document.createElement('menu')
  node.append(heading, menu)
  main.append(node)
  function close() {
    if (!node.isConnected) {
      return
    }

    signal.removeEventListener('abort', close)
    node.close()
    node.remove()
    dispose?.()
  }

  signal.addEventListener('abort', close, { once: true })
  node.oncancel = (event) => {
    event.preventDefault()
    close()
  }

  function action(label: string, target: string | (() => void), quiet = true) {
    const item = document.createElement('li')
    const control = typeof target === 'string' ? document.createElement('a') : document.createElement('button')

    if (control instanceof HTMLAnchorElement) {
      control.href = String(target)
    } else if (typeof target === 'function') {
      control.type = 'button'
      control.onclick = target
    }

    control.dataset.part = 'action'

    if (quiet) {
      control.dataset.tone = 'quiet'
    }

    control.textContent = label
    item.append(control)
    menu.append(item)

    return control
  }

  return { node, menu, action, close }
}

/** An accessible native modal owns the optional leaderboard submission. */
export function showResult(
  main: HTMLElement,
  text: Copy['explore'],
  game: Game,
  value: number,
  again: () => void,
  signal: AbortSignal
) {
  const output = document.createElement('output')
  output.textContent = game === 'race' ? timeOf(value) : value + ' ' + text.scores.rounds
  const section = document.createElement('section')
  const stop = bindScores(section, game, text.scores, value > 0 ? value : undefined)
  const modal = dialog(main, text[game].title, signal, stop)
  modal.menu.before(output, section)
  modal.action(text.close, modal.close)

  if (game === 'dance') {
    modal.action(
      text.scores.again,
      () => {
        modal.close()
        again()
      },
      false
    )
  }

  modal.node.showModal()
}

/** Link the completed mission back to its project. */
export function showMission(main: HTMLElement, t: Copy, lang: Language, id: MissionId, signal: AbortSignal) {
  const project = t.projects.items[MISSIONS.indexOf(id)]
  const modal = dialog(main, t.explore.missions.end, signal)
  const heading = document.createElement('h3')
  heading.textContent = project?.title ?? ''
  modal.menu.before(heading)

  for (const line of [project?.description, project?.output]) {
    const p = document.createElement('p')
    p.textContent = line ?? ''
    modal.menu.before(p)
  }

  modal.action(t.explore.close, modal.close)
  modal.action(t.explore.missions.more, homePath(lang) + '#projects', false)
  modal.node.showModal()
}

/** Keep the photograph local and revoke its object URL on all close paths. */
export function startCamera(
  main: HTMLElement,
  text: Copy['explore']['photo'],
  take: () => Promise<Blob | null>,
  leave: () => void,
  signal: AbortSignal
) {
  const camera = main.querySelector<HTMLTemplateElement>('template[data-camera]')!
  main.append(document.importNode(camera.content, true))
  const panel = main.querySelector<HTMLElement>('[data-part="camera"]')!
  const [capture, exit] = panel.querySelectorAll('button')
  let preview: ReturnType<typeof dialog> | undefined
  const key = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !preview) {
      leave()
    }
  }

  window.addEventListener('keydown', key, { signal })
  exit!.onclick = leave
  capture!.onclick = async () => {
    capture!.disabled = true
    const blob = await take().catch(() => null)
    capture!.disabled = false

    if (!blob || !panel.isConnected) {
      return
    }

    const file = new File([blob], 'marcodantonio-esplora.jpg', { type: blob.type })
    const url = URL.createObjectURL(file)
    preview = dialog(main, text.ready, signal, () => {
      URL.revokeObjectURL(url)
      preview = undefined
    })
    const img = document.createElement('img')
    img.src = url
    img.alt = text.picture
    preview.menu.before(img)
    preview.action(text.again, preview.close)

    if (navigator.canShare?.({ files: [file] })) {
      preview.action(text.share, () => void navigator.share({ files: [file] }).catch(() => undefined))
    }

    const download = preview.action(text.save, url, false) as HTMLAnchorElement
    download.download = file.name
    preview.node.showModal()
  }

  return () => {
    preview?.close()
    panel.remove()
    window.removeEventListener('keydown', key)
  }
}
