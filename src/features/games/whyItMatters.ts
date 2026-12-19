import { readBoard, type BoardReader, type PieceType, type PlacedPiece } from '@/lib/chess/position'
import { opposite, type Color, type Square } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'
import { hangingPieces } from './classification'

/**
 * Why a move matters, in words, read from the positions alone: material won or lost, pieces
 * attacked, pawns damaged. These are facts about the board, so the review can say *why*
 * Stockfish's line is good for one side without guessing at its reasons.
 */

const VALUES: Readonly<Record<PieceType, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const NAMES: Readonly<Record<PieceType, string>> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const

const sideName = (color: Color) => (color === 'white' ? 'White' : 'Black')

/** White's material minus Black's, in pawns (knight and bishop 3, rook 5, queen 9). */
export function materialBalance(fen: string): number {
  return readBoard(fen).pieces.reduce(
    (sum, piece) => sum + (piece.color === 'white' ? 1 : -1) * VALUES[piece.type],
    0,
  )
}

/** "a pawn", "a piece", "a rook": an amount of material as players say it. */
export function materialWords(points: number): string {
  const amount = Math.abs(points)
  if (amount === 1) return 'a pawn'
  if (amount === 2) return 'two pawns’ worth'
  if (amount === 3) return 'a piece'
  if (amount === 4) return 'a piece and a pawn'
  if (amount === 5) return 'a rook'
  return `about ${amount} pawns’ worth`
}

/** How material stands, as a sentence: "Material is level." or "Black is a pawn up." */
export function materialSentence(balance: number): string {
  if (balance === 0) return 'Material is level.'
  return `${sideName(balance > 0 ? 'white' : 'black')} is ${materialWords(balance)} up.`
}

export interface PawnWeaknesses {
  /** Files with two or more of the side's pawns. */
  doubled: string[]
  /** Files whose pawns have no friendly pawn on either neighbouring file. */
  isolated: string[]
}

export function pawnWeaknesses(fen: string, color: Color): PawnWeaknesses {
  const pawns = readBoard(fen).pieces.filter((piece) => piece.type === 'p' && piece.color === color)
  const counts = FILES.map((file) => pawns.filter((pawn) => pawn.square[0] === file).length)
  const doubled = FILES.filter((_, index) => (counts[index] ?? 0) >= 2)
  const isolated = FILES.filter(
    (_, index) => (counts[index] ?? 0) > 0 && !(counts[index - 1] ?? 0) && !(counts[index + 1] ?? 0),
  )
  return { doubled, isolated }
}

/** Weaknesses in `after` that `before` did not have. */
function newWeaknesses(before: PawnWeaknesses, after: PawnWeaknesses): PawnWeaknesses {
  return {
    doubled: after.doubled.filter((file) => !before.doubled.includes(file)),
    isolated: after.isolated.filter((file) => !before.isolated.includes(file)),
  }
}

/** "the c-file", "the c- and f-files". */
const listFiles = (files: readonly string[]) =>
  files.length === 1
    ? `the ${files[0]}-file`
    : `the ${files
        .slice(0, -1)
        .map((file) => `${file}-`)
        .join(', ')} and ${files.at(-1)}-files`

function weaknessWords(weak: PawnWeaknesses): string | null {
  const parts = [
    weak.doubled.length > 0 && `doubled pawns on ${listFiles(weak.doubled)}`,
    weak.isolated.length > 0 &&
      `${weak.isolated.length === 1 ? 'an isolated pawn' : 'isolated pawns'} on ${listFiles(weak.isolated)}`,
  ].filter((part): part is string => typeof part === 'string')
  return parts.length === 0 ? null : parts.join(' and ')
}

const DIAGONALS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const
const LINES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

/** Directions a piece slides in, with the pieces that can back it up along them. */
function slides(type: PieceType): { step: readonly [number, number]; partners: readonly PieceType[] }[] {
  const diagonal = DIAGONALS.map((step) => ({ step, partners: ['b', 'q'] as const }))
  const straight = LINES.map((step) => ({ step, partners: ['r', 'q'] as const }))
  if (type === 'b') return diagonal
  if (type === 'r') return straight
  if (type === 'q') return [...diagonal, ...straight]
  return []
}

const squareAt = (file: number, rank: number): Square | null =>
  file < 0 || file > 7 || rank < 0 || rank > 7 ? null : (`${FILES[file]}${rank + 1}` as Square)

/**
 * Enemy pieces a sliding piece on `from` hits through one friendly piece in front of it on the
 * same line (a battery, like a queen behind a bishop): the piece in front attacks the target
 * and the slider backs it up.
 */
function batteryTargets(board: BoardReader, from: Square, type: PieceType, color: Color): Square[] {
  const file = FILES.indexOf(from[0] as (typeof FILES)[number])
  const rank = Number(from[1]) - 1
  const found: Square[] = []
  for (const { step, partners } of slides(type)) {
    let passed = false
    for (let distance = 1; distance < 8; distance += 1) {
      const square = squareAt(file + step[0] * distance, rank + step[1] * distance)
      if (!square) break
      const piece = board.pieceAt(square)
      if (!piece) continue
      if (!passed && piece.color === color && partners.includes(piece.type)) {
        passed = true
        continue
      }
      if (passed && piece.color !== color) found.push(square)
      break
    }
  }
  return found
}

/**
 * What the piece that just moved attacks, directly or by backing up another piece on the same
 * line: pieces worth more than it or left undefended, and pawns that are undefended or attacked
 * more often than defended. Most valuable first.
 */
export function targetsOf(fenAfter: string, uci: string): PlacedPiece[] {
  const to = parseUci(uci).to
  const board = readBoard(fenAfter)
  const moved = board.pieceAt(to)
  if (!moved) return []
  const backed = batteryTargets(board, to, moved.type, moved.color)
  return board.pieces
    .filter((piece) => {
      if (piece.color === moved.color || piece.type === 'k') return false
      const attackers = board.attackers(piece.square, moved.color)
      const direct = attackers.includes(to)
      if (!direct && !backed.includes(piece.square)) return false
      const attacks = attackers.length + (direct ? 0 : 1)
      const defenders = board.attackers(piece.square, piece.color).length
      if (piece.type === 'p') return defenders === 0 || attacks > defenders
      return VALUES[piece.type] > VALUES[moved.type] || defenders === 0 || attacks > defenders
    })
    .toSorted((a, b) => VALUES[b.type] - VALUES[a.type])
}

/** "the queen on d5 and the pawn on f7": up to two targets, most valuable first. */
const targetWords = (targets: readonly PlacedPiece[]) =>
  targets
    .slice(0, 2)
    .map((piece) => `the ${NAMES[piece.type]} on ${piece.square}`)
    .join(' and ')

/**
 * What a move of a line does beyond its name: the material after a capture, a valuable or
 * loose piece it attacks, and pawn damage it leaves. Sentences, in order; often none.
 */
export function stepNotes(fenBefore: string, fenAfter: string, uci: string): string[] {
  const move = parseUci(uci)
  const mover: Color = fenBefore.split(' ')[1] === 'b' ? 'black' : 'white'
  const notes: string[] = []
  const before = readBoard(fenBefore)
  const after = readBoard(fenAfter)

  if (before.pieceAt(move.to) || before.pieces.length !== after.pieces.length) {
    notes.push(materialSentence(materialBalance(fenAfter)))
  }

  const targets = targetsOf(fenAfter, uci)
  if (targets.length > 0) {
    notes.push(`It attacks ${targetWords(targets)}${targets.length > 1 ? ' at once' : ''}.`)
  }

  for (const color of [mover, opposite(mover)]) {
    const damage = weaknessWords(
      newWeaknesses(pawnWeaknesses(fenBefore, color), pawnWeaknesses(fenAfter, color)),
    )
    if (damage) notes.push(`That leaves ${sideName(color)} with ${damage}.`)
  }
  return notes
}

export interface MistakeFacts {
  /** The move played and who played it. */
  san: string
  color: Color
  /** Positions around it, and the ends of Stockfish's lines after it and after its own choice. */
  fenBefore: string
  fenAfter: string
  endAfter: string
  /** The engine's preferred move and where its line ends; null when there is none. */
  best: { san: string; fenAfter: string; end: string } | null
  /** The opponent's best reply, if known. */
  reply: { san: string; uci: string; fenAfter: string } | null
  /** The player whose game it is, so the text can say "you". */
  owner: Color | null
}

/**
 * Why a move was a slip, compared with Stockfish's choice: the first that applies of material
 * lost, a piece left loose, a threat the opponent's reply makes (on the queen, or a double
 * attack), or pawn damage; otherwise a plain statement that the difference is in activity.
 */
export interface MistakeReason {
  /** Which kind of reason it is; `activity` means nothing concrete was found on the board. */
  kind: 'material' | 'loose' | 'threat' | 'structure' | 'activity'
  text: string
}

export function mistakeReason(facts: MistakeFacts): MistakeReason {
  const { san, color, best, owner } = facts
  const you = owner === color
  const subject = you ? 'you' : sideName(color)
  const possessive = you ? 'your' : `${sideName(color)}’s`
  const opponent = owner === opposite(color) ? 'you' : sideName(opposite(color))
  const sign = color === 'white' ? 1 : -1

  if (best) {
    const lost = sign * (materialBalance(best.end) - materialBalance(facts.endAfter))
    if (lost >= 1) {
      return {
        kind: 'material',
        text: `After ${san}, Stockfish’s line leaves ${subject} ${materialWords(lost)} worse off than after ${best.san}.`,
      }
    }
  }

  const loose = [...hangingPieces(facts.fenAfter, color).keys()].filter(
    (square) => !hangingPieces(facts.fenBefore, color).has(square),
  )
  const target = facts.reply && loose.find((square) => parseUci(facts.reply?.uci ?? '').to === square)
  if (target && facts.reply) {
    const piece = readBoard(facts.fenAfter).pieceAt(target as Square)
    return {
      kind: 'loose',
      text: `${san} leaves ${possessive} ${piece ? NAMES[piece.type] : 'piece'} on ${target} loose, and ${facts.reply.san} takes it.`,
    }
  }

  // The opponent's best reply makes a threat: time gained on the queen, or a double attack.
  const targets = facts.reply ? targetsOf(facts.reply.fenAfter, facts.reply.uci) : []
  if (facts.reply && targets.length > 0) {
    if (targets.length === 1 && targets[0]?.type === 'q') {
      return {
        kind: 'threat',
        text: `${san} lets ${opponent} gain time: ${facts.reply.san} attacks ${possessive} queen, so it has to move again.`,
      }
    }
    return {
      kind: 'threat',
      text: `${san} allows ${facts.reply.san}, which attacks ${targetWords(targets)}${targets.length > 1 ? ' at once' : ''}.`,
    }
  }

  if (best) {
    const damage = weaknessWords(
      newWeaknesses(pawnWeaknesses(best.end, color), pawnWeaknesses(facts.endAfter, color)),
    )
    if (damage)
      return {
        kind: 'structure',
        text: `After ${san}, Stockfish’s line leaves ${subject} with ${damage}; ${best.san} avoids that.`,
      }
  }

  return {
    kind: 'activity',
    text: best
      ? `Stockfish prefers ${best.san}: the difference is in how active the pieces are rather than in material.`
      : 'Stockfish found a better move here.',
  }
}
