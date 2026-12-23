import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { useCountdown } from '@/hooks/useCountdown'
import { useHotkeys } from '@/hooks/useHotkeys'
import { useLatest } from '@/hooks/useLatest'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useTransient } from '@/hooks/useTransient'
import { isFile, isRank, randomColor, type Color, type File, type Square } from '@/lib/chess/square'
import { defaultRng, type Rng } from '@/lib/random'
import {
  IDLE,
  isAnswerCorrect,
  isStepComplete,
  readTypedSquare,
  roundReducer,
  summarizeRound,
  survivalAllowanceMs,
  type ActiveRound,
  type DrillMode,
  type GivenAnswer,
  type Prompt,
  type RoundConfig,
  type SideChoice,
  type TrainerSettings,
} from './model'
import { hasPassedStep, stepAfter, stepById, type PathStepId } from './path'
import { historyStore, pathStore, settingsStore, squareBookStore } from './persistence'
import { loadRealPositions, type RealPositions } from './moveDrill'
import { nextPrompt } from './prompts'
import { coachSquareVoice, type SquareVoice } from './speech'
import { recordAttempts } from './squareStats'
import { appendResult, personalBest } from './stats'

export interface AnswerFeedback {
  square: Square
  correct: boolean
  /** Monotonic counter so identical consecutive answers still re-trigger animations. */
  seq: number
}

export interface CoordinateTrainerDeps {
  rng?: Rng
  now?: () => number
  createId?: () => string
  voice?: SquareVoice
  loadPositions?: () => Promise<RealPositions>
}

const FEEDBACK_MS = 400
/** Long enough to take in the right answer; the round clock keeps running, so a miss costs time. */
const REVEAL_MS = 900

const systemClock = () => Date.now()
const uuid = () => crypto.randomUUID()
const noVoiceOnServer = () => false

const resolveOrientation = (side: SideChoice, rng: Rng): Color =>
  side === 'random' ? randomColor(rng) : side

/** Orchestrates a coordinate drill: settings, round lifecycle, clock, input, voice and history. */
export function useCoordinateTrainer({
  rng = defaultRng,
  now = systemClock,
  createId = uuid,
  voice = coachSquareVoice,
  loadPositions = loadRealPositions,
}: CoordinateTrainerDeps = {}) {
  const [settings, setSettings] = usePersistentState(settingsStore)
  const [history, setHistory] = usePersistentState(historyStore)
  const [book, setBook] = usePersistentState(squareBookStore)
  const [passedSteps, setPassedSteps] = usePersistentState(pathStore)
  const [round, dispatch] = useReducer(roundReducer, IDLE)
  const [idleOrientation, setIdleOrientation] = useState<Color>(() => resolveOrientation(settings.side, rng))
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  /** Bumped to put back a piece the player moved wrongly. */
  const [boardRevision, setBoardRevision] = useState(0)
  const [feedback, showFeedback, clearFeedback] = useTransient<AnswerFeedback>(FEEDBACK_MS)
  const feedbackSeq = useRef(0)
  const positionsRef = useRef<RealPositions | null>(null)
  const voiceReady = useSyncExternalStore(voice.subscribe, voice.isReady, noVoiceOnServer)

  const roundRef = useLatest(round)
  const historyRef = useLatest(history)
  const bookRef = useLatest(book)

  const isRunning = round.status === 'running'
  const orientation: Color =
    round.status === 'running'
      ? round.orientation
      : round.status === 'finished'
        ? round.result.orientation
        : idleOrientation
  // A device without speech can't run the listening drill, even if it was saved on another browser.
  const selectedMode: DrillMode = settings.mode === 'hear' && !voiceReady ? 'find' : settings.mode
  const mode = isRunning ? round.mode : selectedMode

  const speaks =
    selectedMode === 'hear' ||
    (settings.speakAnswers && (selectedMode === 'name' || selectedMode === 'choice'))
  useEffect(() => {
    if (speaks) voice.prepare()
  }, [speaks, voice])

  // Until the collection arrives (or if it can't), the drills use positions built on the spot.
  const showsMoves = selectedMode === 'move' || selectedMode === 'write'
  useEffect(() => {
    if (!showsMoves || positionsRef.current) return
    loadPositions()
      .then((positions) => {
        positionsRef.current = positions
      })
      .catch(() => undefined)
  }, [showsMoves, loadPositions])

  const updateSettings = useCallback(
    (patch: Partial<TrainerSettings>) => {
      setSettings((current) => ({ ...current, ...patch }))
      if (patch.side) setIdleOrientation(resolveOrientation(patch.side, rng))
      if (roundRef.current.status === 'finished') dispatch({ type: 'reset' })
    },
    [setSettings, rng, roundRef],
  )

  const promptAfter = useCallback(
    (current: ActiveRound): Prompt =>
      nextPrompt({
        mode: current.mode,
        focus: current.focus,
        orientation: current.orientation,
        step: current.step,
        positions: positionsRef.current,
        records: bookRef.current[current.mode][current.orientation],
        attempts: current.attempts,
        current: current.target,
        rng,
      }),
    [bookRef, rng],
  )

  const launch = useCallback(
    (config: RoundConfig) => {
      const prompt = nextPrompt({
        mode: config.mode,
        focus: config.focus,
        orientation: config.orientation,
        step: config.step,
        positions: positionsRef.current,
        records: bookRef.current[config.mode][config.orientation],
        attempts: [],
        current: null,
        rng,
      })
      setPendingFile(null)
      clearFeedback()
      dispatch({ type: 'start', config, prompt, now: now() })
    },
    [bookRef, rng, now, clearFeedback],
  )

  const startStep = useCallback(
    (id: PathStepId) =>
      launch({
        mode: 'find',
        orientation: resolveOrientation(settings.side, rng),
        length: 0,
        survival: false,
        focus: 'all',
        showCoordinates: stepById(id).showCoordinates,
        step: id,
      }),
    [launch, settings.side, rng],
  )

  const startRound = useCallback(
    () =>
      launch({
        mode: selectedMode,
        orientation: resolveOrientation(settings.side, rng),
        length: settings.survival ? 0 : settings.length,
        survival: settings.survival,
        focus: settings.focus,
        showCoordinates: settings.showCoordinates,
        step: null,
      }),
    [launch, selectedMode, settings, rng],
  )

  /** After a path step, carries on along the path; otherwise starts a round. */
  const start = useCallback(() => {
    const current = roundRef.current
    const step =
      current.status === 'finished' && current.result.step !== null
        ? stepAfter(current.result.step, current.result.correct)
        : null
    if (step) startStep(step)
    else startRound()
  }, [roundRef, startStep, startRound])

  const finish = useCallback(() => {
    const current = roundRef.current
    if (current.status !== 'running') return
    const result = summarizeRound(current, now(), createId())
    const previousBest = personalBest(historyRef.current, result)
    setHistory((entries) => appendResult(entries, result))
    const { step } = current
    if (step !== null && hasPassedStep(current.correct)) {
      setPassedSteps((steps) => (steps.includes(step) ? steps : [...steps, step]))
    }
    // With the labels showing or the squares limited, answers say little about what the player knows.
    if (!current.showCoordinates && step === null) {
      setBook((entries) => ({
        ...entries,
        [current.mode]: {
          ...entries[current.mode],
          [current.orientation]: recordAttempts(entries[current.mode][current.orientation], current.attempts),
        },
      }))
    }
    setPendingFile(null)
    dispatch({ type: 'finish', result, previousBest })
  }, [roundRef, historyRef, now, createId, setHistory, setBook, setPassedSteps])

  const answer = useCallback(
    (given: GivenAnswer) => {
      const current = roundRef.current
      if (current.status !== 'running' || current.missed !== null) return
      feedbackSeq.current += 1
      showFeedback({
        square: given.square,
        correct: isAnswerCorrect(current, given),
        seq: feedbackSeq.current,
      })
      // Hearing the right name straight after seeing the square ties the two together.
      if (settings.speakAnswers && voiceReady && (current.mode === 'name' || current.mode === 'choice')) {
        voice.say(current.target)
      }
      dispatch({ type: 'answer', ...given, next: promptAfter(current), now: now() })
    },
    [roundRef, showFeedback, promptAfter, now, settings.speakAnswers, voiceReady, voice],
  )

  const playMove = useCallback(
    (from: Square, to: Square) => {
      const current = roundRef.current
      if (current.status === 'running' && !isAnswerCorrect(current, { square: to, from })) {
        setBoardRevision((revision) => revision + 1)
      }
      answer({ square: to, from })
    },
    [roundRef, answer],
  )

  const answerSquare = useCallback((square: Square) => answer({ square }), [answer])

  const answerOption = useCallback(
    (option: string) => {
      const current = roundRef.current
      if (current.status === 'running') answer({ square: current.target, option })
    },
    [roundRef, answer],
  )

  const missed = round.status === 'running' ? round.missed : null
  useEffect(() => {
    if (missed === null) return
    const id = window.setTimeout(() => {
      const current = roundRef.current
      if (current.status !== 'running') return
      if (current.lives === 0 || isStepComplete(current)) finish()
      else dispatch({ type: 'next', prompt: promptAfter(current), now: now() })
    }, REVEAL_MS)
    return () => window.clearTimeout(id)
  }, [missed, roundRef, promptAfter, now, finish])

  const stepComplete = round.status === 'running' && round.missed === null && isStepComplete(round)
  useEffect(() => {
    if (stepComplete) finish()
  }, [stepComplete, finish])

  // `promptedAt` changes with every new question, even if a square comes up again.
  const spokenPrompt =
    round.status === 'running' && round.mode === 'hear' && round.missed === null ? round.promptedAt : null
  useEffect(() => {
    const current = roundRef.current
    if (spokenPrompt !== null && current.status === 'running') voice.say(current.target)
  }, [spokenPrompt, roundRef, voice])

  useEffect(() => {
    if (!isRunning) return
    return () => voice.stop()
  }, [isRunning, voice])

  const repeatSquare = useCallback(() => {
    const current = roundRef.current
    if (current.status === 'running' && current.mode === 'hear' && current.missed === null) {
      voice.say(current.target)
    }
  }, [roundRef, voice])

  const chooseFile = useCallback(
    (file: File) => {
      const current = roundRef.current
      if (current.status === 'running' && current.missed === null) setPendingFile(file)
    },
    [roundRef],
  )

  const chooseRank = useCallback(
    (rank: string) => {
      if (pendingFile === null || !isRank(rank)) return
      answerSquare(`${pendingFile}${rank}`)
      setPendingFile(null)
    },
    [pendingFile, answerSquare],
  )

  const typeSquare = useCallback(
    (text: string) => {
      const { file, square } = readTypedSquare(text)
      if (square) answerSquare(square)
      if (file && !square) chooseFile(file)
      else setPendingFile(null)
    },
    [answerSquare, chooseFile],
  )

  const expire = useCallback(() => {
    const current = roundRef.current
    if (current.status !== 'running') return
    if (current.survival) {
      setPendingFile(null)
      dispatch({ type: 'timeout', now: now() })
    } else {
      finish()
    }
  }, [roundRef, now, finish])

  const remainingMs = useCountdown(
    round.status === 'running' ? round.deadline : null,
    round.status !== 'running'
      ? settings.length * 1000
      : round.survival
        ? survivalAllowanceMs(round.mode, round.correct)
        : round.length * 1000,
    expire,
  )

  useHotkeys((event) => {
    if (round.status !== 'running') {
      if (event.key === ' ' || event.key === 'Enter') {
        // Let focused buttons handle their own activation.
        if (event.target instanceof HTMLButtonElement) return
        event.preventDefault()
        start()
      }
      return
    }
    if (event.key === 'Escape') {
      finish()
      return
    }
    const key = event.key.toLowerCase()
    if (round.mode === 'hear' && key === 'r') {
      repeatSquare()
    } else if (round.mode === 'choice') {
      const choice = round.choices[Number(key) - 1]
      if (choice) answerSquare(choice)
    } else if (round.mode === 'blind') {
      const option = round.quiz?.options[Number(key) - 1]
      if (option) answerOption(option)
    } else if (round.mode === 'name') {
      if (isFile(key)) chooseFile(key)
      else if (isRank(key)) chooseRank(key)
      else if (event.key === 'Backspace') setPendingFile(null)
    }
  })

  const best = useMemo(
    () =>
      personalBest(history, {
        mode: selectedMode,
        orientation,
        length: settings.survival ? 0 : settings.length,
        survival: settings.survival,
        focus: settings.focus,
        showCoordinates: settings.showCoordinates,
        step: null,
      }),
    [
      history,
      selectedMode,
      settings.length,
      settings.survival,
      settings.focus,
      settings.showCoordinates,
      orientation,
    ],
  )

  return {
    settings,
    updateSettings,
    round,
    mode,
    selectedMode,
    voiceReady,
    orientation,
    boardRevision,
    history,
    squareRecords: book[mode][orientation],
    passedSteps,
    best,
    remainingMs,
    feedback,
    pendingFile,
    start,
    startStep,
    finish,
    answerSquare,
    answerOption,
    playMove,
    chooseFile,
    chooseRank,
    typeSquare,
    repeatSquare,
  }
}

export type CoordinateTrainerController = ReturnType<typeof useCoordinateTrainer>
