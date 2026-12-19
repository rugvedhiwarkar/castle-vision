/**
 * Choosing the Vienna course's model games (docs/plans/vienna-course.md, "Extras"): real games in
 * which White plays the course's moves for as long as the course has them, then wins cleanly.
 * The book is the course's own cards; the engine's verdict on the rest of the game is applied by
 * the script.
 */
import { Chess } from 'chess.js'

/** The course's move in a position where White is to move. */
export interface BookMove {
  san: string
  chapterId: string
}

/** White's book, keyed by the first four fields of the FEN. */
export type Book = ReadonlyMap<string, BookMove>

export const positionKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ')

export interface BookFollow {
  /** Plies played before White's first move outside the book. */
  plies: number
  /** The chapter of the last book move White played. */
  chapterId: string | null
  /** Whether White left the book where it had a move (a game that ignores the course). */
  whiteLeft: boolean
}

/** How far the game's White follows the book, from the initial position. */
export function followBook(sans: readonly string[], book: Book): BookFollow {
  const chess = new Chess()
  let chapterId: string | null = null
  for (const [ply, san] of sans.entries()) {
    if (ply % 2 === 0) {
      const ours = book.get(positionKey(chess.fen()))
      if (!ours) return { plies: ply, chapterId, whiteLeft: false }
      if (ours.san !== san) return { plies: ply, chapterId, whiteLeft: true }
      chapterId = ours.chapterId
    }
    try {
      chess.move(san)
    } catch {
      return { plies: ply, chapterId, whiteLeft: false }
    }
  }
  return { plies: sans.length, chapterId, whiteLeft: false }
}

/** Rated blitz or classical games (2015 has no rapid), so the moves show thinking. */
const SPEEDS = /^Rated (Blitz|Rapid|Classical) game$/

export interface CandidateFilter {
  minRating: number
  maxRating: number
  /** Plies played from the course before White's first move of its own. */
  minBookPlies: number
  /** Long enough to show a plan, short enough to watch. */
  minPlies: number
  maxPlies: number
}

/** Against the other defences: at least five White moves from the course, 20 to 45 moves in all. */
export const OTHER_FILTER: CandidateFilter = {
  minRating: 1500,
  maxRating: 2200,
  minBookPlies: 10,
  minPlies: 39,
  maxPlies: 90,
}

/**
 * Against 1...e5 the course's lines are sharper and rarer in the data (39 candidates in January 2015
 * under the filter above, 2 of them clean), and gambit games are won sooner: four book moves, from
 * 1300, and 13 moves or more.
 */
export const E5_FILTER: CandidateFilter = { ...OTHER_FILTER, minRating: 1300, minBookPlies: 8, minPlies: 25 }

/** Whether a game's headers and moves make it worth an engine's look as a model game. */
export function isCandidate(
  headers: Readonly<Record<string, string>>,
  plies: number,
  follow: BookFollow,
  filter: CandidateFilter,
): boolean {
  const inBand = (elo: string | undefined) => {
    const rating = Number(elo)
    return Number.isFinite(rating) && rating >= filter.minRating && rating <= filter.maxRating
  }
  return (
    SPEEDS.test(headers['Event'] ?? '') &&
    headers['Result'] === '1-0' &&
    headers['Termination'] === 'Normal' &&
    inBand(headers['WhiteElo']) &&
    inBand(headers['BlackElo']) &&
    plies >= filter.minPlies &&
    plies <= filter.maxPlies &&
    !follow.whiteLeft &&
    follow.plies >= filter.minBookPlies
  )
}

/** A White move after the book that loses more than this (centipawns) spoils a model game. */
export const MAX_LOSS_CP = 120
/** Past this advantage a slower win is no flaw. */
export const WON_CP = 500

/**
 * White's losses after the book, from side-to-move scores of every position from the book's end
 * to the end of the game (`scores[i]` for the position before ply `firstPly + i`). A White move
 * loses what its position's score drops by, judged from White's side; moves made while already
 * clearly winning count only if they throw the win away.
 */
export function whiteLosses(scores: readonly number[], firstPly: number): number[] {
  const losses: number[] = []
  for (let i = 0; i + 1 < scores.length; i++) {
    if ((firstPly + i) % 2 !== 0) continue
    const before = scores[i] ?? 0
    const after = -(scores[i + 1] ?? 0)
    if (before >= WON_CP && after >= WON_CP) losses.push(0)
    else losses.push(Math.max(0, before - after))
  }
  return losses
}

/** A clean win: no White move after the book loses much. */
export const isClean = (losses: readonly number[]): boolean => losses.every((loss) => loss <= MAX_LOSS_CP)

export const meanLoss = (losses: readonly number[]): number =>
  losses.length === 0 ? 0 : losses.reduce((sum, loss) => sum + loss, 0) / losses.length
