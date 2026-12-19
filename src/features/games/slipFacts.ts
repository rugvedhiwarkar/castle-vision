import { scoreFor } from '@/features/coach/facts'
import { opposite, type Color } from '@/lib/chess/square'
import type { Classification } from './classification'
import { positionFacts, type SideFacts } from './positionalFacts'
import type { MoveReview } from './review'
import type { LineStep } from './reviewSteps'

/**
 * The facts an AI explanation of a positional slip is written from: the move, Stockfish's
 * line after it and after its own choice, and what is measurably different at the ends of
 * those lines. Nothing here is judged; the coach may only interpret these counts.
 */
export interface SlipFacts {
  move: string
  /** Whose move it was, as the explanation should name them. */
  playedBy: 'you' | 'your opponent'
  color: Color
  mark: Classification
  /** From the player's side, before and after the move. */
  evaluation: { before: string; after: string }
  played: { line: string[] }
  better: { move: string; line: string[] }
  /** Counts that differ between the ends of the two lines, for the side that moved and its opponent. */
  differences: SlipDifference[]
}

export interface SlipDifference {
  fact: string
  afterPlayed: number | string
  afterBetter: number | string
}

export interface SlipInput {
  /** "12." or "12...". */
  moveNumber: string
  move: MoveReview
  /** The player whose game it is. */
  owner: Color
  /** The position right after the move, for when Stockfish has no line after it. */
  fenAfter: string
  /** Stockfish's line after the move played, starting with the opponent's reply. */
  playedLine: readonly LineStep[]
  /** Stockfish's line from its own choice, starting with that move. */
  bestLine: readonly LineStep[]
}

/** Mobility moves by a few legal moves from one quiet move to the next, so only bigger gaps count. */
const MOBILITY_GAP = 3

const NUMERIC: readonly { key: keyof SideFacts; label: string; gap: number }[] = [
  { key: 'mobility', label: 'legal moves (mobility)', gap: MOBILITY_GAP },
  { key: 'undevelopedPieces', label: 'knights and bishops still at home', gap: 1 },
  { key: 'pawnsShieldingKing', label: 'pawns sheltering the king', gap: 1 },
  { key: 'centreControl', label: 'attacks on the centre squares d4, e4, d5, e5', gap: 1 },
  { key: 'rooksOnOpenFiles', label: 'rooks on open files', gap: 1 },
  { key: 'rooksOnHalfOpenFiles', label: 'rooks on half-open files', gap: 1 },
]

const LISTS: readonly { key: 'doubledPawnFiles' | 'isolatedPawnFiles'; label: string }[] = [
  { key: 'doubledPawnFiles', label: 'files with doubled pawns' },
  { key: 'isolatedPawnFiles', label: 'files with isolated pawns' },
]

const listed = (files: readonly string[]) => (files.length === 0 ? 'none' : files.join(', '))

function differencesFor(name: string, played: SideFacts, better: SideFacts): SlipDifference[] {
  const found: SlipDifference[] = []
  for (const { key, label, gap } of NUMERIC) {
    const a = played[key]
    const b = better[key]
    if (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) >= gap) {
      found.push({ fact: `${name}: ${label}`, afterPlayed: a, afterBetter: b })
    }
  }
  if (played.king !== better.king) {
    found.push({ fact: `${name}: king`, afterPlayed: played.king, afterBetter: better.king })
  }
  for (const { key, label } of LISTS) {
    const a = listed(played[key])
    const b = listed(better[key])
    if (a !== b) found.push({ fact: `${name}: ${label}`, afterPlayed: a, afterBetter: b })
  }
  return found
}

export function slipFacts(input: SlipInput): SlipFacts | null {
  const { move, owner } = input
  if (!move.best) return null
  const playedEnd = input.playedLine.at(-1)?.fen ?? input.fenAfter
  const betterEnd = input.bestLine.at(-1)?.fen
  if (!betterEnd) return null
  const played = positionFacts(playedEnd)
  const better = positionFacts(betterEnd)
  const you = move.color === owner
  const mover = you ? 'You' : 'Your opponent'
  const other = you ? 'Your opponent' : 'You'
  const sign = owner === 'white' ? 1 : -1
  const differences = [
    ...(played.material === better.material
      ? []
      : [
          {
            fact: 'material, in pawns, from your side',
            afterPlayed: sign * played.material,
            afterBetter: sign * better.material,
          },
        ]),
    ...differencesFor(mover, played[move.color], better[move.color]),
    ...differencesFor(other, played[opposite(move.color)], better[opposite(move.color)]),
  ]
  return {
    move: `${input.moveNumber} ${move.san}`,
    playedBy: you ? 'you' : 'your opponent',
    color: move.color,
    mark: move.classification,
    evaluation: { before: scoreFor(move.before, owner), after: scoreFor(move.after, owner) },
    played: { line: input.playedLine.map((step) => step.san) },
    better: { move: move.best.san, line: input.bestLine.map((step) => step.san) },
    differences,
  }
}

/** Every move the explanation may name: the move played, Stockfish's choice and both lines. */
export const slipMoves = (facts: SlipFacts): string[] => [
  facts.move.split(' ').at(-1) ?? '',
  facts.better.move,
  ...facts.played.line,
  ...facts.better.line,
]
