import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { preinit } from 'react-dom'
import { decodeHttpError } from '@/lib/http-client'
import { isInputChoice, isInputObject } from '@/lib/input-validation'
import { ArrowUp } from '@/components/ui/icons'
import Guard, { type GuardHandle } from '@/components/guard'
import ElasticTitle from '@/features/stage/elastic-title'
import type { ErrorCode } from '@/i18n'
import { useLanguage } from '@/contexts/language-context'
import { TEXT_SIDE } from '@/features/stage/lib/palette'
import { pulseStage, stageSignal } from '@/features/stage/lib/signal'
import motionStyles from '@/styles/interface-motion.css?url&no-inline'

type Message = { from: 'visitor' | 'marco'; text: string }

/** Keep the indicator next to its question until the answer fades in. */
export default function Ask() {
  preinit(motionStyles, { as: 'style' })
  const { t, lang } = useLanguage()
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState('')
  const [phase, setPhase] = useState<'idle' | 'waiting' | 'leaving'>('idle')
  const waiting = phase === 'waiting'
  const indicator = useRef<HTMLParagraphElement>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const guardRef = useRef<GuardHandle>(null)

  useLayoutEffect(() => {
    if (phase !== 'leaving') {
      return
    }

    // A reduced-motion change cancels a running transition. A quick reply may skip it altogether.
    const fade = indicator.current?.getAnimations()[0]
    let current = true
    const remove = () => {
      if (current) {
        setPhase('idle')
      }
    }

    void (fade?.finished ?? Promise.resolve()).then(remove, remove)

    return () => {
      current = false
    }
  }, [phase])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [messages, waiting])

  useEffect(() => {
    stageSignal.busy = waiting

    return () => {
      stageSignal.busy = false
    }
  }, [waiting])

  async function request(text: string): Promise<{ answer?: string; error?: ErrorCode }> {
    const turnstileToken = await guardRef.current!.getToken().catch(() => null)

    if (!turnstileToken) {
      return { error: 'security' }
    }

    try {
      const response = await fetch('/api/personai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, lang, turnstileToken }),
      })

      const result: unknown = await response.json()

      if (response.ok && isInputObject(result) && typeof result['answer'] === 'string') {
        return { answer: result['answer'] }
      }

      const code = decodeHttpError(result)?.code

      return { error: isInputChoice(code, ['security', 'invalid', 'limit', 'failed']) ? code : 'failed' }
    } catch {
      return { error: 'offline' }
    }
  }

  async function send(text: string) {
    if (!text.trim() || waiting) {
      return
    }

    const say = (message: Message) => setMessages((now) => [...now, message])

    say({ from: 'visitor', text })
    setQuestion('')
    setPhase('waiting')
    pulseStage()

    const { answer, error } = await request(text)

    say({ from: 'marco', text: answer ?? t.errors[error ?? 'failed'] })
    pulseStage()
    setPhase('leaving')
  }

  return (
    <section data-chapter="ask" id="ask" aria-labelledby="ask-title">
      <div data-part="sheet" data-side={TEXT_SIDE.ask}>
        <ElasticTitle id="ask-title" text={t.ask.title} />
        <p key={lang} data-part="copy" data-size="large">
          {t.ask.sub}
        </p>
        <div ref={logRef} data-part="log" role="log" aria-live="polite" data-lenis-prevent>
          {messages.map((message, index) => (
            <Fragment key={index}>
              <p data-from={message.from}>{message.text}</p>
              {phase !== 'idle' && message.from === 'visitor' && index >= messages.length - 2 && (
                <p
                  ref={indicator}
                  data-from="marco"
                  data-waiting
                  data-leaving={phase === 'leaving' || undefined}
                  aria-hidden="true"
                >
                  <i />
                  <i />
                  <i />
                </p>
              )}
            </Fragment>
          ))}
        </div>
        {messages.length === 0 && (
          <ul data-part="prompts">
            {t.ask.chips.map((chip) => (
              <li key={chip}>
                <button type="button" onClick={() => send(chip)}>
                  {chip}
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          data-part="ask-form"
          onFocus={() => guardRef.current?.prepare()}
          onSubmit={(event) => {
            event.preventDefault()
            void send(question)
          }}
        >
          <input
            name="question"
            aria-label={t.ask.placeholder}
            placeholder={t.ask.placeholder}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={500}
            autoComplete="off"
          />
          <button type="submit" disabled={waiting || !question.trim()} aria-label={t.ask.send}>
            <ArrowUp aria-hidden="true" />
          </button>
        </form>
        <Guard id="ask-guard" action="personai" ref={guardRef} />
      </div>
    </section>
  )
}
