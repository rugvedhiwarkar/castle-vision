import { z } from 'zod'

/**
 * A game imported for review: who played, how it went, and Stockfish's verdict on every
 * position once it has been analysed. Games from every source share this shape.
 */

export const GAME_SOURCES = ['chesscom', 'lichess', 'pgn', 'maia'] as const
export type GameSource = (typeof GAME_SOURCES)[number]

/** Chess.com's names for speeds, plus `unknown` for PGNs that do not say. */
export const TIME_CLASSES = ['bullet', 'blitz', 'rapid', 'classical', 'daily', 'unknown'] as const
export type TimeClass = (typeof TIME_CLASSES)[number]

export const RESULTS = ['1-0', '0-1', '1/2-1/2', '*'] as const
export type Result = (typeof RESULTS)[number]

const color = z.enum(['white', 'black'])

const playerSchema = z.object({
  name: z.string(),
  rating: z.number().int().nullable(),
})

const scoreSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('cp'), value: z.number().int() }),
  z.object({ kind: z.literal('mate'), moves: z.number().int().min(0), winner: color }),
])

/** Stockfish's view of one position: its score and the line it expects. */
const positionEvalSchema = z.object({
  score: scoreSchema,
  /** The engine's line in UCI, best move first; empty when the game is over. */
  pv: z.array(z.string()).max(12),
  depth: z.number().int().min(0),
  /**
   * The second-best move and its score, which tell an only move from one of several good
   * ones; null when there was a single legal move, absent in games analysed before it was kept.
   */
  second: z.object({ move: z.string(), score: scoreSchema }).nullable().optional(),
})

export type PositionEval = z.output<typeof positionEvalSchema>

const analysisSchema = z.object({
  build: z.enum(['lite', 'full']),
  /** Thinking time per position. */
  movetimeMs: z.number().int().positive(),
  /** One entry per position (start, then after each move); null until analysed. */
  positions: z.array(positionEvalSchema.nullable()),
  completedAt: z.number().nullable(),
})

export type GameAnalysis = z.output<typeof analysisSchema>

export const gameSchema = z.object({
  /** Stable across re-imports, so fetching again never duplicates a game. */
  id: z.string().min(1),
  source: z.enum(GAME_SOURCES),
  /** Where the game can be seen online, if anywhere. */
  url: z.string().nullable(),
  white: playerSchema,
  black: playerSchema,
  /** The side the owner played, when it can be told. */
  playerColor: color.nullable(),
  result: z.enum(RESULTS),
  /** How the game ended, in the source's words ("won by resignation"). */
  termination: z.string().nullable(),
  timeClass: z.enum(TIME_CLASSES),
  /** e.g. "180+2"; null when unknown. */
  timeControl: z.string().nullable(),
  playedAt: z.number(),
  importedAt: z.number(),
  startFen: z.string(),
  /** Moves in UCI, replayed and checked at import. */
  moves: z.array(z.string()),
  sans: z.array(z.string()),
  /** Milliseconds left on the mover's clock after each move; null where not recorded. */
  clocks: z.array(z.number().nullable()),
  analysis: analysisSchema.nullable(),
  /** Whether Stockfish should analyse the game; games imported for later wait until asked. */
  analysisWanted: z.boolean().default(true),
  /** When puzzles were last made from this game; null until its analysis has been mined. */
  puzzlesFoundAt: z.number().nullable().default(null),
})

export type Game = z.output<typeof gameSchema>

/** A game as an importer builds it, before it is stored. */
export type ImportedGame = Omit<Game, 'importedAt' | 'analysis' | 'puzzlesFoundAt' | 'analysisWanted'>

export const GAME_LABELS: Readonly<Record<TimeClass, string>> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  daily: 'Daily',
  unknown: 'Game',
}

/** The owner's score in the game (1, ½ or 0); null when their side is unknown or the game unfinished. */
export function playerScore(game: Pick<Game, 'playerColor' | 'result'>): 0 | 0.5 | 1 | null {
  if (!game.playerColor || game.result === '*') return null
  if (game.result === '1/2-1/2') return 0.5
  return (game.result === '1-0') === (game.playerColor === 'white') ? 1 : 0
}

export const isAnalysed = (game: Pick<Game, 'analysis'>): boolean => game.analysis?.completedAt != null
