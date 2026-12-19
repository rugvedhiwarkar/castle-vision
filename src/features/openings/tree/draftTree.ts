import { applySan, INITIAL_FEN, sideToMove } from '@/lib/chess/position'
import { parsePgn, type PgnNode } from '@/lib/chess/pgn'
import type { Color } from '@/lib/chess/square'
import { toUci, type UciMove } from '@/lib/chess/uci'
import { moveKey, provenanceSchema, type Provenance, type ProvenanceEntry } from './provenance'

/**
 * A built tree as the draft viewer walks it: the PGN's moves joined with their provenance
 * entries, so every move on the board shows the numbers that chose it.
 */

export interface DraftMove {
  san: string
  uci: UciMove
  fenBefore: string
  fenAfter: string
  /** Whether the course's side makes the move. */
  byPlayer: boolean
  note: ProvenanceEntry | null
  children: readonly DraftMove[]
}

export interface Draft {
  provenance: Provenance
  /** The tree's first moves (normally one: 1.e4). */
  moves: readonly DraftMove[]
}

export class DraftError extends Error {
  override name = 'DraftError'
}

/** Reads a draft; throws {@link DraftError} for illegal moves or a malformed provenance log. */
export function readDraft(pgn: string, provenance: unknown, side: Color): Draft {
  const parsed = provenanceSchema.safeParse(provenance)
  if (!parsed.success) throw new DraftError(`Malformed provenance log: ${parsed.error.message}`)
  const notes = new Map(parsed.data.moves.map((entry) => [entry.key, entry]))

  const read = (nodes: readonly PgnNode[], fen: string): DraftMove[] =>
    nodes.map((node) => {
      const applied = applySan(fen, node.san)
      if (!applied) throw new DraftError(`Illegal move ${node.san} in ${fen}`)
      return {
        san: applied.san,
        uci: applied.uci,
        fenBefore: fen,
        fenAfter: applied.fen,
        byPlayer: sideToMove(fen) === side,
        note: notes.get(moveKey(fen, toUci(applied.uci))) ?? null,
        children: read(node.children, applied.fen),
      }
    })

  return { provenance: parsed.data, moves: read(parsePgn(pgn).children, INITIAL_FEN) }
}

/** The moves along `path` (child indexes from the root); stops at the first index that is out of range. */
export function movesAlong(draft: Draft, path: readonly number[]): DraftMove[] {
  const line: DraftMove[] = []
  let options = draft.moves
  for (const index of path) {
    const move = options[index]
    if (!move) break
    line.push(move)
    options = move.children
  }
  return line
}

/** How many lines (leaves) the tree has. */
export const lineCount = (moves: readonly DraftMove[]): number =>
  moves.reduce((total, move) => total + (move.children.length === 0 ? 1 : lineCount(move.children)), 0)

/** A centipawn score from the mover's side, as pawns from White's side ("+0.35"). */
export function whiteEval(cp: number, mover: Color): string {
  const white = mover === 'white' ? cp : -cp
  if (Math.abs(white) >= 9_000) return white > 0 ? '+M' : '−M'
  const pawns = (white / 100).toFixed(2)
  return white > 0 ? `+${pawns}` : white < 0 ? `−${pawns.slice(1)}` : '0.00'
}
