import type { Score } from '@/features/analysis/engine'
import { applyMove, attackersOf, isCheckmate, piecesOf, type PieceType } from '@/lib/chess/position'
import { opposite, type Color, type Square } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'
import type { OwnPuzzleKind } from './model'

/**
 * Lichess theme tags for a puzzle made from a game, from simple, reliable detectors.
 * Subtle motifs (pins, deflections, …) are left untagged rather than guessed.
 */

const VALUES: Readonly<Record<PieceType, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

export interface ThemeInput {
  /** The position the player faces. */
  fen: string
  player: Color
  /** Player's moves and the replies between them, in UCI, starting and ending with the player's. */
  solution: readonly string[]
  /** Stockfish's verdict after the last move, from White's point of view. */
  finalScore: Score
  kind: OwnPuzzleKind
}

const pieceOn = (fen: string, square: Square) => piecesOf(fen).find((piece) => piece.square === square)

/** A piece that, just after moving, attacks two worthwhile targets: the king, or pieces worth more or left unguarded. */
function isFork(after: string, square: Square, player: Color): boolean {
  const mover = pieceOn(after, square)
  if (!mover || mover.type === 'k') return false
  const targets = piecesOf(after).filter(
    (piece) =>
      piece.color !== player &&
      piece.type !== 'p' &&
      attackersOf(after, piece.square, player).includes(square) &&
      (piece.type === 'k' ||
        VALUES[piece.type] > VALUES[mover.type] ||
        attackersOf(after, piece.square, opposite(player)).length === 0),
  )
  return targets.length >= 2
}

/** The mated king stands on its back rank and the mating piece checks along that rank. */
function isBackRankMate(final: string, lastMove: Square, player: Color): boolean {
  const king = piecesOf(final).find((piece) => piece.type === 'k' && piece.color !== player)
  const mater = pieceOn(final, lastMove)
  if (!king || !mater || (mater.type !== 'r' && mater.type !== 'q')) return false
  const backRank = player === 'white' ? '8' : '1'
  return king.square[1] === backRank && lastMove[1] === backRank
}

function phaseOf(fen: string): 'opening' | 'middlegame' | 'endgame' {
  const pieces = piecesOf(fen).filter((piece) => piece.type !== 'k' && piece.type !== 'p')
  if (pieces.length <= 6) return 'endgame'
  const fullmove = Number.parseInt(fen.split(' ')[5] ?? '1', 10)
  return fullmove <= 12 ? 'opening' : 'middlegame'
}

const LENGTHS = ['oneMove', 'short', 'long'] as const

export function tagThemes({ fen, player, solution, finalScore, kind }: ThemeInput): string[] {
  const themes = new Set<string>([phaseOf(fen)])
  const playerMoves = Math.ceil(solution.length / 2)
  themes.add(LENGTHS[playerMoves - 1] ?? 'veryLong')

  let position = fen
  let lastTo: Square | null = null
  for (const [index, uci] of solution.entries()) {
    const move = parseUci(uci)
    const isPlayer = index % 2 === 0
    if (index === 0) {
      const captured = pieceOn(position, move.to)
      if (
        captured &&
        VALUES[captured.type] >= 3 &&
        attackersOf(position, move.to, opposite(player)).length === 0
      ) {
        themes.add('hangingPiece')
      }
    }
    if (isPlayer && move.promotion) themes.add(move.promotion === 'q' ? 'promotion' : 'underPromotion')
    const applied = applyMove(position, move)
    if (!applied) break
    position = applied.fen
    if (isPlayer && isFork(position, move.to, player)) themes.add('fork')
    lastTo = move.to
  }

  if (isCheckmate(position)) {
    themes.add('mate')
    if (playerMoves <= 5) themes.add(`mateIn${playerMoves}`)
    if (lastTo && isBackRankMate(position, lastTo, player)) themes.add('backRankMate')
  } else {
    const centipawns = finalScore.kind === 'cp' ? (player === 'white' ? 1 : -1) * finalScore.value : null
    if (finalScore.kind === 'mate' || (centipawns !== null && centipawns >= 600)) themes.add('crushing')
    else if (centipawns !== null && centipawns >= 200) themes.add('advantage')
    else {
      themes.add('equality')
      if (kind === 'mistake') themes.add('defensiveMove')
    }
  }
  return [...themes]
}
