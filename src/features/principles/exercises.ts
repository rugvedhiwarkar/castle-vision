import { z } from 'zod'
import { testQueue } from '@/features/endgames/drills/tests'
import { shuffle, type Rng } from '@/lib/random'
import { PRINCIPLE_IDS, type PrincipleId } from './catalogue'
import type { ScoredPosition } from './judge'

/**
 * The exercise pool of the course Opening Principles: Foundation: positions from real games,
 * Lichess puzzles and positions set up by us, each naming the rules it is about, with every
 * legal move scored by Stockfish offline (`npm run data:opening-exercises`). Served from
 * public/data, so exercises are instant and work offline.
 */

const EXERCISES_URL = `${import.meta.env.BASE_URL}data/opening-principles/exercises.v1.json`

const sourceSchema = z.discriminatedUnion('kind', [
  /** A real game from the Lichess database (CC0), cited by its link only. */
  z.object({ kind: z.literal('game'), url: z.string().url() }),
  z.object({ kind: z.literal('puzzle'), id: z.string().min(1) }),
  z.object({ kind: z.literal('set-up') }),
])

const exerciseSchema = z.object({
  id: z.string().min(1),
  /** The chapter set it belongs to, in teaching order within the set (easy to hard). */
  set: z.string().min(1),
  fen: z.string().min(1),
  /** The move that led here (UCI), shown on the board. */
  lastMove: z.string().optional(),
  principles: z.array(z.enum(PRINCIPLE_IDS)).min(1),
  scores: z.record(z.string(), z.number()),
  source: sourceSchema,
})

const fileSchema = z.object({
  version: z.literal(1),
  engine: z.string(),
  exercises: z.array(exerciseSchema),
})

export type Exercise = z.infer<typeof exerciseSchema> & ScoredPosition

export interface ExercisePool {
  exercises: readonly Exercise[]
  engine: string
}

export function decodeExercises(data: unknown): ExercisePool {
  const file = fileSchema.parse(data)
  return { exercises: file.exercises, engine: file.engine }
}

let pending: Promise<ExercisePool> | undefined

/** Loads the pool once per session; a failed load is not kept, so a retry can succeed. */
export function loadExercises(fetchImpl: typeof fetch = fetch): Promise<ExercisePool> {
  pending ??= fetchImpl(EXERCISES_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to load the exercises (HTTP ${response.status})`)
      return response.json() as Promise<unknown>
    })
    .then(decodeExercises)
    .catch((error: unknown) => {
      pending = undefined
      throw error
    })
  return pending
}

/** A chapter's exercises, easy to hard, as the course orders them. */
export const chapterExercises = (pool: ExercisePool, set: string): Exercise[] =>
  pool.exercises.filter((exercise) => exercise.set === set)

/** Exercises about `rule`, in random order: practice outside the course. */
export const ruleExercises = (pool: ExercisePool, rule: PrincipleId, rng: Rng): Exercise[] =>
  shuffle(
    pool.exercises.filter((exercise) => exercise.principles.includes(rule)),
    rng,
  )

/** The rules that have exercises, for the practice page. */
export const rulesWithExercises = (pool: ExercisePool): Set<PrincipleId> =>
  new Set(pool.exercises.flatMap((exercise) => exercise.principles))

/**
 * A test of the opening rules (docs/plans/opening-principles-course.md, "Chapters"): positions
 * drawn from the rules' exercise pools, each rule as evenly as the count allows (a rule short of positions lends its
 * places to the others), no position twice.
 */
export function testExercises(
  rng: Rng,
  pool: ExercisePool,
  rules: readonly PrincipleId[],
  positions: number,
): Exercise[] {
  const byRule = new Map(
    rules.map((rule) => [
      rule,
      shuffle(
        pool.exercises.filter((exercise) => exercise.principles[0] === rule),
        rng,
      ),
    ]),
  )
  const used = new Set<string>()
  const available = rules.filter((rule) => (byRule.get(rule)?.length ?? 0) > 0)
  const unused = (rule: PrincipleId) => byRule.get(rule)?.find((exercise) => !used.has(exercise.id))
  return testQueue(available, positions, rng).flatMap((rule) => {
    // A rule with fewer exercises than its share gives its place to another rule's.
    const next = unused(rule) ?? available.map(unused).find((exercise) => exercise !== undefined)
    if (!next) return []
    used.add(next.id)
    return [next]
  })
}
