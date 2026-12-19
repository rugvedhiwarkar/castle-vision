import { pick, type Rng } from '@/lib/random'

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const
export const COLORS = ['white', 'black'] as const

export type File = (typeof FILES)[number]
export type Rank = (typeof RANKS)[number]
export type Square = `${File}${Rank}`
export type Color = (typeof COLORS)[number]

/** All 64 squares, a1 → h8, file-major. */
export const SQUARES: readonly Square[] = FILES.flatMap((file) =>
  RANKS.map((rank) => `${file}${rank}` as const),
)

const FILE_SET: ReadonlySet<string> = new Set(FILES)
const RANK_SET: ReadonlySet<string> = new Set(RANKS)

export const isFile = (value: string): value is File => FILE_SET.has(value)
export const isRank = (value: string): value is Rank => RANK_SET.has(value)
export const isSquare = (value: string): value is Square =>
  value.length === 2 && isFile(value.charAt(0)) && isRank(value.charAt(1))

/** The square at zero-based file and rank indexes, or `null` off the board. */
export function squareAt(file: number, rank: number): Square | null {
  const fileName: File | undefined = FILES[file]
  const rankName: Rank | undefined = RANKS[rank]
  return fileName && rankName ? `${fileName}${rankName}` : null
}

export const opposite = (color: Color): Color => (color === 'white' ? 'black' : 'white')

/** Light or dark square colour; a1 is dark. */
export function squareShade(square: Square): 'light' | 'dark' {
  const file = FILES.indexOf(square.charAt(0) as File)
  const rank = RANKS.indexOf(square.charAt(1) as Rank)
  return (file + rank) % 2 === 0 ? 'dark' : 'light'
}

/** A random square, optionally excluding one (so drills never repeat back-to-back). */
export function randomSquare(rng: Rng, exclude?: Square): Square {
  return pick(exclude ? SQUARES.filter((square) => square !== exclude) : SQUARES, rng)
}

export const randomColor = (rng: Rng): Color => pick(COLORS, rng)
