/**
 * Reads chess diagrams drawn as text, as in Project Gutenberg's chess books:
 *
 *        ---------------------------------------
 *     8 | #R |    | #B | #Q |    | #R | #K |    |
 *       |---------------------------------------|
 *     7 | #P | #P |#Kt |    |    | #P | #P | #P |
 *
 * with `#` for Black's pieces, `^` for White's and Kt for the knight. A diagram has no side to
 * move, castling rights or move number, so only the piece placement (FEN's first field) is read.
 */

const PIECE_LETTERS: Readonly<Record<string, string>> = {
  K: 'k',
  Q: 'q',
  R: 'r',
  B: 'b',
  Kt: 'n',
  N: 'n',
  P: 'p',
}

/** One rank row: "8 | #R |    | ..." → its eight squares, or null if the line is not one. */
function rankRow(line: string): { rank: number; cells: string[] } | null {
  const match = /^\s*([1-8])\s*\|(.*)\|\s*$/.exec(line)
  if (!match) return null
  const cells = (match[2] ?? '').split('|').map((cell) => cell.trim())
  return cells.length === 8 ? { rank: Number(match[1]), cells } : null
}

function pieceLetter(cell: string): string | null | undefined {
  if (cell === '') return null
  const match = /^([#^])\s*(Kt|[KQRBNP])$/.exec(cell)
  if (!match) return undefined
  const letter = PIECE_LETTERS[match[2] ?? '']
  if (!letter) return undefined
  return match[1] === '^' ? letter.toUpperCase() : letter
}

/**
 * The piece placement of the first diagram in `lines`: eight rank rows from 8 down to 1.
 * Null when they are missing, out of order, or hold an unreadable square.
 */
export function diagramPlacement(lines: readonly string[]): string | null {
  const rows = lines.map(rankRow).filter((row) => row !== null)
  const start = rows.findIndex((row) => row.rank === 8)
  const board = rows.slice(start, start + 8)
  if (start < 0 || board.length !== 8 || board.some((row, index) => row.rank !== 8 - index)) return null
  const ranks: string[] = []
  for (const { cells } of board) {
    let text = ''
    let empty = 0
    for (const cell of cells) {
      const letter = pieceLetter(cell)
      if (letter === undefined) return null
      if (letter === null) {
        empty += 1
        continue
      }
      text += `${empty > 0 ? empty : ''}${letter}`
      empty = 0
    }
    ranks.push(`${text}${empty > 0 ? empty : ''}`)
  }
  return ranks.join('/')
}

/** The placement part of a FEN, for comparing a replayed game with a diagram. */
export const placementOf = (fen: string): string => fen.split(' ')[0] ?? ''
