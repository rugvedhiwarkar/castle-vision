import { z } from 'zod'
import { lossOf, TOLERANCE_CP } from '@/features/principles/judge'
import type { Square } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'
import { shuffle, type Rng } from '@/lib/random'
import { testQueue } from '@/features/endgames/drills/tests'
import { evenSpread } from './puzzleSets'
import { fitsIdea, IDEA_IDS, ideaFacts, isOpenIdea, type IdeaId } from './ideas'

/**
 * "Find the move" exercises of the course Middlegame: Foundation (docs/plans/middlegame-course.md,
 * "Judging"): positions from real games, flipped Lichess puzzles and positions set up by us, each
 * naming its idea, with every legal move scored by Stockfish offline
 * (`npm run data:middlegame-exercises`).
 *
 * - Right: carries out the idea and loses at most about half a pawn against the best move.
 * - Playable: within half a pawn, but another idea; the coach shows the intended one.
 * - Miss: loses more.
 */

const EXERCISES_URL = `${import.meta.env.BASE_URL}data/middlegame/exercises.v1.json`

const sourceSchema = z.discriminatedUnion('kind', [
  /** A real game from the Lichess database (CC0), cited by its link only. */
  z.object({ kind: z.literal('game'), url: z.string().url() }),
  z.object({ kind: z.literal('puzzle'), id: z.string().min(1) }),
  z.object({ kind: z.literal('set-up') }),
])

const exerciseSchema = z.object({
  id: z.string().min(1),
  set: z.string().min(1),
  fen: z.string().min(1),
  /** The move that led here (UCI), shown on the board. */
  lastMove: z.string().optional(),
  idea: z.enum(IDEA_IDS),
  /** The review card a miss brings back: a rule of the course. */
  card: z.string().min(1),
  scores: z.record(z.string(), z.number()),
  /** The tempting mistake, and what answers it: the game's move, or a flipped puzzle's blunder. */
  trap: z.object({ move: z.string(), reply: z.string().optional() }).optional(),
  source: sourceSchema,
})

const fileSchema = z.object({
  version: z.literal(1),
  engine: z.string(),
  exercises: z.array(exerciseSchema),
})

export type IdeaExercise = z.infer<typeof exerciseSchema>

export interface IdeaExercisePool {
  exercises: readonly IdeaExercise[]
  engine: string
}

export function decodeIdeaExercises(data: unknown): IdeaExercisePool {
  const file = fileSchema.parse(data)
  return { exercises: file.exercises, engine: file.engine }
}

let pending: Promise<IdeaExercisePool> | undefined

/** Loads the pool once per session; a failed load is not kept, so a retry can succeed. */
export function loadIdeaExercises(fetchImpl: typeof fetch = fetch): Promise<IdeaExercisePool> {
  pending ??= fetchImpl(EXERCISES_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to load the exercises (HTTP ${response.status})`)
      return response.json() as Promise<unknown>
    })
    .then(decodeIdeaExercises)
    .catch((error: unknown) => {
      pending = undefined
      throw error
    })
  return pending
}

export const exercisesInSet = (pool: IdeaExercisePool, set: string): IdeaExercise[] =>
  pool.exercises.filter((exercise) => exercise.set === set)

/** The most exercises a chapter's practice holds (the plan asks for 8 to 12). */
export const MAX_CHAPTER_EXERCISES = 12

/** A chapter's exercises: an even spread of its sets, which share the places, easy to hard in each. */
export const chapterIdeaExercises = (pool: IdeaExercisePool, sets: readonly string[]): IdeaExercise[] =>
  sets.flatMap((set) =>
    evenSpread(exercisesInSet(pool, set), Math.floor(MAX_CHAPTER_EXERCISES / Math.max(1, sets.length))),
  )

/**
 * A test: positions from `sets`, each set as evenly as the count allows (a set short of positions
 * lends its places to the others), no position twice.
 */
export function testIdeaExercises(
  rng: Rng,
  pool: IdeaExercisePool,
  sets: readonly string[],
  positions: number,
): IdeaExercise[] {
  const bySet = new Map(sets.map((set) => [set, shuffle(exercisesInSet(pool, set), rng)]))
  const available = sets.filter((set) => (bySet.get(set)?.length ?? 0) > 0)
  const used = new Set<string>()
  const unused = (set: string) => bySet.get(set)?.find((exercise) => !used.has(exercise.id))
  return testQueue(available, positions, rng).flatMap((set) => {
    const next = unused(set) ?? available.map(unused).find((exercise) => exercise !== undefined)
    if (!next) return []
    used.add(next.id)
    return [next]
  })
}

export type IdeaVerdict =
  { kind: 'right'; loss: number } | { kind: 'playable'; loss: number } | { kind: 'miss'; loss: number }

type Judged = Pick<IdeaExercise, 'fen' | 'idea' | 'scores'>

const fits = (fen: string, uci: string, idea: IdeaId): boolean => {
  if (isOpenIdea(idea)) return true
  const facts = ideaFacts(fen, parseUci(uci))
  return facts !== null && fitsIdea(idea, facts.tags)
}

/** Judges `uci`: within half a pawn and on the idea is right. */
export function judgeIdea({ fen, idea, scores }: Judged, uci: string): IdeaVerdict {
  const loss = lossOf(scores, uci)
  // The board facts are the slow part, and a move that loses too much doesn't need them.
  if (loss > TOLERANCE_CP) return { kind: 'miss', loss }
  return fits(fen, uci, idea) ? { kind: 'right', loss } : { kind: 'playable', loss }
}

/** The moves judged right, best first: the first is the one the coach shows. */
export const rightIdeaMoves = ({ fen, idea, scores }: Judged): string[] =>
  Object.entries(scores)
    .toSorted(([, a], [, b]) => b - a)
    .filter(([uci]) => lossOf(scores, uci) <= TOLERANCE_CP && fits(fen, uci, idea))
    .map(([uci]) => uci)

/** The piece a hint lights up: the one to move, never where it goes. */
export function ideaHintSquares(exercise: Judged): Square[] {
  const [best] = rightIdeaMoves(exercise)
  return best ? [parseUci(best).from] : []
}
