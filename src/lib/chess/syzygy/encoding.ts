/**
 * The lookup tables Syzygy uses to turn a placement of pieces into an index, built once at
 * load. They follow the format by Ronald de Man as documented in Fathom (MIT) and Stockfish's
 * `tbprobe.cpp`; squares run a1 = 0 to h8 = 63.
 */

export const fileOf = (square: number): number => square & 7
export const rankOf = (square: number): number => square >> 3
/** Positive above the a1–h8 diagonal, zero on it, negative below. */
export const offDiagonal = (square: number): number => rankOf(square) - fileOf(square)
export const flipFile = (square: number): number => square ^ 7
export const flipRank = (square: number): number => square ^ 56
export const edgeDistance = (file: number): number => Math.min(file, 7 - file)

const adjacentOrSame = (a: number, b: number): boolean =>
  Math.abs(fileOf(a) - fileOf(b)) <= 1 && Math.abs(rankOf(a) - rankOf(b)) <= 1

const SQUARES = Array.from({ length: 64 }, (_, square) => square)

/** Squares below the a1–h8 diagonal (b1–h1–h7), numbered 0..27. */
export const MAP_B1H1H7 = new Int32Array(64).fill(-1)
/** The a1–d1–d4 triangle, numbered 0..9, squares on the diagonal last. */
export const MAP_A1D1D4 = new Int32Array(64).fill(-1)
/** The 462 placements of two kings with the first in the a1–d1–d4 triangle. */
export const MAP_KK: readonly Int32Array[] = Array.from({ length: 10 }, () => new Int32Array(64).fill(-1))
/** `BINOMIAL[k][n]`: ways to choose k of n squares. */
export const BINOMIAL: readonly Float64Array[] = Array.from({ length: 6 }, () => new Float64Array(64))
/** Pawn squares a2–h7 numbered from the edges inwards, so the leading pawn has the highest value. */
export const MAP_PAWNS = new Int32Array(64)
/** `LEAD_PAWN_INDEX[count][square]`: index offset of a leading pawn group by its first pawn. */
export const LEAD_PAWN_INDEX: readonly Float64Array[] = Array.from({ length: 6 }, () => new Float64Array(64))
/** `LEAD_PAWNS_SIZE[count][file]`: placements of a leading pawn group per file a–d. */
export const LEAD_PAWNS_SIZE: readonly Float64Array[] = Array.from({ length: 6 }, () => new Float64Array(4))

{
  let code = 0
  for (const square of SQUARES) if (offDiagonal(square) < 0) MAP_B1H1H7[square] = code++

  code = 0
  const diagonal: number[] = []
  for (const square of SQUARES.filter((s) => s <= 27 && fileOf(s) <= 3)) {
    if (offDiagonal(square) < 0) MAP_A1D1D4[square] = code++
    else if (offDiagonal(square) === 0) diagonal.push(square)
  }
  for (const square of diagonal) MAP_A1D1D4[square] = code++

  code = 0
  const bothOnDiagonal: [number, number][] = []
  for (let index = 0; index < 10; index++) {
    for (const first of SQUARES) {
      if (MAP_A1D1D4[first] !== index) continue
      for (const second of SQUARES) {
        if (adjacentOrSame(first, second)) continue
        if (offDiagonal(first) === 0 && offDiagonal(second) > 0) continue
        const kings = MAP_KK[index]
        if (!kings) continue
        if (offDiagonal(first) === 0 && offDiagonal(second) === 0) bothOnDiagonal.push([index, second])
        else kings[second] = code++
      }
    }
  }
  for (const [index, second] of bothOnDiagonal) {
    const kings = MAP_KK[index]
    if (kings) kings[second] = code++
  }

  const row0 = BINOMIAL[0]
  if (row0) row0[0] = 1
  for (let n = 1; n < 64; n++) {
    for (let k = 0; k < 6 && k <= n; k++) {
      const row = BINOMIAL[k]
      if (!row) continue
      row[n] = (k > 0 ? (BINOMIAL[k - 1]?.[n - 1] ?? 0) : 0) + (k < n ? (row[n - 1] ?? 0) : 0)
    }
  }

  let available = 47
  for (let count = 1; count <= 5; count++) {
    for (let file = 0; file < 4; file++) {
      let index = 0
      for (let rank = 1; rank <= 6; rank++) {
        const square = rank * 8 + file
        if (count === 1) {
          MAP_PAWNS[square] = available--
          MAP_PAWNS[flipFile(square)] = available--
        }
        const leadIndex = LEAD_PAWN_INDEX[count]
        if (leadIndex) leadIndex[square] = index
        index += BINOMIAL[count - 1]?.[MAP_PAWNS[square] ?? 0] ?? 0
      }
      const sizes = LEAD_PAWNS_SIZE[count]
      if (sizes) sizes[file] = index
    }
  }
}

/** Orders pawns by `MAP_PAWNS`: the last is nearest the edge and lowest. */
export const comparePawns = (a: number, b: number): number => (MAP_PAWNS[a] ?? 0) - (MAP_PAWNS[b] ?? 0)

/** Piece codes as stored in the tables: white pawn 1 … white king 6, black adds 8. */
export const PIECE_CODES = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6 } as const
export const BLACK_BIT = 8
