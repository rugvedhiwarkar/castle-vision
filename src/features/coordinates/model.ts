import { isFile, isRank, type Color, type File, type Square } from '@/lib/chess/square'
import type { DrillMove } from './moveDrill'
import { acceptedSquares, PATH_QUESTIONS, type AskFor, type PathStepId } from './path'
import { matchesAnswer, type SquareQuiz } from './quiz'

/**
 * `find`: a square is written, the player clicks it. `hear`: a square is spoken, the player clicks it.
 * `name`: a square is highlighted, the player types it. `choice`: the same, picking from four names.
 * `move`: a move such as Nxe8 is written, the player plays it on the board.
 * `write`: a move is shown with an arrow, the player types its notation.
 * `blind`: questions about squares, answered with no board on screen.
 */
export const DRILL_MODES = ['find', 'hear', 'name', 'choice', 'move', 'write', 'blind'] as const
export type DrillMode = (typeof DRILL_MODES)[number]

/** The folding panels beside a round; only one is open at a time. */
export const ROUND_FOLDS = 'coordinate-round'

export const DRILL_LABELS: Readonly<Record<DrillMode, string>> = {
  find: 'Find',
  hear: 'Hear',
  name: 'Name',
  choice: 'Choice',
  move: 'Moves',
  write: 'Write',
  blind: 'Blind',
}

export const SIDE_CHOICES = ['white', 'black', 'random'] as const
export type SideChoice = (typeof SIDE_CHOICES)[number]

/** Round length in seconds; `0` is an untimed practice round. */
export const ROUND_LENGTHS = [30, 60, 0] as const
export type RoundLength = (typeof ROUND_LENGTHS)[number]

/** `weak` asks the squares the player misses or is slow on more often. */
export const TARGET_FOCUSES = ['all', 'weak'] as const
export type TargetFocus = (typeof TARGET_FOCUSES)[number]

/**
 * How a round was scored. `retry` rounds (before November 2026) let a player keep guessing
 * at no cost to the score, so they never count towards today's personal bests.
 */
export const SCORING_RULES = ['retry', 'one-try'] as const
export type ScoringRule = (typeof SCORING_RULES)[number]
export const CURRENT_SCORING: ScoringRule = 'one-try'

export const isTimed = (length: RoundLength): boolean => length > 0

/** Survival rounds last as long as the player's lives, each square on its own short clock. */
export const SURVIVAL_LIVES = 3
const SURVIVAL_START_MS: Readonly<Record<DrillMode, number>> = {
  find: 5000,
  hear: 6000,
  name: 6000,
  choice: 5000,
  move: 10_000,
  write: 14_000,
  blind: 7000,
}
const SURVIVAL_SPEEDUP = 0.03
const SURVIVAL_FLOOR = 0.3

/** Time for the next square: 3% less per point scored, down to 30% of the starting time. */
export const survivalAllowanceMs = (mode: DrillMode, correct: number): number =>
  Math.round(SURVIVAL_START_MS[mode] * Math.max(SURVIVAL_FLOOR, 1 - SURVIVAL_SPEEDUP * correct))

export interface TrainerSettings {
  mode: DrillMode
  side: SideChoice
  length: RoundLength
  survival: boolean
  focus: TargetFocus
  showCoordinates: boolean
  /** Says the right square after each answer in the drills that test its name. */
  speakAnswers: boolean
}

export const DEFAULT_SETTINGS: TrainerSettings = {
  mode: 'find',
  side: 'white',
  length: 30,
  survival: false,
  focus: 'all',
  showCoordinates: false,
  speakAnswers: true,
}

/** The parameters that make two rounds comparable for personal bests. */
export interface RoundConfig {
  mode: DrillMode
  orientation: Color
  length: RoundLength
  survival: boolean
  focus: TargetFocus
  showCoordinates: boolean
  /** The beginner-path step this round plays, if any. */
  step: PathStepId | null
}

/** Rounds with a fixed challenge, whose scores can be compared. */
export const isRanked = ({ length, survival }: Pick<RoundConfig, 'length' | 'survival'>): boolean =>
  survival || isTimed(length)

export interface RoundResult extends RoundConfig {
  id: string
  startedAt: number
  finishedAt: number
  correct: number
  mistakes: number
  scoring: ScoringRule
}

/** What the player is asked next; everything but `target` only applies to its own drill. */
export interface Prompt {
  target: Square
  /** Whether only `target` will do, or any square on its file or rank. */
  ask: AskFor
  choices: readonly Square[]
  move: DrillMove | null
  quiz: SquareQuiz | null
}

/** An answer: a square, with where a played move started or which option was picked. */
export interface GivenAnswer {
  square: Square
  from?: Square | undefined
  option?: string | undefined
}

/** One answered prompt: the square asked, how long it took and whether it was right. */
export interface Attempt {
  square: Square
  ms: number
  correct: boolean
}

export interface ActiveRound extends RoundConfig, Prompt {
  status: 'running'
  startedAt: number
  /** Epoch ms when the round ends, or in survival when this square's time is up. */
  deadline: number | null
  /** Lives left in a survival round; `null` in every other round. */
  lives: number | null
  /** When the current target was first shown. */
  promptedAt: number
  /** The wrong answer being corrected; the round waits on `next` while it is set. */
  missed: Square | null
  /** The option picked in that wrong answer, in drills that offer options of their own. */
  chosen: string | null
  correct: number
  mistakes: number
  attempts: readonly Attempt[]
}

export type RoundState =
  { status: 'idle' } | ActiveRound | { status: 'finished'; result: RoundResult; previousBest: number | null }

export type RoundAction =
  | { type: 'start'; config: RoundConfig; prompt: Prompt; now: number }
  | (GivenAnswer & { type: 'answer'; next: Prompt; now: number })
  | { type: 'next'; prompt: Prompt; now: number }
  /** A survival square ran out of time. */
  | { type: 'timeout'; now: number }
  | { type: 'finish'; result: RoundResult; previousBest: number | null }
  | { type: 'reset' }

export const IDLE: RoundState = { status: 'idle' }

/** In the `move` drill the right square isn't enough: the right piece must go there. */
export function isAnswerCorrect(round: ActiveRound, { square, from, option }: GivenAnswer): boolean {
  if (round.quiz) return matchesAnswer(round.quiz, option)
  if (round.move) return round.target === square && round.move.from === from
  return acceptedSquares(round.ask, round.target).includes(square)
}

/** A beginner-path step ends after a set number of questions. */
export const isStepComplete = (round: ActiveRound): boolean =>
  round.step !== null && round.attempts.length >= PATH_QUESTIONS

/** Reads what has been typed so far: a file, then a whole square. Anything else is ignored. */
export function readTypedSquare(text: string): { file: File | null; square: Square | null } {
  const typed = text.trim().toLowerCase()
  const file = typed.charAt(0)
  const rank = typed.charAt(1)
  if (!isFile(file)) return { file: null, square: null }
  return { file, square: isRank(rank) ? `${file}${rank}` : null }
}

const isExpired = (round: ActiveRound, now: number): boolean =>
  round.deadline !== null && now >= round.deadline

const survivalDeadline = (mode: DrillMode, correct: number, now: number): number =>
  now + survivalAllowanceMs(mode, correct)

const loseLife = ({ lives }: ActiveRound): number | null => (lives === null ? null : Math.max(0, lives - 1))

/** Pure state machine for a single drill round; randomness and time arrive via actions. */
export function roundReducer(state: RoundState, action: RoundAction): RoundState {
  switch (action.type) {
    case 'start': {
      const { config, prompt, now } = action
      return {
        status: 'running',
        ...config,
        ...prompt,
        startedAt: now,
        deadline: config.survival
          ? survivalDeadline(config.mode, 0, now)
          : isTimed(config.length)
            ? now + config.length * 1000
            : null,
        lives: config.survival ? SURVIVAL_LIVES : null,
        promptedAt: now,
        missed: null,
        chosen: null,
        correct: 0,
        mistakes: 0,
        attempts: [],
      }
    }
    case 'answer': {
      if (state.status !== 'running' || state.missed !== null || isExpired(state, action.now)) return state
      const correct = isAnswerCorrect(state, action)
      const attempts = [
        ...state.attempts,
        { square: state.target, ms: Math.max(0, action.now - state.promptedAt), correct },
      ]
      // Each square gets one try: a miss shows the answer, and the clock keeps running meanwhile.
      if (correct) {
        return {
          ...state,
          ...action.next,
          correct: state.correct + 1,
          attempts,
          promptedAt: action.now,
          deadline: state.survival
            ? survivalDeadline(state.mode, state.correct + 1, action.now)
            : state.deadline,
        }
      }
      return {
        ...state,
        mistakes: state.mistakes + 1,
        attempts,
        missed: action.square,
        chosen: action.option ?? null,
        lives: loseLife(state),
        deadline: state.survival ? null : state.deadline,
      }
    }
    case 'next':
      return state.status === 'running' && state.missed !== null
        ? {
            ...state,
            ...action.prompt,
            missed: null,
            chosen: null,
            promptedAt: action.now,
            deadline: state.survival
              ? survivalDeadline(state.mode, state.correct, action.now)
              : state.deadline,
          }
        : state
    case 'timeout':
      if (state.status !== 'running' || !state.survival || state.missed !== null) return state
      return {
        ...state,
        mistakes: state.mistakes + 1,
        attempts: [
          ...state.attempts,
          { square: state.target, ms: Math.max(0, action.now - state.promptedAt), correct: false },
        ],
        missed: state.target,
        lives: loseLife(state),
        deadline: null,
      }
    case 'finish':
      return state.status === 'running'
        ? { status: 'finished', result: action.result, previousBest: action.previousBest }
        : state
    case 'reset':
      return IDLE
  }
}

/** Freezes a running round into a result. Timed rounds are capped at their deadline. */
export function summarizeRound(round: ActiveRound, now: number, id: string): RoundResult {
  return {
    id,
    mode: round.mode,
    orientation: round.orientation,
    length: round.length,
    survival: round.survival,
    focus: round.focus,
    showCoordinates: round.showCoordinates,
    step: round.step,
    startedAt: round.startedAt,
    finishedAt: round.deadline === null || round.survival ? now : Math.min(now, round.deadline),
    correct: round.correct,
    mistakes: round.mistakes,
    scoring: CURRENT_SCORING,
  }
}
