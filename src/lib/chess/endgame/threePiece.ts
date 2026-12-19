/**
 * Exact distance to mate for king and queen, rook or pawn against a lone king.
 *
 * Syzygy tables count moves to the next pawn move or capture, not to mate, so "mate in
 * twelve" and the course's Clean grade need a table of their own (docs/plans/endgame-course.md,
 * "Tablebase"). These three endings are small enough (2 × 64³ positions) to solve in the
 * browser by retrograde analysis: start from the mates and walk backwards, ply by ply. The
 * pawn ending is solved last, reading the queen and rook tables for its promotions.
 */

export type ThreePieceMaterial = 'KQvK' | 'KRvK' | 'KPvK'
type StrongPiece = 'Q' | 'R' | 'P'

/** A position's value for the side to move. `plies` counts half-moves to mate (0 when mated). */
export type MateDistance = { result: 'win' | 'loss'; plies: number } | { result: 'draw' }

const WHITE = 0
const BLACK = 1
const SIZE = 2 * 64 * 64 * 64

/**
 * Stored values: 0 a draw (or not yet resolved), `n > 0` a win for the side to move in `n`
 * plies, `-(n + 1)` a loss in `n` plies, so being mated is -1.
 */
const DRAW = 0
const ILLEGAL = -32768
/** A defender that can capture the attacking piece always has a draw. */
const ESCAPES = 255

const fileOf = (square: number) => square & 7
const rankOf = (square: number) => square >> 3
const indexOf = (stm: number, whiteKing: number, blackKing: number, piece: number) =>
  ((stm * 64 + whiteKing) * 64 + blackKing) * 64 + piece

const adjacent = (a: number, b: number) =>
  Math.abs(fileOf(a) - fileOf(b)) <= 1 && Math.abs(rankOf(a) - rankOf(b)) <= 1

const KING_STEPS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const
const ROOK_STEPS = KING_STEPS.filter(([df, dr]) => df === 0 || dr === 0)

const step = (square: number, df: number, dr: number): number | null => {
  const file = fileOf(square) + df
  const rank = rankOf(square) + dr
  return file < 0 || file > 7 || rank < 0 || rank > 7 ? null : rank * 8 + file
}

const KING_MOVES: readonly (readonly number[])[] = Array.from({ length: 64 }, (_, square) =>
  KING_STEPS.map(([df, dr]) => step(square, df, dr)).filter((target) => target !== null),
)

const rays = (steps: readonly (readonly [number, number])[]) =>
  Array.from({ length: 64 }, (_, from) =>
    steps.map(([df, dr]) => {
      const ray: number[] = []
      for (let square = step(from, df, dr); square !== null; square = step(square, df, dr)) ray.push(square)
      return ray
    }),
  )
const RAYS = { Q: rays(KING_STEPS), R: rays(ROOK_STEPS) }

/** Squares a queen or rook on `from` reaches, stopping before any square in `blockers`. */
function slides(piece: 'Q' | 'R', from: number, blockers: readonly number[]): number[] {
  const targets: number[] = []
  for (const ray of RAYS[piece][from] ?? []) {
    for (const square of ray) {
      if (blockers.includes(square)) break
      targets.push(square)
    }
  }
  return targets
}

/** Whether white's `piece` on `from` attacks `target`, with the white king on `whiteKing` in the way. */
function attacks(piece: StrongPiece, from: number, target: number, whiteKing: number): boolean {
  const df = fileOf(target) - fileOf(from)
  const dr = rankOf(target) - rankOf(from)
  if (piece === 'P') return dr === 1 && Math.abs(df) === 1
  if (df === 0 && dr === 0) return false
  const onLine = df === 0 || dr === 0 || (piece === 'Q' && Math.abs(df) === Math.abs(dr))
  if (!onLine) return false
  // The line is open unless the white king stands between the piece and the target.
  const stepFile = Math.sign(df)
  const stepRank = Math.sign(dr)
  for (let square = step(from, stepFile, stepRank); square !== null && square !== target;) {
    if (square === whiteKing) return false
    square = step(square, stepFile, stepRank)
  }
  return true
}

function isLegal(
  piece: StrongPiece,
  stm: number,
  whiteKing: number,
  blackKing: number,
  square: number,
): boolean {
  if (whiteKing === blackKing || square === whiteKing || square === blackKing) return false
  if (adjacent(whiteKing, blackKing)) return false
  if (piece === 'P' && (rankOf(square) === 0 || rankOf(square) === 7)) return false
  // The side not to move may not be in check; black's lone king never gives check.
  return stm === BLACK || !attacks(piece, square, blackKing, whiteKing)
}

/** Where white's piece on `square` stood before its last move. */
function pieceOrigins(piece: StrongPiece, square: number, whiteKing: number, blackKing: number): number[] {
  if (piece !== 'P') return slides(piece, square, [whiteKing, blackKing])
  const origins: number[] = []
  const single = square - 8
  if (rankOf(single) >= 1 && single !== whiteKing && single !== blackKing) {
    origins.push(single)
    const double = square - 16
    if (rankOf(square) === 3 && double !== whiteKing && double !== blackKing) origins.push(double)
  }
  return origins
}

/** Black king moves that are legal, and whether one of them captures the piece safely. */
function blackKingMoves(
  piece: StrongPiece,
  whiteKing: number,
  blackKing: number,
  square: number,
): { targets: number[]; escapes: boolean } {
  const targets: number[] = []
  let escapes = false
  for (const target of KING_MOVES[blackKing] ?? []) {
    if (adjacent(target, whiteKing)) continue
    if (target === square) {
      escapes = true
      continue
    }
    if (!attacks(piece, square, target, whiteKing)) targets.push(target)
  }
  return { targets, escapes }
}

class Buckets {
  private readonly buckets: number[][] = []
  push(plies: number, index: number) {
    ;(this.buckets[plies] ??= []).push(index)
  }
  at(plies: number): readonly number[] {
    return this.buckets[plies] ?? []
  }
  get length() {
    return this.buckets.length
  }
}

function solve(piece: StrongPiece, promotions: ReadonlyMap<'Q' | 'R', Int16Array>): Int16Array {
  const values = new Int16Array(SIZE)
  const counters = new Uint8Array(SIZE)
  const buckets = new Buckets()

  for (let whiteKing = 0; whiteKing < 64; whiteKing++) {
    for (let blackKing = 0; blackKing < 64; blackKing++) {
      for (let square = 0; square < 64; square++) {
        const whiteIndex = indexOf(WHITE, whiteKing, blackKing, square)
        const blackIndex = indexOf(BLACK, whiteKing, blackKing, square)
        values[whiteIndex] = isLegal(piece, WHITE, whiteKing, blackKing, square) ? DRAW : ILLEGAL
        if (!isLegal(piece, BLACK, whiteKing, blackKing, square)) {
          values[blackIndex] = ILLEGAL
          continue
        }
        const { targets, escapes } = blackKingMoves(piece, whiteKing, blackKing, square)
        counters[blackIndex] = escapes ? ESCAPES : targets.length
        if (!escapes && targets.length === 0 && attacks(piece, square, blackKing, whiteKing)) {
          buckets.push(0, blackIndex)
        }
        if (piece === 'P' && rankOf(square) === 6 && values[whiteIndex] === DRAW) {
          const win = promotionWin(promotions, whiteKing, blackKing, square + 8)
          if (win !== null) buckets.push(win, whiteIndex)
        }
      }
    }
  }

  for (let plies = 0; plies < buckets.length; plies++) {
    for (const index of buckets.at(plies)) {
      if (values[index] !== DRAW) continue
      const stm = index >> 18
      values[index] = stm === WHITE ? plies : -(plies + 1)
      const whiteKing = (index >> 12) & 63
      const blackKing = (index >> 6) & 63
      const square = index & 63
      if (stm === BLACK) {
        // Black is lost here, so every white move that led here wins.
        for (const origin of KING_MOVES[whiteKing] ?? []) {
          if (origin !== square && isLegal(piece, WHITE, origin, blackKing, square)) {
            buckets.push(plies + 1, indexOf(WHITE, origin, blackKing, square))
          }
        }
        for (const origin of pieceOrigins(piece, square, whiteKing, blackKing)) {
          if (isLegal(piece, WHITE, whiteKing, blackKing, origin)) {
            buckets.push(plies + 1, indexOf(WHITE, whiteKing, blackKing, origin))
          }
        }
      } else {
        // White wins here; a black position is lost once all its moves lead to such wins.
        for (const origin of KING_MOVES[blackKing] ?? []) {
          if (origin === whiteKing || origin === square) continue
          const previous = indexOf(BLACK, whiteKing, origin, square)
          if (values[previous] === ILLEGAL || counters[previous] === ESCAPES) continue
          counters[previous] = (counters[previous] ?? 0) - 1
          if (counters[previous] === 0) buckets.push(plies + 1, previous)
        }
      }
    }
  }
  return values
}

/** The fastest win by promoting on `target` to a queen or rook, if either wins. */
function promotionWin(
  promotions: ReadonlyMap<'Q' | 'R', Int16Array>,
  whiteKing: number,
  blackKing: number,
  target: number,
): number | null {
  if (target === whiteKing || target === blackKing) return null
  let best: number | null = null
  for (const table of promotions.values()) {
    const value = table[indexOf(BLACK, whiteKing, blackKing, target)] ?? DRAW
    // Black lost in n plies is stored as -(n + 1): the promotion itself makes it n + 1.
    if (value < 0 && value !== ILLEGAL && (best === null || -value < best)) best = -value
  }
  return best
}

const solved = new Map<ThreePieceMaterial, Int16Array>()

function solvedTable(material: ThreePieceMaterial): Int16Array {
  const cached = solved.get(material)
  if (cached) return cached
  const values =
    material === 'KPvK'
      ? solve(
          'P',
          new Map<'Q' | 'R', Int16Array>([
            ['Q', solvedTable('KQvK')],
            ['R', solvedTable('KRvK')],
          ]),
        )
      : solve(material === 'KQvK' ? 'Q' : 'R', new Map())
  solved.set(material, values)
  return values
}

const PIECES: Readonly<Record<string, ThreePieceMaterial | undefined>> = { q: 'KQvK', r: 'KRvK', p: 'KPvK' }

interface Placement {
  material: ThreePieceMaterial
  stm: number
  whiteKing: number
  blackKing: number
  square: number
}

/** Reads a FEN of one of the three endings, turning the board round when black has the piece. */
function readPlacement(fen: string): Placement | null {
  const [board = '', turn = 'w'] = fen.split(' ')
  const kings: Partial<Record<'K' | 'k', number>> = {}
  let piece: { letter: string; square: number } | null = null
  const ranks = board.split('/')
  if (ranks.length !== 8) return null
  for (const [row, text] of ranks.entries()) {
    let file = 0
    for (const char of text) {
      if (/\d/.test(char)) {
        file += Number(char)
        continue
      }
      const square = (7 - row) * 8 + file++
      if (char === 'K' || char === 'k') kings[char] = square
      else if (piece) return null
      else piece = { letter: char, square }
    }
  }
  if (kings.K === undefined || kings.k === undefined || !piece) return null
  const white = piece.letter === piece.letter.toUpperCase()
  const material = PIECES[piece.letter.toLowerCase()]
  if (!material) return null
  const stm = turn === 'w' ? WHITE : BLACK
  // With black holding the piece, mirror the ranks and swap the colours.
  const flip = (square: number) => (white ? square : square ^ 56)
  return {
    material,
    stm: white ? stm : 1 - stm,
    whiteKing: flip(white ? kings.K : kings.k),
    blackKing: flip(white ? kings.k : kings.K),
    square: flip(piece.square),
  }
}

/**
 * The distance to mate in `fen`, a position of king and queen, rook or pawn against a lone
 * king (either colour). `null` for any other material or an illegal position. The first call
 * per ending solves it (a fraction of a second); later calls are lookups.
 */
export function threePieceMateDistance(fen: string): MateDistance | null {
  const placement = readPlacement(fen)
  if (!placement) return null
  const { material, stm, whiteKing, blackKing, square } = placement
  const value = solvedTable(material)[indexOf(stm, whiteKing, blackKing, square)]
  if (value === undefined || value === ILLEGAL) return null
  if (value > 0) return { result: 'win', plies: value }
  if (value < 0) return { result: 'loss', plies: -value - 1 }
  return { result: 'draw' }
}
