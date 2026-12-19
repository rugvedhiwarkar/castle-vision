import { z } from 'zod'
import type { Puzzle } from '@/features/tactics/puzzle'
import { MOTIF_IDS, type MotifId } from './motifs'

/**
 * The course's puzzle sets, one per motif, easy to hard (`npm run data:middlegame-puzzles`). A
 * chapter practises an even spread of its set; the rest stays unseen for the review cards.
 */

const SETS_URL = `${import.meta.env.BASE_URL}data/middlegame/puzzles.v1.json`

/** Puzzles in a chapter's practice (the plan asks for 15 to 25). */
export const CHAPTER_PUZZLES = 20

const fileSchema = z.object({
  version: z.literal(1),
  source: z.string(),
  sets: z.array(
    z.object({
      motif: z.enum(MOTIF_IDS),
      puzzles: z.array(
        z.tuple([z.string().min(1), z.string().min(1), z.string().min(1), z.number().int(), z.string()]),
      ),
    }),
  ),
})

export type PuzzleSets = ReadonlyMap<MotifId, readonly Puzzle[]>

export function decodePuzzleSets(data: unknown): PuzzleSets {
  const file = fileSchema.parse(data)
  return new Map(
    file.sets.map(({ motif, puzzles }) => [
      motif,
      puzzles.map(([id, fen, moves, rating, themes]): Puzzle => ({
        id,
        fen,
        moves: moves.split(' '),
        rating,
        themes: themes ? themes.split(' ') : [],
      })),
    ]),
  )
}

let pending: Promise<PuzzleSets> | undefined

/** Loads the sets once per session; a failed load is not kept, so a retry can succeed. */
export function loadPuzzleSets(fetchImpl: typeof fetch = fetch): Promise<PuzzleSets> {
  pending ??= fetchImpl(SETS_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to load the puzzles (HTTP ${response.status})`)
      return response.json() as Promise<unknown>
    })
    .then(decodePuzzleSets)
    .catch((error: unknown) => {
      pending = undefined
      throw error
    })
  return pending
}

/** An even spread of `items`, first and last included: a chapter climbs from easy to hard. */
export function evenSpread<T>(items: readonly T[], count: number): T[] {
  if (items.length <= count) return [...items]
  if (count <= 1) return items.slice(0, count)
  const step = (items.length - 1) / (count - 1)
  return Array.from({ length: count }, (_, index) => items[Math.round(index * step)]).flatMap((item) =>
    item === undefined ? [] : [item],
  )
}

/** An even spread of a set, so a chapter climbs from its easiest puzzles to its hardest. */
export const chapterPuzzles = (set: readonly Puzzle[], count = CHAPTER_PUZZLES): Puzzle[] =>
  evenSpread(set, count)

export interface ChapterPuzzle {
  puzzle: Puzzle
  motif: MotifId
}

/**
 * A chapter's puzzles from one or several motifs, easy to hard. Several motifs share the chapter
 * evenly, at least three puzzles each, so a chapter on mating patterns meets every pattern.
 */
export function motifPuzzles(sets: PuzzleSets, motifs: readonly MotifId[]): ChapterPuzzle[] {
  const each = Math.max(3, Math.ceil(CHAPTER_PUZZLES / Math.max(1, motifs.length)))
  return motifs
    .flatMap((motif) => chapterPuzzles(sets.get(motif) ?? [], each).map((puzzle) => ({ puzzle, motif })))
    .toSorted((a, b) => a.puzzle.rating - b.puzzle.rating)
}

/** The puzzles a chapter does not use: fresh positions for the review. */
export function reservePuzzles(set: readonly Puzzle[], count = CHAPTER_PUZZLES): Puzzle[] {
  const used = new Set(chapterPuzzles(set, count).map((puzzle) => puzzle.id))
  return set.filter((puzzle) => !used.has(puzzle.id))
}
