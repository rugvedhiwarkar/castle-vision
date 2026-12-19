import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import type { MovableConfig, SquareHighlight } from '@/components/chessboard/Chessboard'
import { focusKind, isNextKey } from '@/hooks/nextKey'
import { useHotkeys } from '@/hooks/useHotkeys'
import { isPromotion, legalDestinations } from '@/lib/chess/position'
import type { Color, Square } from '@/lib/chess/square'
import type { PromotionPiece, UciMove } from '@/lib/chess/uci'
import {
  boardView,
  canHint,
  buildLesson,
  currentBeat,
  currentChoices,
  guessResult,
  initialLessonState,
  lessonGrade,
  lessonReducer,
  readingMs,
  transcript,
  waitingFor,
  type Lesson,
  type LessonAction,
  type LessonState,
} from './lesson'
import { SILENT, type VoiceManifest } from './coachVoice'
import type { LessonMode } from './paths'
import { useCoachVoice } from './useCoachVoice'
import { memoryStore, openingSettingsStore } from './persistence'
import { openingCards } from './courses'
import { newAllowance, type MemoryBook } from './progress'
import type { CompiledChapter } from './repertoire'
import { review } from './srs'

/** Pause before a move the coach doesn't comment on gives way to the next one. */
const AUTO_ADVANCE_MS = 550
/** Breath between the end of one spoken line and the next, as a teacher would leave. */
const AFTER_SPEECH_MS = 700
/** If a recording never starts (blocked audio, slow load), stop waiting for it after the reading time plus this. */
const SPEECH_GRACE_MS = 4_000

const isLearnt = (memory: MemoryBook, cardIds: readonly string[]) => cardIds.every((id) => id in memory)

/**
 * Builds the lesson once, from the memory at the time it opens: "continue" skips lines
 * whose moves are all learnt (or replays everything when nothing is left to learn).
 */
function openLesson(chapter: CompiledChapter, mode: LessonMode): Lesson {
  const all = buildLesson(chapter)
  if (mode === 'replay') return all
  const memory = memoryStore.get()
  const unlearnt = new Set(
    all.segments.filter((segment) => !isLearnt(memory, segment.cardIds)).map((segment) => segment.line.id),
  )
  return unlearnt.size === 0 ? all : buildLesson(chapter, (line) => unlearnt.has(line.id))
}

let openingIds: ReadonlySet<string> | null = null

/** Whether moving on to the next line should wait: it has new moves and today's are used up. */
function limitReached(lesson: Lesson, state: LessonState): boolean {
  const next = lesson.segments[state.segment + 1]
  if (!next) return false
  const memory = memoryStore.get()
  if (isLearnt(memory, next.cardIds)) return false
  // The allowance paces memorising repertoires, so only opening moves count against it.
  openingIds ??= new Set(openingCards().map((card) => card.id))
  return newAllowance(openingSettingsStore.get().newPerDay, memory, Date.now(), openingIds) === 0
}

/** Drives a lesson: board input, hints, automatic replies and saving each learnt move. */
export interface LessonVoice {
  enabled: boolean
  manifest: VoiceManifest
  volume: number
  /** Move on from talk by itself once it has been said or read, instead of waiting for Next. */
  autoContinue: boolean
  /** Whether the daily allowance of new moves applies (repertoires; not lesson courses). */
  limited?: boolean
}

export function useLesson(
  chapter: CompiledChapter,
  side: Color,
  mode: LessonMode,
  { autoContinue, limited = true, ...voiceOptions }: LessonVoice = {
    enabled: false,
    manifest: SILENT,
    volume: 0,
    autoContinue: false,
  },
) {
  const [lesson] = useState(() => openLesson(chapter, mode))
  const [state, dispatch] = useReducer(
    (current: LessonState, action: LessonAction) => lessonReducer(lesson, current, action),
    lesson,
    initialLessonState,
  )
  /** Bumped to snap the board back after a wrong move. */
  const [revision, setRevision] = useState(0)
  const [learntNow, setLearntNow] = useState(0)

  const waiting = waitingFor(lesson, state)
  const board = useMemo(() => boardView(lesson, state, side), [lesson, state, side])
  const highlights = useMemo<ReadonlyMap<Square, SquareHighlight>>(
    () => new Map((board?.squares ?? []).map((square) => [square, 'mention'])),
    [board],
  )
  const bubbles = useMemo(() => transcript(lesson, state), [lesson, state])
  const latest = bubbles.at(-1)?.text ?? ''
  const voice = useCoachVoice({ ...voiceOptions, text: latest || null })

  const next = useCallback(
    () => dispatch({ type: 'next', limitReached: limited && limitReached(lesson, state) }),
    [lesson, state, limited],
  )

  useEffect(() => {
    // Moves on only once the coach has finished speaking.
    if (waiting !== 'auto' || voice.speaking) return
    const id = window.setTimeout(next, AUTO_ADVANCE_MS)
    return () => window.clearTimeout(id)
  }, [waiting, next, voice.speaking])

  useEffect(() => {
    // Talk flows on like a lecture: after the coach finishes the line, or after time to read it.
    if (waiting !== 'next' || !autoContinue || voice.speaking) return
    const delay = !voice.reading
      ? readingMs(latest)
      : voice.finished
        ? AFTER_SPEECH_MS
        : readingMs(latest) + SPEECH_GRACE_MS
    const id = window.setTimeout(next, delay)
    return () => window.clearTimeout(id)
  }, [waiting, autoContinue, voice.speaking, voice.reading, voice.finished, latest, next])

  /** A pawn move onto the last rank waits here until the player picks the piece. */
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)

  const commit = useCallback(
    (from: Square, to: Square, promotion?: PromotionPiece) => {
      const beat = currentBeat(lesson, state)
      if (beat?.kind !== 'play' || state.solved) return
      const expected = beat.move.uci
      const move: UciMove = promotion ? { from, to, promotion } : { from, to }
      // Any move answers a guess; the master's move is then played whatever was guessed.
      const guessed = beat.mode === 'guess' ? guessResult(beat, move) : null
      const correct =
        guessed !== null || (expected.from === from && expected.to === to && expected.promotion === promotion)
      if (correct) {
        // Only the first time a move is learnt seeds its memory; replays leave the schedule alone.
        if (!(beat.cardId in memoryStore.get())) {
          const grade = guessed
            ? guessed === 'master'
              ? 'good'
              : 'hard'
            : lessonGrade(state.mistakes, state.hint)
          const memory = review(undefined, grade, Date.now())
          memoryStore.set((book) => ({ ...book, [beat.cardId]: memory }))
          setLearntNow((count) => count + 1)
        }
      } else {
        setRevision((value) => value + 1)
      }
      dispatch({ type: 'move', move })
    },
    [lesson, state],
  )

  // Promotions ask for the piece: in an endgame the right choice can be a rook, not a queen.
  const play = useCallback(
    (from: Square, to: Square) => {
      const beat = currentBeat(lesson, state)
      if (beat?.kind !== 'play' || state.solved) return
      if (isPromotion(beat.move.fenBefore, from, to)) setPendingPromotion({ from, to })
      else commit(from, to)
    },
    [lesson, state, commit],
  )

  const promote = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion) return
      setPendingPromotion(null)
      commit(pendingPromotion.from, pendingPromotion.to, piece)
    },
    [pendingPromotion, commit],
  )

  // Cancelling re-syncs the board, snapping the dragged pawn back.
  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null)
    setRevision((value) => value + 1)
  }, [])

  const hint = useCallback(() => dispatch({ type: 'hint' }), [])
  const choose = useCallback((index: number) => dispatch({ type: 'choose', index }), [])
  const back = useCallback(() => dispatch({ type: 'back' }), [])
  const restartLine = useCallback(() => dispatch({ type: 'restartLine' }), [])
  const resume = useCallback(() => dispatch({ type: 'resume' }), [])

  useHotkeys((event) => {
    if (isNextKey(event.key, focusKind(event.target)) && waiting === 'next') {
      event.preventDefault()
      next()
    } else if (event.key === 'ArrowLeft') {
      back()
    } else if (event.key.toLowerCase() === 'h' && waiting === 'move') {
      hint()
    }
  })

  const fen = board?.fen
  const movable = useMemo<MovableConfig | null>(
    () =>
      waiting === 'move' && fen && !pendingPromotion ? { color: side, dests: legalDestinations(fen) } : null,
    [waiting, fen, side, pendingPromotion],
  )

  return {
    lesson,
    state,
    waiting,
    board,
    highlights,
    movable,
    revision,
    bubbles,
    segment: lesson.segments[state.segment],
    learntNow,
    voice,
    next,
    play,
    pendingPromotion,
    promote,
    cancelPromotion,
    hint,
    canHint: canHint(lesson, state),
    choices: currentChoices(lesson, state),
    choose,
    back,
    restartLine,
    resume,
  }
}
