import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { stockfish } from '@/features/analysis/engine'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import {
  coachAnswersStore,
  coachModelLabel,
  coachSettingsStore,
  QUESTION_LIMIT,
  withAnswer,
  writerChoice,
} from '@/features/coach/persistence'
import { COACH } from '@/features/coach/persona'
import { createWriter } from '@/features/coach/writers'
import { usePersistentState } from '@/hooks/usePersistentState'
import { usePreferences } from '@/preferences/usePreferences'
import {
  ASK_DEPTH,
  askFacts,
  gatherFacts,
  OFF_TOPIC,
  QUICK_QUESTIONS,
  templateAnswer,
  type Analyse,
  type AskPosition,
  type QuickQuestion,
} from '../askViktor'
import styles from './AskViktor.module.css'
import { countUsage } from '@/features/usage/usage'

/** Earlier turns about the same position sent with a question, for follow-ups. */
const CONTEXT_TURNS = 3

interface AskViktorProps {
  gameId: string
  /** The position on the board and how the review judged the move that led to it. */
  position: AskPosition
}

/**
 * Questions to the coach about the position on the review's board (docs/plans/community-and-
 * coach.md, Part 3): quick questions, or any question typed when the player has an AI key. The
 * conversation is kept per game and position, so it is there when the game is reopened.
 */
export function AskViktor({ gameId, position }: AskViktorProps) {
  const [settings] = usePersistentState(coachSettingsStore)
  const [saved] = usePersistentState(coachAnswersStore)
  const { engineStrength } = usePreferences().preferences
  const choice = useMemo(() => writerChoice(settings), [settings])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<{ fen: string; question: string } | null>(null)
  const [error, setError] = useState<{ fen: string; message: string } | null>(null)
  const controller = useRef<AbortController | null>(null)
  const list = useRef<HTMLOListElement>(null)

  // Leaving the review stops paying for an answer nobody will read.
  useEffect(() => () => controller.current?.abort(), [])

  const thread = (saved[gameId] ?? []).filter((entry) => entry.fen === position.fen)
  const asking = pending?.fen === position.fen ? pending : null

  // The newest turn in view, inside the conversation's own scroll.
  const turns = thread.length + (asking ? 1 : 0)
  useEffect(() => {
    const element = list.current
    if (element && turns > 0) element.scrollTop = element.scrollHeight
  }, [turns])

  const ask = async (question: string, quick: QuickQuestion | null) => {
    if (asking || (!choice && quick === null)) return
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    const asked = position
    setError(null)
    setPending({ fen: asked.fen, question })
    const engine = stockfish[engineStrength]
    const analyse: Analyse = (fen, lines) =>
      engine.analyse(fen, { limits: { depth: ASK_DEPTH }, multiPv: lines, signal: abort.signal })
    try {
      const gathered = await gatherFacts(asked, question, analyse)
      let answer: string
      let model: string | null = null
      if (choice) {
        const [{ writeAnswer }, writer] = await Promise.all([
          import('@/features/coach/commentary'),
          createWriter(choice),
        ])
        const { facts, allowedMoves } = askFacts(asked, gathered)
        const earlier = thread
          .slice(-CONTEXT_TURNS)
          .map(({ question: q, answer: a }) => ({ question: q, answer: a }))
        const written = await writeAnswer(writer, {
          question,
          facts,
          allowedMoves,
          earlier,
          signal: abort.signal,
        })
        answer = written.onTopic ? written.answer : OFF_TOPIC
        model = writer.model
        countUsage('coach-asked', '')
      } else {
        answer =
          (quick && templateAnswer(quick, asked, gathered)) ??
          'My built-in notes cannot answer that one here. With an AI key I can say more.'
      }
      coachAnswersStore.set((current) =>
        withAnswer(current, gameId, { fen: asked.fen, question, answer, model, at: Date.now() }),
      )
    } catch (failure) {
      if (abort.signal.aborted) return
      const message = failure instanceof Error ? failure.message : String(failure)
      setError({ fen: asked.fen, message: `I can’t answer that one reliably. ${message}` })
    } finally {
      if (!abort.signal.aborted) setPending(null)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const question = draft.trim().slice(0, QUESTION_LIMIT)
    if (!question) return
    setDraft('')
    void ask(question, null)
  }

  return (
    <section className={styles.card} aria-labelledby="ask-coach">
      <h2 id="ask-coach" className={styles.title}>
        <span className={styles.portrait} aria-hidden="true">
          <CoachPortrait speaking={asking !== null} />
        </span>
        Ask {COACH.name}
      </h2>

      {(thread.length > 0 || asking) && (
        <ol
          ref={list}
          className={styles.thread}
          aria-label={`Your questions to ${COACH.name} about this position`}
        >
          {thread.map((entry) => (
            <li key={entry.at} className={styles.turn}>
              <p className={styles.question}>{entry.question}</p>
              <p className={styles.answer}>{entry.answer}</p>
              {entry.model && <p className={styles.credit}>Written by {coachModelLabel(entry.model)}</p>}
            </li>
          ))}
          {asking && (
            <li className={styles.turn}>
              <p className={styles.question}>{asking.question}</p>
              <p className={styles.thinking} role="status">
                {COACH.name} is looking at the position…
              </p>
            </li>
          )}
        </ol>
      )}
      {error?.fen === position.fen && (
        <p className={styles.error} role="alert">
          {error.message}
        </p>
      )}

      <div className={styles.quick} role="group" aria-label="Quick questions">
        {QUICK_QUESTIONS.map(({ id, label, question }) => (
          <button
            key={id}
            type="button"
            className={styles.chip}
            disabled={asking !== null || (id === 'why' && !position.last)}
            onClick={() => void ask(question, id)}
          >
            {label}
          </button>
        ))}
      </div>

      {choice ? (
        <form className={styles.form} onSubmit={submit}>
          <input
            className={styles.input}
            value={draft}
            maxLength={QUESTION_LIMIT}
            placeholder="Ask about this position…"
            aria-label={`Your question to ${COACH.name}`}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" disabled={asking !== null || !draft.trim()} aria-label="Ask">
            <Send size={16} aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <p className={styles.note}>
          To type your own questions, add an AI key in <Link to="/preferences#coach">Preferences</Link>{' '}
          (Gemini is free to start).
        </p>
      )}
    </section>
  )
}
