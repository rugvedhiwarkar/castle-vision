import {
  BINOMIAL,
  BLACK_BIT,
  comparePawns,
  edgeDistance,
  fileOf,
  flipFile,
  flipRank,
  LEAD_PAWN_INDEX,
  LEAD_PAWNS_SIZE,
  MAP_A1D1D4,
  MAP_B1H1H7,
  MAP_KK,
  MAP_PAWNS,
  offDiagonal,
  PIECE_CODES,
  rankOf,
} from './encoding'
import { splitMaterial } from './material'

/**
 * Reads one Syzygy table file (`.rtbw` win/draw/loss or `.rtbz` distance to zeroing) and looks
 * up positions in it. The layout and the index encoding follow Fathom (MIT) and Stockfish's
 * `tbprobe.cpp`; only the lookup of a single position is done here, the search around it
 * (captures, en passant, the side to move a DTZ table lacks) lives in `probe.ts`.
 */

export type TableKind = 'wdl' | 'dtz'

const MAGIC: Record<TableKind, readonly number[]> = {
  wdl: [0x71, 0xe8, 0x23, 0x5d],
  dtz: [0xd7, 0x66, 0x0c, 0xa5],
}

const FLAG_STM = 1
const FLAG_MAPPED = 2
const FLAG_WIN_PLIES = 4
const FLAG_LOSS_PLIES = 8
const FLAG_WIDE = 16
const FLAG_SINGLE_VALUE = 128

const MASK_64 = (1n << 64n) - 1n

/** One compressed sub-table: a side to move and, with pawns, a file of the leading pawn. */
interface PairsData {
  flags: number
  /** Piece codes in the order the table encodes them. */
  pieces: number[]
  /** Sizes of the piece groups, zero-terminated. */
  groupLength: number[]
  /** Multiplier of each group's index; the entry after the last group is the table size. */
  groupIndex: number[]
  /** The stored value when `flags` has FLAG_SINGLE_VALUE. */
  singleValue: number
  blockSize: number
  span: number
  sparseIndexSize: number
  blockCount: number
  blockLengthSize: number
  minSymbolLength: number
  lowestSymbolOffset: number
  base64: bigint[]
  /** For each symbol, how many values it stands for, minus one. */
  symbolLength: Int32Array
  treeOffset: number
  sparseIndexOffset: number
  blockLengthOffset: number
  dataOffset: number
  /** DTZ only: where each result's value map starts (byte offsets into the file). */
  mapStart: number[]
}

export interface SyzygyTable {
  /** The table's name, e.g. `KRPvKR`; the first side is white in the stored positions. */
  name: string
  kind: TableKind
  /** White's pieces in the table's own orientation, e.g. `KRP`. */
  whiteSide: string
  /** Both sides have the same pieces, so only white to move is stored. */
  symmetric: boolean
  hasPawns: boolean
  pieceCount: number
  /** Pawns of the leading colour and of the other colour. */
  pawnCount: [number, number]
  hasUniquePieces: boolean
  bytes: Uint8Array
  view: DataView
  /** `items[side][file]`, the file only for tables with pawns. */
  items: PairsData[][]
}

const emptyPairs = (): PairsData => ({
  flags: 0,
  pieces: [],
  groupLength: [],
  groupIndex: [],
  singleValue: 0,
  blockSize: 0,
  span: 0,
  sparseIndexSize: 0,
  blockCount: 0,
  blockLengthSize: 0,
  minSymbolLength: 0,
  lowestSymbolOffset: 0,
  base64: [],
  symbolLength: new Int32Array(0),
  treeOffset: 0,
  sparseIndexOffset: 0,
  blockLengthOffset: 0,
  dataOffset: 0,
  mapStart: [],
})

const countOf = (side: string, letter: string): number => [...side].filter((piece) => piece === letter).length

export class SyzygyFormatError extends Error {
  override name = 'SyzygyFormatError'
}

/** Parses the file `bytes` of table `name` (e.g. `KRPvKR`); throws on a damaged or wrong file. */
export function parseTable(name: string, kind: TableKind, bytes: Uint8Array): SyzygyTable {
  if (!MAGIC[kind].every((byte, i) => bytes[i] === byte)) {
    throw new SyzygyFormatError(`${name}.${kind}: not a Syzygy ${kind.toUpperCase()} table`)
  }
  const [white, black] = splitMaterial(name)
  const whitePawns = countOf(white, 'P')
  const blackPawns = countOf(black, 'P')
  // The leading colour is the one with fewer pawns (better compression), white on a tie.
  const whiteLeads = blackPawns === 0 || (whitePawns > 0 && blackPawns >= whitePawns)
  const table: SyzygyTable = {
    name,
    kind,
    whiteSide: white,
    symmetric: white === black,
    hasPawns: whitePawns + blackPawns > 0,
    pieceCount: white.length + black.length,
    pawnCount: whiteLeads ? [whitePawns, blackPawns] : [blackPawns, whitePawns],
    hasUniquePieces: [white, black].some((side) =>
      ['Q', 'R', 'B', 'N', 'P'].some((letter) => countOf(side, letter) === 1),
    ),
    bytes,
    view: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    items: [],
  }
  readLayout(table)
  return table
}

/** The sub-table for `side` (0 white to move, 1 black) and leading-pawn `file`. */
function pairsFor(table: SyzygyTable, side: number, file: number): PairsData {
  const sides = table.items.length
  const pairs = table.items[side % sides]?.[table.hasPawns ? file : 0]
  if (!pairs) throw new SyzygyFormatError(`${table.name}: no sub-table for side ${side}, file ${file}`)
  return pairs
}

function readLayout(table: SyzygyTable): void {
  const { bytes, view } = table
  let offset = 4
  const header = bytes[offset++] ?? 0
  if (Boolean(header & 2) !== table.hasPawns || Boolean(header & 1) !== !table.symmetric) {
    throw new SyzygyFormatError(`${table.name}: header does not match the material`)
  }
  const sides = table.kind === 'wdl' && !table.symmetric ? 2 : 1
  const files = table.hasPawns ? 4 : 1
  const bothPawns = table.hasPawns && table.pawnCount[1] > 0
  table.items = Array.from({ length: sides }, () => Array.from({ length: files }, emptyPairs))
  const pairs = (side: number, file: number) => pairsFor(table, side, file)

  for (let file = 0; file < files; file++) {
    const first = bytes[offset] ?? 0
    const second = bothPawns ? (bytes[offset + 1] ?? 0) : 0
    const order = [
      [first & 0xf, bothPawns ? second & 0xf : 0xf],
      [first >> 4, bothPawns ? second >> 4 : 0xf],
    ]
    offset += 1 + (bothPawns ? 1 : 0)
    for (let k = 0; k < table.pieceCount; k++, offset++) {
      const byte = bytes[offset] ?? 0
      for (let side = 0; side < sides; side++) pairs(side, file).pieces[k] = side ? byte >> 4 : byte & 0xf
    }
    for (let side = 0; side < sides; side++) setGroups(table, pairs(side, file), order[side] ?? [], file)
  }
  offset += offset & 1

  for (let file = 0; file < files; file++) {
    for (let side = 0; side < sides; side++) offset = readSizes(view, pairs(side, file), offset)
  }

  if (table.kind === 'dtz') offset = readDtzMaps(table, offset, files)

  for (let file = 0; file < files; file++) {
    for (let side = 0; side < sides; side++) {
      const d = pairs(side, file)
      d.sparseIndexOffset = offset
      offset += d.sparseIndexSize * 6
    }
  }
  for (let file = 0; file < files; file++) {
    for (let side = 0; side < sides; side++) {
      const d = pairs(side, file)
      d.blockLengthOffset = offset
      offset += d.blockLengthSize * 2
    }
  }
  for (let file = 0; file < files; file++) {
    for (let side = 0; side < sides; side++) {
      const d = pairs(side, file)
      offset = (offset + 0x3f) & ~0x3f
      d.dataOffset = offset
      offset += d.blockCount * d.blockSize
    }
  }
  if (offset > bytes.length) throw new SyzygyFormatError(`${table.name}: file is truncated`)
}

/**
 * Splits the pieces into groups (the leading group first, then runs of identical pieces) and
 * works out each group's multiplier; the table's own `order` says which group varies fastest.
 */
function setGroups(table: SyzygyTable, d: PairsData, order: readonly number[], file: number): void {
  let n = 0
  let firstLength = table.hasPawns ? 0 : table.hasUniquePieces ? 3 : 2
  d.groupLength[n] = 1
  for (let i = 1; i < table.pieceCount; i++) {
    if (--firstLength > 0 || d.pieces[i] === d.pieces[i - 1]) d.groupLength[n] = (d.groupLength[n] ?? 0) + 1
    else d.groupLength[++n] = 1
  }
  d.groupLength[++n] = 0

  const bothPawns = table.hasPawns && table.pawnCount[1] > 0
  let next = bothPawns ? 2 : 1
  const lead = d.groupLength[0] ?? 0
  let freeSquares = 64 - lead - (bothPawns ? (d.groupLength[1] ?? 0) : 0)
  let index = 1
  for (let k = 0; next < n || k === order[0] || k === order[1]; k++) {
    if (k === order[0]) {
      d.groupIndex[0] = index
      index *= table.hasPawns ? (LEAD_PAWNS_SIZE[lead]?.[file] ?? 0) : table.hasUniquePieces ? 31332 : 462
    } else if (k === order[1]) {
      d.groupIndex[1] = index
      index *= BINOMIAL[d.groupLength[1] ?? 0]?.[48 - lead] ?? 0
    } else {
      const length = d.groupLength[next] ?? 0
      d.groupIndex[next] = index
      index *= BINOMIAL[length]?.[freeSquares] ?? 0
      freeSquares -= length
      next++
    }
  }
  d.groupIndex[n] = index
}

function readSizes(view: DataView, d: PairsData, start: number): number {
  let offset = start
  d.flags = view.getUint8(offset++)
  if (d.flags & FLAG_SINGLE_VALUE) {
    d.singleValue = view.getUint8(offset++)
    return offset
  }
  const size = d.groupIndex[d.groupLength.indexOf(0)] ?? 0
  d.blockSize = 2 ** view.getUint8(offset++)
  d.span = 2 ** view.getUint8(offset++)
  d.sparseIndexSize = Math.ceil(size / d.span)
  const padding = view.getUint8(offset++)
  d.blockCount = view.getUint32(offset, true)
  offset += 4
  d.blockLengthSize = d.blockCount + padding
  const maxSymbolLength = view.getUint8(offset++)
  d.minSymbolLength = view.getUint8(offset++)
  d.lowestSymbolOffset = offset
  const lengths = maxSymbolLength - d.minSymbolLength + 1
  const lowest = (i: number) => BigInt(view.getUint16(d.lowestSymbolOffset + 2 * i, true))

  // Canonical Huffman: base64[i] is the smallest 64-bit left-aligned code of length i + min.
  d.base64 = Array.from({ length: lengths }, () => 0n)
  for (let i = lengths - 2; i >= 0; i--) {
    d.base64[i] = ((d.base64[i + 1] ?? 0n) + lowest(i) - lowest(i + 1)) / 2n
  }
  for (let i = 0; i < lengths; i++) {
    d.base64[i] = ((d.base64[i] ?? 0n) << BigInt(64 - i - d.minSymbolLength)) & MASK_64
  }
  offset += lengths * 2

  const symbols = view.getUint16(offset, true)
  offset += 2
  d.treeOffset = offset
  d.symbolLength = new Int32Array(symbols)
  const visited = new Uint8Array(symbols)
  for (let symbol = 0; symbol < symbols; symbol++) {
    if (!visited[symbol]) d.symbolLength[symbol] = symbolLength(view, d, symbol, visited)
  }
  return offset + symbols * 3 + (symbols & 1)
}

const left = (view: DataView, d: PairsData, symbol: number): number => {
  const at = d.treeOffset + 3 * symbol
  return ((view.getUint8(at + 1) & 0xf) << 8) | view.getUint8(at)
}

const right = (view: DataView, d: PairsData, symbol: number): number => {
  const at = d.treeOffset + 3 * symbol
  return (view.getUint8(at + 2) << 4) | (view.getUint8(at + 1) >> 4)
}

/** Values a symbol of the recursive-pairing tree expands into, minus one. */
function symbolLength(view: DataView, d: PairsData, symbol: number, visited: Uint8Array): number {
  visited[symbol] = 1
  const r = right(view, d, symbol)
  if (r === 0xfff) return 0
  const l = left(view, d, symbol)
  if (!visited[l]) d.symbolLength[l] = symbolLength(view, d, l, visited)
  if (!visited[r]) d.symbolLength[r] = symbolLength(view, d, r, visited)
  return (d.symbolLength[l] ?? 0) + (d.symbolLength[r] ?? 0) + 1
}

/** DTZ tables map stored values through a per-result table, for each file. */
function readDtzMaps(table: SyzygyTable, start: number, files: number): number {
  const { view } = table
  let offset = start
  for (let file = 0; file < files; file++) {
    const d = pairsFor(table, 0, file)
    if (!(d.flags & FLAG_MAPPED)) continue
    if (d.flags & FLAG_WIDE) {
      offset += offset & 1
      for (let i = 0; i < 4; i++) {
        d.mapStart[i] = offset + 2
        offset += 2 * view.getUint16(offset, true) + 2
      }
    } else {
      for (let i = 0; i < 4; i++) {
        d.mapStart[i] = offset + 1
        offset += view.getUint8(offset) + 1
      }
    }
  }
  return offset + (offset & 1)
}

/** The value stored at `index` in a sub-table: walk the sparse index, then decode the block. */
function decompress(view: DataView, d: PairsData, index: number): number {
  if (d.flags & FLAG_SINGLE_VALUE) return d.singleValue

  const k = Math.floor(index / d.span)
  let block = view.getUint32(d.sparseIndexOffset + 6 * k, true)
  let offset = view.getUint16(d.sparseIndexOffset + 6 * k + 4, true)
  offset += (index % d.span) - d.span / 2
  const blockLength = (b: number) => view.getUint16(d.blockLengthOffset + 2 * b, true)
  while (offset < 0) offset += blockLength(--block) + 1
  while (offset > blockLength(block)) offset -= blockLength(block++) + 1

  let pointer = d.dataOffset + block * d.blockSize
  let buffer = view.getBigUint64(pointer, false)
  pointer += 8
  let bufferBits = 64
  let symbol: number
  for (;;) {
    let length = 0
    while (buffer < (d.base64[length] ?? 0n)) length++
    symbol = Number((buffer - (d.base64[length] ?? 0n)) >> BigInt(64 - length - d.minSymbolLength))
    symbol += view.getUint16(d.lowestSymbolOffset + 2 * length, true)
    const values = (d.symbolLength[symbol] ?? 0) + 1
    if (offset < values) break
    offset -= values
    length += d.minSymbolLength
    buffer = (buffer << BigInt(length)) & MASK_64
    bufferBits -= length
    if (bufferBits <= 32) {
      bufferBits += 32
      buffer |= BigInt(view.getUint32(pointer, false)) << BigInt(64 - bufferBits)
      pointer += 4
    }
  }

  while (d.symbolLength[symbol]) {
    const l = left(view, d, symbol)
    const leftValues = (d.symbolLength[l] ?? 0) + 1
    if (offset < leftValues) symbol = l
    else {
      offset -= leftValues
      symbol = right(view, d, symbol)
    }
  }
  return left(view, d, symbol)
}

/** A position as the tables see it: each piece's square (a1 = 0) and code, and the side to move. */
export interface TablePosition {
  pieces: readonly { square: number; code: number }[]
  blackToMove: boolean
  /** White's pieces, sorted in Syzygy order (`KRP`). */
  whiteSide: string
}

/** A DTZ table stores one side to move only; the caller must search one ply instead. */
export const CHANGE_STM = Symbol('change side to move')

const DTZ_MAP_INDEX = [1, 3, 0, 2, 0] as const

/**
 * Looks `position` up in `table`. A WDL table gives -2 (loss) … 2 (win) for the side to move;
 * a DTZ table, given that result as `wdl`, gives the distance to zeroing in plies (always
 * positive) or `CHANGE_STM` when it stores the other side to move.
 */
export function probeTable(table: SyzygyTable, position: TablePosition, wdl = 0): number | typeof CHANGE_STM {
  const symmetricBlackToMove = table.symmetric && position.blackToMove
  const blackStronger = position.whiteSide !== table.whiteSide
  const flip = symmetricBlackToMove || blackStronger
  const flipColour = flip ? BLACK_BIT : 0
  const flipSquares = flip ? 56 : 0
  const stm = Number(flip) ^ Number(position.blackToMove)

  const squares: number[] = []
  const pieces: number[] = []
  let leadPawnCount = 0
  let tableFile = 0
  const ordered = position.pieces.toSorted((a, b) => a.square - b.square)
  let leadCode = -1
  if (table.hasPawns) {
    leadCode = (pairsFor(table, 0, 0).pieces[0] ?? 0) ^ flipColour
    for (const { square, code } of ordered) {
      if (code === leadCode) squares.push(square ^ flipSquares)
    }
    leadPawnCount = squares.length
    let best = 0
    for (let i = 1; i < leadPawnCount; i++)
      if (comparePawns(squares[best] ?? 0, squares[i] ?? 0) < 0) best = i
    ;[squares[0], squares[best]] = [squares[best] ?? 0, squares[0] ?? 0]
    tableFile = edgeDistance(fileOf(squares[0] ?? 0))
    pieces.push(...squares.map(() => (leadCode ^ flipColour) as number))
  }

  if (table.kind === 'dtz') {
    const flags = pairsFor(table, stm, tableFile).flags
    if ((flags & FLAG_STM) !== stm && !(table.symmetric && !table.hasPawns)) return CHANGE_STM
  }

  for (const { square, code } of ordered) {
    if (table.hasPawns && code === leadCode) continue
    squares.push(square ^ flipSquares)
    pieces.push(code ^ flipColour)
  }

  const d = pairsFor(table, stm, tableFile)
  const size = squares.length
  for (let i = leadPawnCount; i < size - 1; i++) {
    for (let j = i + 1; j < size; j++) {
      if (d.pieces[i] === pieces[j]) {
        ;[pieces[i], pieces[j]] = [pieces[j] ?? 0, pieces[i] ?? 0]
        ;[squares[i], squares[j]] = [squares[j] ?? 0, squares[i] ?? 0]
        break
      }
    }
  }

  if (fileOf(squares[0] ?? 0) > 3) for (let i = 0; i < size; i++) squares[i] = flipFile(squares[i] ?? 0)

  let index: number
  if (table.hasPawns) {
    index = LEAD_PAWN_INDEX[leadPawnCount]?.[squares[0] ?? 0] ?? 0
    const rest = squares.slice(1, leadPawnCount).toSorted(comparePawns)
    squares.splice(1, rest.length, ...rest)
    for (let i = 1; i < leadPawnCount; i++) index += BINOMIAL[i]?.[MAP_PAWNS[squares[i] ?? 0] ?? 0] ?? 0
  } else {
    if (rankOf(squares[0] ?? 0) > 3) for (let i = 0; i < size; i++) squares[i] = flipRank(squares[i] ?? 0)
    for (let i = 0; i < (d.groupLength[0] ?? 0); i++) {
      const off = offDiagonal(squares[i] ?? 0)
      if (off === 0) continue
      if (off > 0) {
        for (let j = i; j < size; j++) {
          const square = squares[j] ?? 0
          squares[j] = ((square >> 3) | (square << 3)) & 63
        }
      }
      break
    }
    index = leadingGroupIndex(table, squares)
  }

  index *= d.groupIndex[0] ?? 0
  let groupStart = d.groupLength[0] ?? 0
  let remainingPawns = table.hasPawns && table.pawnCount[1] > 0
  for (let next = 1; d.groupLength[next]; next++) {
    const length = d.groupLength[next] ?? 0
    const group = squares.slice(groupStart, groupStart + length).toSorted((a, b) => a - b)
    squares.splice(groupStart, length, ...group)
    let n = 0
    for (let i = 0; i < length; i++) {
      const square = group[i] ?? 0
      let adjust = 0
      for (let j = 0; j < groupStart; j++) if (square > (squares[j] ?? 0)) adjust++
      n += BINOMIAL[i + 1]?.[square - adjust - (remainingPawns ? 8 : 0)] ?? 0
    }
    remainingPawns = false
    index += n * (d.groupIndex[next] ?? 0)
    groupStart += length
  }

  const value = decompress(table.view, d, index)
  return table.kind === 'wdl' ? value - 2 : mapDtz(table, tableFile, value, wdl)
}

/** The index of the leading group of a table without pawns: the kings, or three unique pieces. */
function leadingGroupIndex(table: SyzygyTable, squares: readonly number[]): number {
  const [s0 = 0, s1 = 0, s2 = 0] = squares
  if (!table.hasUniquePieces) return MAP_KK[MAP_A1D1D4[s0] ?? 0]?.[s1] ?? 0
  const adjust1 = Number(s1 > s0)
  const adjust2 = Number(s2 > s0) + Number(s2 > s1)
  if (offDiagonal(s0)) return ((MAP_A1D1D4[s0] ?? 0) * 63 + (s1 - adjust1)) * 62 + s2 - adjust2
  if (offDiagonal(s1)) return (6 * 63 + rankOf(s0) * 28 + (MAP_B1H1H7[s1] ?? 0)) * 62 + s2 - adjust2
  if (offDiagonal(s2)) {
    return (
      6 * 63 * 62 + 4 * 28 * 62 + rankOf(s0) * 7 * 28 + (rankOf(s1) - adjust1) * 28 + (MAP_B1H1H7[s2] ?? 0)
    )
  }
  return (
    6 * 63 * 62 +
    4 * 28 * 62 +
    4 * 7 * 28 +
    rankOf(s0) * 7 * 6 +
    (rankOf(s1) - adjust1) * 6 +
    (rankOf(s2) - adjust2)
  )
}

/** Turns a stored DTZ value into plies, through the table's value map when it has one. */
function mapDtz(table: SyzygyTable, file: number, stored: number, wdl: number): number {
  const d = pairsFor(table, 0, file)
  let value = stored
  if (d.flags & FLAG_MAPPED) {
    const start = d.mapStart[DTZ_MAP_INDEX[wdl + 2] ?? 0] ?? 0
    value =
      d.flags & FLAG_WIDE ? table.view.getUint16(start + 2 * value, true) : (table.bytes[start + value] ?? 0)
  }
  // Values are stored in moves unless the table says plies; cursed results always in moves.
  // A loss counted in moves ends with the winner's zeroing move, so it takes one ply more.
  const inMoves =
    (wdl === 2 && !(d.flags & FLAG_WIN_PLIES)) ||
    (wdl === -2 && !(d.flags & FLAG_LOSS_PLIES)) ||
    wdl === 1 ||
    wdl === -1
  if (!inMoves) return value + 1
  return 2 * value + (wdl < 0 ? 2 : 1)
}

export const pieceCode = (letter: string): number => {
  const upper = letter.toUpperCase() as keyof typeof PIECE_CODES
  return PIECE_CODES[upper] + (letter === upper ? 0 : BLACK_BIT)
}
