import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePersistentState } from '@/hooks/usePersistentState'
import type { WeekFacts } from './facts'
import { coachNotesStore, coachSettingsStore, withNote, writerChoice } from './persistence'
import { weekTemplate } from './templates'
import { createWriter } from './writers'

export type CommentaryState =
  | { phase: 'template' }
  | { phase: 'writing'; draft: string }
  | { phase: 'ai'; model: string; at: number }
  | { phase: 'error'; message: string }

export interface Commentary {
  text: string
  state: CommentaryState
  /** Whether an AI key (Gemini or Claude) is set, so the coach can write. */
  canAsk: boolean
  ask: () => void
}

/**
 * The coach's written report on one subject: the AI's, once asked for and remembered under
 * `key`, and otherwise the rule-written template. Asking again replaces the saved text.
 */
export function useCommentary(key: string, facts: WeekFacts | null): Commentary {
  const [settings] = usePersistentState(coachSettingsStore)
  const [notes] = usePersistentState(coachNotesStore)
  const [writing, setWriting] = useState<{ key: string; draft: string } | null>(null)
  const [error, setError] = useState<{ key: string; message: string } | null>(null)
  const controller = useRef<AbortController | null>(null)

  // A page left mid-write stops paying for text nobody will read.
  useEffect(() => () => controller.current?.abort(), [])

  const choice = useMemo(() => writerChoice(settings), [settings])
  const ask = useCallback(() => {
    if (!facts || !choice) return
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    setError(null)
    setWriting({ key, draft: '' })
    Promise.all([import('./commentary'), createWriter(choice)])
      .then(async ([{ writeCommentary }, writer]) => ({
        text: await writeCommentary(writer, {
          facts,
          signal: abort.signal,
          onText: (draft) => setWriting({ key, draft }),
        }),
        model: writer.model,
      }))
      .then(
        ({ text, model }) => {
          coachNotesStore.set((current) => withNote(current, key, { text, model, at: Date.now() }))
          setWriting(null)
        },
        (failure: unknown) => {
          if (abort.signal.aborted) return
          setWriting(null)
          setError({ key, message: failure instanceof Error ? failure.message : String(failure) })
        },
      )
  }, [facts, key, choice])

  const template = facts ? weekTemplate(facts) : ''
  const note = notes[key]
  const canAsk = choice !== null && facts !== null

  if (writing?.key === key)
    return { text: writing.draft, state: { phase: 'writing', draft: writing.draft }, canAsk, ask }
  if (error?.key === key)
    return { text: note?.text ?? template, state: { phase: 'error', message: error.message }, canAsk, ask }
  if (note) return { text: note.text, state: { phase: 'ai', model: note.model, at: note.at }, canAsk, ask }
  return { text: template, state: { phase: 'template' }, canAsk, ask }
}
