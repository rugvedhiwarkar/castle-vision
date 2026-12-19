import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePersistentState } from '@/hooks/usePersistentState'
import { coachNotesStore, coachSettingsStore, withNote, writerChoice, type CoachNote } from './persistence'
import { createWriter } from './writers'

/** What a note asks the coach's AI to write: an explanation of a positional slip. */
export interface SlipQuestion {
  facts: object
  allowedMoves: readonly string[]
}

export interface CoachNoteState {
  /** The AI's text once written, remembered under the key. */
  note: CoachNote | null
  writing: boolean
  error: string | null
  /** Whether an AI key (Gemini or Claude) is set, so the coach can write. */
  canAsk: boolean
  ask: (question: SlipQuestion) => void
}

/**
 * One short explanation the coach writes on request and keeps under `key`, so the same
 * question is never paid for twice.
 */
export function useCoachNote(key: string): CoachNoteState {
  const [settings] = usePersistentState(coachSettingsStore)
  const [notes] = usePersistentState(coachNotesStore)
  const [writing, setWriting] = useState<string | null>(null)
  const [error, setError] = useState<{ key: string; message: string } | null>(null)
  const controller = useRef<AbortController | null>(null)

  // Leaving the page stops paying for text nobody will read; stepping to another move does not.
  useEffect(() => () => controller.current?.abort(), [])

  const choice = useMemo(() => writerChoice(settings), [settings])
  const ask = useCallback(
    (question: SlipQuestion) => {
      if (!choice) return
      controller.current?.abort()
      const abort = new AbortController()
      controller.current = abort
      setError(null)
      setWriting(key)
      Promise.all([import('./commentary'), createWriter(choice)])
        .then(async ([{ writeSlipExplanation }, writer]) => ({
          text: await writeSlipExplanation(writer, { ...question, signal: abort.signal }),
          model: writer.model,
        }))
        .then(
          ({ text, model }) => {
            coachNotesStore.set((current) => withNote(current, key, { text, model, at: Date.now() }))
            setWriting((current) => (current === key ? null : current))
          },
          (failure: unknown) => {
            if (abort.signal.aborted) return
            setWriting((current) => (current === key ? null : current))
            setError({ key, message: failure instanceof Error ? failure.message : String(failure) })
          },
        )
    },
    [key, choice],
  )

  return {
    note: notes[key] ?? null,
    writing: writing === key,
    error: error?.key === key ? error.message : null,
    canAsk: choice !== null,
    ask,
  }
}
