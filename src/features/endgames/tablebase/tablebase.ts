import { threePieceMateDistance, type MateDistance } from '@/lib/chess/endgame/threePiece'
import { applyMove } from '@/lib/chess/position'
import { parseUci } from '@/lib/chess/uci'
import {
  TablebaseError,
  type Category,
  type TablebaseClient,
  type TablebaseResponse,
} from '@/lib/lichess/tablebase'
import {
  negate,
  type MoveAnalysis,
  type PositionAnalysis,
  type SyzygyProber,
  type Wdl,
} from '@/lib/chess/syzygy/probe'

/**
 * Perfect endgame answers for the course (docs/plans/endgame-course.md, "Tablebase"): the
 * app's own Syzygy tables first, the Lichess tablebase when a table is missing, and exact
 * mate distances from the 3-piece solver where the tables only know distance to zeroing.
 */

export interface TablebaseMove extends MoveAnalysis {
  /** Plies to mate counted from before the move, positive when the mover wins; 0 for a draw, `null` when unknown. */
  dtm: number | null
}

export interface TablebaseAnswer {
  /** Where the answer came from; `engine` results are Stockfish's judgement, not perfect play. */
  source: 'tables' | 'lichess' | 'engine'
  /** Result for the side to move (see {@link Wdl}). */
  wdl: Wdl
  /** Plies to the next capture or pawn move, signed for the side to move; 0 for a draw. */
  dtz: number
  /** Plies to mate, signed for the side to move; 0 for a draw, `null` when unknown. */
  dtm: number | null
  checkmate: boolean
  stalemate: boolean
  moves: TablebaseMove[]
}

export interface Tablebase {
  /** Throws {@link TablebaseError} when neither the tables nor Lichess can answer. */
  analyse(fen: string, signal?: AbortSignal): Promise<TablebaseAnswer>
}

const WDL: Record<Category, Wdl | null> = {
  win: 2,
  'syzygy-win': 2,
  'maybe-win': 2,
  'cursed-win': 1,
  draw: 0,
  'blessed-loss': -1,
  'maybe-loss': -2,
  'syzygy-loss': -2,
  loss: -2,
  unknown: null,
}

/** Turns a distance seen from the opponent after a move into one counted from before it, for the mover. */
const fromRoot = (afterMove: number): number => 0 - afterMove - Math.sign(afterMove)
const dtzBeforeZeroing = (wdl: Wdl): number => [-1, -101, 0, 101, 1][wdl + 2] ?? 0

const signedMate = (distance: MateDistance | null): number | null => {
  if (!distance) return null
  if (distance.result === 'draw') return 0
  return distance.result === 'win' ? distance.plies : -distance.plies
}

export function fromLichess(response: TablebaseResponse): TablebaseAnswer {
  const wdl = WDL[response.category]
  if (wdl === null || response.dtz === null) throw new TablebaseError('unavailable')
  return {
    source: 'lichess',
    wdl,
    dtz: response.dtz,
    dtm: wdl === 0 ? 0 : (response.dtm ?? null),
    checkmate: response.checkmate,
    stalemate: response.stalemate,
    moves: response.moves.map((move) => {
      const after = WDL[move.category]
      const moverWdl = after === null ? null : negate(after)
      const distance = (value: number | null | undefined) => {
        if (move.checkmate) return 1
        if (moverWdl === 0) return 0
        return value === null || value === undefined ? null : fromRoot(value)
      }
      return {
        uci: move.uci,
        san: move.san,
        wdl: moverWdl,
        dtz: move.zeroing && moverWdl !== null ? dtzBeforeZeroing(moverWdl) : distance(move.dtz),
        dtm: distance(move.dtm),
        zeroing: move.zeroing,
        checkmate: move.checkmate,
        stalemate: move.stalemate,
      }
    }),
  }
}

/** The tables' analysis, with exact mate distances where the position has three pieces. */
export function fromTables(fen: string, analysis: PositionAnalysis): TablebaseAnswer {
  return {
    source: 'tables',
    ...analysis,
    dtm: analysis.wdl === 0 ? 0 : signedMate(threePieceMateDistance(fen)),
    moves: analysis.moves.map((move) => {
      if (move.checkmate) return { ...move, dtm: 1 }
      if (move.wdl === 0) return { ...move, dtm: 0 }
      const after = applyMove(fen, parseUci(move.uci))
      const opponent = after ? signedMate(threePieceMateDistance(after.fen)) : null
      return { ...move, dtm: opponent === null || opponent === 0 ? null : fromRoot(opponent) }
    }),
  }
}

export interface TablebaseSources {
  prober: SyzygyProber
  lichess: TablebaseClient
  /** Stockfish, for positions beyond Lichess's seven pieces or when Lichess cannot be reached. */
  engine?: (fen: string, signal?: AbortSignal) => Promise<TablebaseAnswer>
}

/** The most pieces the Lichess tablebase covers. */
export const LICHESS_MAX_PIECES = 7

const pieceCount = (fen: string): number => (fen.split(' ')[0] ?? '').replace(/[^a-zA-Z]/g, '').length

export function createTablebase({ prober, lichess, engine }: TablebaseSources): Tablebase {
  return {
    async analyse(fen, signal) {
      const local = await prober.analyse(fen)
      if (local) return fromTables(fen, local)
      if (engine && pieceCount(fen) > LICHESS_MAX_PIECES) return engine(fen, signal)
      try {
        return fromLichess(await lichess.lookup(fen, signal))
      } catch (error) {
        if (engine && error instanceof TablebaseError) return engine(fen, signal)
        throw error
      }
    },
  }
}
