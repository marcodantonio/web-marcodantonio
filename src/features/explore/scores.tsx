import { Button } from '@/components/ui/button'
import { exclusiveAction } from '@/lib/resources/exclusive-action'
import { requestWithTimeout } from '@/lib/http-client'
import { type SubmitEvent, useEffect, useState } from 'react'
import { useLanguage } from '@/contexts/language-context'
import { type Game, type Score, timeOf } from '@/features/explore/lib/scores'
import { load, save } from '@/features/explore/lib/store'

type ScoresProps = { game: Game; /** A new result that the visitor can save. */ value?: number | undefined }

/** The best results of all visitors, and the form for a new one. */
export default function Scores({ game, value }: ScoresProps) {
  const { t } = useLanguage()
  const { scores: text } = t.explore
  const [list, setList] = useState<Score[] | 'loading' | 'off'>('loading')
  const [runSubmission] = useState(exclusiveAction)
  const [sent, setSent] = useState<'no' | 'sending' | 'saved' | 'refused'>('no')
  const show = (result: number) => (game === 'race' ? timeOf(result) : `${result} ${text.rounds}`)

  useEffect(() => {
    const request = new AbortController()

    // A saved result changes the list, so it loads again.
    if (sent === 'no' || sent === 'saved') {
      requestWithTimeout({ signal: request.signal }, (signal) => fetch(`/api/scores?game=${game}`, { signal }))
        .then((answer) => (answer.ok ? (answer.json() as Promise<{ scores: Score[] }>) : Promise.reject(answer.status)))
        .then(({ scores }) => setList(scores))
        .catch(() => !request.signal.aborted && setList('off'))
    }

    return () => request.abort()
  }, [game, sent])

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).toUpperCase()

    await runSubmission(async () => {
      save('name', name)
      setSent('sending')
      const method = 'POST'
      const answer = await requestWithTimeout({ method }, (signal) =>
        fetch('/api/scores', { method: 'POST', body: JSON.stringify({ game, name, value }), signal })
      ).catch(() => null)

      setSent(answer?.ok ? 'saved' : 'refused')
    })
  }

  return (
    <section data-part="scores" aria-label={text[game]}>
      {value !== undefined && sent !== 'saved' && (
        <form onSubmit={send}>
          <label htmlFor="score-name">{text.name}</label>
          <input
            id="score-name"
            name="name"
            required
            minLength={3}
            maxLength={3}
            pattern="[A-Za-z0-9]{3}"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            defaultValue={load('name', '')}
          />
          <Button type="submit" loading={sent === 'sending'}>
            {text.save}
          </Button>
        </form>
      )}
      <p role="status">{sent === 'saved' ? text.saved : sent === 'refused' ? text.refused : ''}</p>
      <h3>{text[game]}</h3>
      {list === 'off' && <p>{text.off}</p>}
      {Array.isArray(list) && !list.length && <p>{text.empty}</p>}
      {Array.isArray(list) && (
        <ol>
          {list.map(({ name, value: result }, i) => (
            <li key={i}>
              <strong>{name}</strong>
              <span>{show(result)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
