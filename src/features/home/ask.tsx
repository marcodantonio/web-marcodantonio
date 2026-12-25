import { useEffect, useRef, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import Guard, { type GuardHandle } from '@/components/guard'
import ElasticTitle from '@/features/stage/elastic-title'
import type { ErrorCode } from '@/i18n'
import { useLanguage } from '@/contexts/language-context'
import { TEXT_SIDE } from '@/features/stage/lib/palette'
import { pulseStage, stageSignal } from '@/features/stage/lib/signal'

type Message = { from: 'visitor' | 'marco'; text: string }

export default function Ask() {
  const { t, lang } = useLanguage()
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState('')
  const [waiting, setWaiting] = useState(false)
  const logRef = useRef<HTMLDivElement>(null)
  const guardRef = useRef<GuardHandle>(null)

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [messages, waiting])

  useEffect(() => {
    stageSignal.busy = waiting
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

      return await response.json()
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
    setWaiting(true)
    pulseStage()

    const { answer, error } = await request(text)

    say({ from: 'marco', text: answer ?? t.errors[error ?? 'failed'] })
    pulseStage()
    setWaiting(false)
  }

  return (
    <section data-chapter="ask" id="ask" aria-labelledby="ask-title">
      <div data-part="sheet" data-side={TEXT_SIDE.ask}>
        <ElasticTitle id="ask-title" text={t.ask.title} />
        <p key={lang} data-part="copy" data-size="large">
          {t.ask.sub}
        </p>
        <MotionConfig reducedMotion="user">
          <div ref={logRef} data-part="log" role="log" aria-live="polite" data-lenis-prevent>
            <AnimatePresence initial={false}>
              {messages.map((message, index) => (
                <motion.p
                  key={index}
                  data-from={message.from}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  {message.text}
                </motion.p>
              ))}
              {waiting && (
                <motion.p
                  key="waiting"
                  data-from="marco"
                  data-waiting
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <i />
                  <i />
                  <i />
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </MotionConfig>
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
        <Guard id="ask-guard" ref={guardRef} />
      </div>
    </section>
  )
}
