/**
 * Choosing Lichess puzzles for the course Middlegame: Foundation
 * (docs/plans/middlegame-course.md, "Positions and puzzles"). Pure functions over the dump's
 * rows; the script does the reading.
 */
import { COURSE_BAND, MOTIFS, type MotifId } from '../../src/features/middlegame/motifs.ts'
import { goodPuzzle } from './openingExamples.ts'

export interface PuzzleRow {
  id: string
  fen: string
  moves: string
  rating: number
  deviation: number
  popularity: number
  plays: number
  themes: readonly string[]
  game: string
}

export const BAND_WIDTH = 100
/** The longest line kept, the opponent's first move included: three moves of the player's. */
export const MAX_PLIES = 7

const THEME_MOTIFS = new Map<string, MotifId[]>()
for (const motif of MOTIFS) {
  for (const theme of motif.themes) THEME_MOTIFS.set(theme, [...(THEME_MOTIFS.get(theme) ?? []), motif.id])
}

/** The course's motifs a puzzle belongs to. */
export const motifsOf = (themes: readonly string[]): MotifId[] => [
  ...new Set(themes.flatMap((theme) => THEME_MOTIFS.get(theme) ?? [])),
]

/** The hundred-point band of a rating, or null outside the course's range. */
export function bandOf(rating: number): number | null {
  if (rating < COURSE_BAND.min || rating >= COURSE_BAND.max) return null
  return Math.floor(rating / BAND_WIDTH) * BAND_WIDTH
}

/** A middlegame course leaves out endgame puzzles and long lines. */
export const usable = (row: PuzzleRow): boolean =>
  goodPuzzle(row) && !row.themes.includes('endgame') && row.moves.split(' ').length <= MAX_PLIES

/** How many of the course's other motifs a puzzle also carries: fewer teaches its motif more cleanly. */
const distractions = (row: PuzzleRow, motif: MotifId): number =>
  motifsOf(row.themes).filter((other) => other !== motif && other !== 'mate-in-1' && other !== 'mate-in-2')
    .length

/**
 * A motif's puzzles: per hundred-point band the cleanest, then most played, `perBand` of them,
 * returned easy to hard (by rating, then play count).
 */
export function chooseSet(rows: readonly PuzzleRow[], motif: MotifId, perBand: number): PuzzleRow[] {
  const bands = new Map<number, PuzzleRow[]>()
  for (const row of rows) {
    const band = bandOf(row.rating)
    if (band === null) continue
    const members = bands.get(band)
    if (members) members.push(row)
    else bands.set(band, [row])
  }
  return [...bands.values()]
    .flatMap((band) =>
      band
        .toSorted(
          (a, b) =>
            distractions(a, motif) - distractions(b, motif) || b.plays - a.plays || a.id.localeCompare(b.id),
        )
        .slice(0, perBand),
    )
    .toSorted((a, b) => a.rating - b.rating || b.plays - a.plays || a.id.localeCompare(b.id))
}

/** What a flipped puzzle defends against (docs/plans/middlegame-course.md, "Judging"). */
export type DefenceKind = 'fork' | 'pin' | 'mate' | 'material'

/**
 * The danger behind a puzzle's first move, when the puzzle can become "find the safe move": the
 * side to move in the dump's position is about to blunder into the solution. Only decisive
 * puzzles qualify, so the blunder is worth avoiding.
 */
export function defenceKind(themes: readonly string[]): DefenceKind | null {
  if (themes.includes('mate')) return 'mate'
  if (!themes.includes('crushing')) return null
  if (themes.includes('fork')) return 'fork'
  if (themes.includes('pin')) return 'pin'
  return 'material'
}
