import type { Score } from '@/features/analysis/engine'
import { formatScore } from '@/features/analysis/evaluation'
import { PHASES, phaseOf, type Phase } from '@/features/plan/insights'
import { applyMove, piecesOf, type PieceType } from '@/lib/chess/position'
import type { Color, Square } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'
import type { Classification } from './classification'
import { judge, type GameReview, type MoveReview } from './review'
import { stepNotes } from './whyItMatters'

/**
 * The step-by-step game review: how each side did in each phase, the engine line played
 * out with a sentence per move ("Explain"), and the verdict on a retried move. All of it
 * is read from Stockfish's analysis, so nothing here can be wrong about the chess.
 */

/** Marks whose move needs no better move shown. */
export const ON_TARGET: ReadonlySet<Classification> = new Set([
  'brilliant',
  'great',
  'best',
  'book',
  'forced',
])
export const ERRORS: ReadonlySet<Classification> = new Set(['inaccuracy', 'mistake', 'blunder', 'miss'])

/**
 * Average move accuracy that earns each phase mark. These bands are Castle Vision's own:
 * they put a phase played at engine level on "best" and one with a lost piece near "mistake".
 */
const PHASE_BANDS: readonly (readonly [number, Classification])[] = [
  [95, 'best'],
  [85, 'excellent'],
  [75, 'good'],
  [60, 'inaccuracy'],
  [45, 'mistake'],
]

export interface PhaseMark {
  phase: Phase
  /** Average accuracy of the side's moves in the phase, 0–100; null when it made none. */
  accuracy: number | null
  mark: Classification | null
}

export const markForAccuracy = (accuracy: number): Classification =>
  PHASE_BANDS.find(([floor]) => accuracy >= floor)?.[1] ?? 'blunder'

/** How `color` played the opening, middlegame and endgame. Book and forced moves do not count. */
export function phaseMarks(review: GameReview, color: Color): PhaseMark[] {
  const byPhase = new Map<Phase, number[]>(PHASES.map((phase) => [phase, []]))
  for (const move of review.moves) {
    if (move.color !== color || move.classification === 'book' || move.classification === 'forced') continue
    byPhase.get(phaseOf(move.fenBefore, move.ply - 1))?.push(move.accuracy)
  }
  return PHASES.map((phase) => {
    const accuracies = byPhase.get(phase) ?? []
    if (accuracies.length === 0) return { phase, accuracy: null, mark: null }
    const accuracy = accuracies.reduce((sum, value) => sum + value, 0) / accuracies.length
    return { phase, accuracy, mark: markForAccuracy(accuracy) }
  })
}

const VERDICTS: Readonly<Record<Classification, string>> = {
  brilliant: 'is brilliant',
  great: 'is a great move',
  best: 'is best',
  excellent: 'is excellent',
  good: 'is good',
  book: 'is a book move',
  forced: 'is forced',
  inaccuracy: 'is an inaccuracy',
  mistake: 'is a mistake',
  miss: 'is a miss',
  blunder: 'is a blunder',
}

/** "Nxd4 is a mistake", as the review headline for a move. */
export const moveHeadline = (move: Pick<MoveReview, 'san' | 'classification'>): string =>
  `${move.san} ${VERDICTS[move.classification]}`

const WHY: Readonly<Record<Classification, string>> = {
  brilliant: 'A sacrifice, and Stockfish’s first choice.',
  great: 'The only good move in the position.',
  best: 'Stockfish’s first choice.',
  excellent: 'Almost as good as Stockfish’s choice.',
  good: 'A sound move, though there was better.',
  book: 'Opening theory.',
  forced: 'The only legal move.',
  inaccuracy: 'A small slip.',
  mistake: 'This gives away a real part of the advantage.',
  miss: 'The error just before went unpunished.',
  blunder: 'This changes the game.',
}

/** A short, rule-written comment on a move, naming the better one after a slip. */
export function moveComment(move: MoveReview): string {
  return commentFor(move.classification, move.best?.san ?? null)
}

/** {@link moveComment} for any move with a mark, such as one the player tries in a side line. */
export function commentFor(classification: Classification, bestSan: string | null): string {
  const better = bestSan && !ON_TARGET.has(classification) ? ` ${bestSan} was best.` : ''
  return `${WHY[classification]}${better}`
}

const PIECE_NAMES: Readonly<Record<PieceType, string>> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}

const sideName = (color: Color) => (color === 'white' ? 'White' : 'Black')

export interface LineStep {
  /** Position after the move. */
  fen: string
  uci: string
  san: string
  text: string
}

/**
 * Stockfish's line from `fen`, move by move, each with a plain sentence: what is taken,
 * a recapture, a check, castling. `previousCapture` is the square the move before the
 * line captured on, so taking back there reads as a recapture. The last step adds the
 * evaluation the line leads to.
 */
export function explainLine(
  fen: string,
  pv: readonly string[],
  { limit, score, previousCapture }: { limit: number; score: Score; previousCapture: Square | null },
): LineStep[] {
  const steps: LineStep[] = []
  let position = fen
  let lastCapture = previousCapture
  for (const uci of pv.slice(0, limit)) {
    let move
    try {
      move = parseUci(uci)
    } catch {
      break
    }
    const applied = applyMove(position, move)
    if (!applied) break
    const mover = position.split(' ')[1] === 'b' ? 'black' : 'white'
    const captured = piecesOf(position).find((piece) => piece.square === move.to)
    const isCapture = applied.san.includes('x')
    let text: string
    if (applied.san.startsWith('O-O')) text = `${sideName(mover)} castles.`
    else if (isCapture && lastCapture === move.to) text = `${sideName(mover)} takes back on ${move.to}.`
    else if (isCapture)
      text = `${sideName(mover)} takes the ${captured ? PIECE_NAMES[captured.type] : 'pawn'} on ${move.to}.`
    else if (move.promotion) text = `${sideName(mover)} promotes to a ${PIECE_NAMES[move.promotion]}.`
    else text = `${sideName(mover)} plays ${applied.san}.`
    if (applied.isCheckmate) text = `${text.slice(0, -1)}, and it is checkmate.`
    else if (applied.isCheck) text = `${text.slice(0, -1)}, with check.`
    // What the move achieves: material after a capture, a piece it attacks, pawn damage.
    if (!applied.isCheckmate) text = [text, ...stepNotes(position, applied.fen, uci)].join(' ')
    lastCapture = isCapture ? move.to : null
    steps.push({ fen: applied.fen, uci, san: applied.san, text })
    position = applied.fen
  }
  const last = steps.at(-1)
  if (last && !last.text.includes('checkmate'))
    last.text = `${last.text} Stockfish rates the position ${formatScore(score)}.`
  return steps
}

/** The square a move captured on, if it captured. */
export const captureSquare = (move: Pick<MoveReview, 'san' | 'uci'>): Square | null =>
  move.san.includes('x') ? parseUci(move.uci).to : null

export type RetryVerdict = 'best' | 'good' | 'wrong'

/**
 * Judges a move tried in place of `move`: Stockfish's choice is best; its second choice is
 * good when it costs no more than an inaccuracy would; anything else is wrong, since only
 * these two moves were searched.
 */
export function retryVerdict(
  move: Pick<MoveReview, 'best' | 'second' | 'before' | 'color'>,
  uci: string,
): RetryVerdict {
  if (move.best?.uci === uci) return 'best'
  if (move.second?.uci === uci && judge(move.before, move.second.score, move.color) === null) return 'good'
  return 'wrong'
}
