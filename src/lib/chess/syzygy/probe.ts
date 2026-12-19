import { Chess } from 'chess.js'
import {
  boardFromFen,
  boardKey,
  boardPieces,
  inCheck,
  legalMoves,
  makeMove,
  moveUci,
  unmakeMove,
  type Board,
  type BoardMove,
} from './board'
import { BLACK_BIT, PIECE_CODES } from './encoding'
import { sortSide, tableName } from './material'
import {
  CHANGE_STM,
  parseTable,
  probeTable,
  type SyzygyTable,
  type TableKind,
  type TablePosition,
} from './table'

/**
 * Probes Syzygy tables for a whole position: the win/draw/loss result, the distance to the
 * next capture or pawn move (DTZ), and the same for every legal move. Tables store neither
 * positions where a capture is the best move nor both sides to move for DTZ, so a small
 * search around the lookup fills those in, as in Stockfish's `tbprobe.cpp` (GPL-3.0).
 */

/** Win/draw/loss for the side to move: ±2 win or loss, ±1 a win or loss the 50-move rule turns into a draw. */
export type Wdl = -2 | -1 | 0 | 1 | 2

export interface MoveAnalysis {
  uci: string
  san: string
  /** The result for the side making the move; `null` when an underpromotion's table is not loaded. */
  wdl: Wdl | null
  /**
   * Plies to the next capture or pawn move, counted from before the move and signed for the
   * side making it (a capture or pawn move itself counts ±1, or ±101 for a cursed result).
   */
  dtz: number | null
  zeroing: boolean
  checkmate: boolean
  stalemate: boolean
}

export interface PositionAnalysis {
  wdl: Wdl
  /** Plies to the next capture or pawn move with best play, signed for the side to move; 0 for a draw. */
  dtz: number
  checkmate: boolean
  stalemate: boolean
  moves: MoveAnalysis[]
}

/** The largest positions the 3–5-piece tables cover. */
export const MAX_PIECES = 5

/** A table the probe needs is not loaded yet; `file` is e.g. `KRPvKR.rtbw`. */
export class MissingTableError extends Error {
  override name = 'MissingTableError'
  readonly file: string
  /** The table was asked for and is not available at all. */
  readonly unavailable: boolean
  constructor(file: string, unavailable: boolean) {
    super(`Tablebase file ${unavailable ? 'not available' : 'not loaded'}: ${file}`)
    this.file = file
    this.unavailable = unavailable
  }
}

/** Positions the tables cannot answer: too many pieces, or castling still possible. */
export class UnsupportedPositionError extends Error {
  override name = 'UnsupportedPositionError'
}

export interface TableSet {
  /** The loaded table; `undefined` when not loaded yet, `null` when it is not available. */
  get(name: string, kind: TableKind): SyzygyTable | null | undefined
}

const fileName = (name: string, kind: TableKind) => `${name}.${kind === 'wdl' ? 'rtbw' : 'rtbz'}`

interface Material {
  name: string
  pieceCount: number
  position: TablePosition
}

function readMaterial(board: Board): Material {
  const { pieces, white, black } = boardPieces(board)
  const whiteSide = sortSide(white)
  return {
    name: tableName(`${whiteSide}v${sortSide(black)}`),
    pieceCount: pieces.length,
    position: { pieces, blackToMove: !board.whiteToMove, whiteSide },
  }
}

/** One king each, and the side not to move not in check (else its king could be taken). */
function isLegalPosition(board: Board): boolean {
  const kings = (code: number) => board.squares.filter((square) => square === code).length
  if (kings(PIECE_CODES.K) !== 1 || kings(PIECE_CODES.K | BLACK_BIT) !== 1) return false
  const other = { ...board, whiteToMove: !board.whiteToMove }
  return !inCheck(other)
}

const isPawnMove = (move: BoardMove) => (move.piece & 7) === PIECE_CODES.P
const isZeroing = (move: BoardMove) => move.captured !== 0 || isPawnMove(move)
const isUnderpromotion = (move: BoardMove) => move.promotion !== 0 && (move.promotion & 7) !== PIECE_CODES.Q
const isQueenPromotion = (move: BoardMove) => (move.promotion & 7) === PIECE_CODES.Q
const squaresOf = (move: BoardMove) => move.from * 64 + move.to

const dtzBeforeZeroing = (wdl: Wdl): number => [-1, -101, 0, 101, 1][wdl + 2] ?? 0
/** The result for the other side (written so a draw stays 0, not -0). */
export const negate = (wdl: Wdl): Wdl => (0 - wdl) as Wdl

/** Entries kept per cache before it starts over; a few MB at most. */
const CACHE_LIMIT = 100_000

/** Remembers results by position, so the many transpositions of a short search cost nothing. */
class PositionCache<T> {
  private readonly entries = new Map<string, T>()
  get(key: string): T | undefined {
    return this.entries.get(key)
  }
  set(key: string, value: T): T {
    if (this.entries.size >= CACHE_LIMIT) this.entries.clear()
    this.entries.set(key, value)
    return value
  }
}

class Prober {
  private readonly searches = new PositionCache<{ wdl: Wdl; zeroingBest: boolean }>()
  private readonly distances = new PositionCache<number>()
  private readonly moveLists = new PositionCache<readonly BoardMove[]>()

  private readonly tables: TableSet

  constructor(tables: TableSet) {
    this.tables = tables
  }

  private table(name: string, kind: TableKind): SyzygyTable {
    const table = this.tables.get(name, kind)
    if (!table) throw new MissingTableError(fileName(name, kind), table === null)
    return table
  }

  private probeTable(board: Board, kind: TableKind, wdl: Wdl = 0): number | typeof CHANGE_STM {
    const material = readMaterial(board)
    if (material.pieceCount === 2) return 0
    return probeTable(this.table(material.name, kind), material.position, wdl)
  }

  /** Legal moves, queen promotions first so a winning one is found before its underpromotions. */
  private legalMoves(board: Board): readonly BoardMove[] {
    const key = boardKey(board)
    return (
      this.moveLists.get(key) ??
      this.moveLists.set(
        key,
        legalMoves(board).toSorted((a, b) => Number(isUnderpromotion(a)) - Number(isUnderpromotion(b))),
      )
    )
  }

  private isMate(board: Board): boolean {
    return this.legalMoves(board).length === 0 && inCheck(board)
  }

  private play<T>(board: Board, move: BoardMove, inside: () => T): T {
    const undo = makeMove(board, move)
    try {
      return inside()
    } finally {
      unmakeMove(board, move, undo)
    }
  }

  /**
   * The result, searching captures (and with `zeroing`, pawn moves) before trusting the table.
   * `zeroingBest` says the best move is itself a capture or pawn move, where DTZ tables hold
   * no usable value.
   */
  search(board: Board, zeroing: boolean): { wdl: Wdl; zeroingBest: boolean } {
    const key = `${boardKey(board)}|${zeroing}`
    return this.searches.get(key) ?? this.searches.set(key, this.searchUncached(board, zeroing))
  }

  private searchUncached(board: Board, zeroing: boolean): { wdl: Wdl; zeroingBest: boolean } {
    const moves = this.legalMoves(board)
    let best: Wdl = -2
    let searched = 0
    for (const move of moves) {
      if (move.captured === 0 && !(zeroing && isPawnMove(move))) continue
      searched++
      const value = negate(this.play(board, move, () => this.search(board, false).wdl))
      if (value > best) {
        best = value
        if (value === 2) return { wdl: 2, zeroingBest: true }
      }
    }
    // When every legal move was searched the table is not needed (and may be wrong, as for
    // positions with en passant, which the tables leave out).
    const allSearched = searched > 0 && searched === moves.length
    const stored = allSearched ? best : (this.probeTable(board, 'wdl') as Wdl)
    if (best >= stored) return { wdl: best, zeroingBest: best > 0 || allSearched }
    return { wdl: stored, zeroingBest: false }
  }

  dtz(board: Board): number {
    const key = boardKey(board)
    return this.distances.get(key) ?? this.distances.set(key, this.dtzUncached(board))
  }

  private dtzUncached(board: Board): number {
    const { wdl, zeroingBest } = this.search(board, true)
    if (wdl === 0) return 0
    if (zeroingBest) return dtzBeforeZeroing(wdl)
    const stored = this.probeTable(board, 'dtz', wdl)
    const cursed = wdl === 1 || wdl === -1
    if (stored !== CHANGE_STM) return (stored + (cursed ? 100 : 0)) * Math.sign(wdl)

    // The table holds the other side to move: take the best move one ply down.
    let min = Infinity
    const queenWins = new Set<number>()
    for (const move of this.legalMoves(board)) {
      let dtz: number
      try {
        dtz = this.play(board, move, () => {
          if (this.isMate(board)) return 1
          if (isZeroing(move)) return 0 - dtzBeforeZeroing(this.search(board, false).wdl)
          const after = 0 - this.dtz(board)
          return after + Math.sign(after)
        })
      } catch (error) {
        const skippable = error instanceof MissingTableError && error.unavailable && isUnderpromotion(move)
        if (skippable && queenWins.has(squaresOf(move))) continue
        throw error
      }
      if (isQueenPromotion(move) && dtz > 0) queenWins.add(squaresOf(move))
      if (dtz < min && Math.sign(dtz) === Math.sign(wdl)) min = dtz
    }
    return min === Infinity ? -1 : min
  }

  analyse(fen: string): PositionAnalysis {
    if (fen.split(' ')[2] !== '-') throw new UnsupportedPositionError(`Castling rights in ${fen}`)
    const board = boardFromFen(fen)
    if (readMaterial(board).pieceCount > MAX_PIECES)
      throw new UnsupportedPositionError(`Too many pieces: ${fen}`)
    if (!isLegalPosition(board)) throw new UnsupportedPositionError(`Not a legal position: ${fen}`)
    // chess.js validates the position and names the moves; the search itself uses the fast board.
    const names = new Map(new Chess(fen).moves({ verbose: true }).map((move) => [move.lan, move.san]))
    const { wdl } = this.search(board, false)
    const queenWins = new Set<number>()
    const moves = this.legalMoves(board).map((move): MoveAnalysis => {
      const uci = moveUci(move)
      const san = names.get(uci) ?? uci
      const zeroing = isZeroing(move)
      try {
        return this.play(board, move, (): MoveAnalysis => {
          if (this.legalMoves(board).length === 0) {
            const checkmate = inCheck(board)
            const result = checkmate ? 2 : 0
            return {
              uci,
              san,
              zeroing,
              wdl: result,
              dtz: checkmate ? 1 : 0,
              checkmate,
              stalemate: !checkmate,
            }
          }
          const moverWdl = negate(this.search(board, false).wdl)
          const after = zeroing ? 0 : 0 - this.dtz(board)
          const dtz = zeroing ? dtzBeforeZeroing(moverWdl) : after + Math.sign(after)
          if (isQueenPromotion(move) && moverWdl === 2) queenWins.add(squaresOf(move))
          return { uci, san, zeroing, wdl: moverWdl, dtz, checkmate: false, stalemate: false }
        })
      } catch (error) {
        if (!(error instanceof MissingTableError && error.unavailable && isUnderpromotion(move))) throw error
        return { uci, san, zeroing, wdl: null, dtz: null, checkmate: false, stalemate: false }
      }
    })
    const finished = moves.length === 0
    return {
      wdl,
      dtz: this.dtz(board),
      checkmate: finished && inCheck(board),
      stalemate: finished && !inCheck(board),
      moves,
    }
  }
}

/**
 * Analyses `fen` with tables already in memory; throws {@link MissingTableError} for a table it
 * lacks. An underpromotion into an unavailable table is left unanswered (`wdl: null`) rather
 * than failing the whole position.
 */
export const analyseWithTables = (fen: string, tables: TableSet): PositionAnalysis =>
  new Prober(tables).analyse(fen)

/** Fetches a table file (e.g. `KRPvKR.rtbw`); `null` when it is not available. */
export type TableLoader = (file: string) => Promise<Uint8Array | null>

export interface SyzygyProber {
  /**
   * The analysis of `fen`, loading the tables it needs on the way. `null` when a table is not
   * available or the position is outside the tables, so the caller can ask Lichess instead.
   */
  analyse(fen: string): Promise<PositionAnalysis | null>
}

export function createSyzygyProber(loadFile: TableLoader): SyzygyProber {
  const tables = new Map<string, SyzygyTable | null>()
  // One prober for every call, so its caches carry over from move to move of a play-out.
  const prober = new Prober({ get: (name, kind) => tables.get(fileName(name, kind)) })

  async function load(file: string): Promise<void> {
    const [name = '', extension] = file.split('.')
    const kind: TableKind = extension === 'rtbw' ? 'wdl' : 'dtz'
    const bytes = await loadFile(file)
    tables.set(file, bytes ? parseTable(name, kind, bytes) : null)
  }

  return {
    async analyse(fen) {
      for (;;) {
        try {
          return prober.analyse(fen)
        } catch (error) {
          if (error instanceof UnsupportedPositionError) return null
          if (!(error instanceof MissingTableError)) throw error
          if (error.unavailable) return null
          // Load it and try again (each try depends on the last); an unavailable table is then recorded as such.
          // oxlint-disable-next-line no-await-in-loop
          await load(error.file)
        }
      }
    },
  }
}
