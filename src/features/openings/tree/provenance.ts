import { z } from 'zod'
import { positionKey } from '@/lib/chess/position'
import type { TreeMove } from './build'
import type { TreeRules } from './rules'

/**
 * The provenance log of a built tree: for every move, the rule and the data that put it
 * there. Committed next to the tree's PGN, it is the record that a course was built
 * independently, from Lichess statistics and the engine.
 */

export const PROVENANCE_VERSION = 1

const statsSchema = z.object({
  of: z.number().int().nonnegative(),
  games: z.number().int().nonnegative(),
  share: z.number().min(0).max(1),
  score: z.number().min(0).max(1),
})

const evalSchema = z.object({
  source: z.enum(['lichess-cloud', 'stockfish']),
  depth: z.number().int().nonnegative(),
  cp: z.number().nullable(),
  bestSan: z.string(),
  bestCp: z.number(),
})

const entrySchema = z.object({
  /** The moves from the initial position up to and including this one, in SAN. */
  path: z.string(),
  /** `<position key>|<uci>`, as course cards are keyed. */
  key: z.string(),
  san: z.string(),
  byPlayer: z.boolean(),
  rule: z.enum(['start', 'fixed', 'engine', 'practical', 'decisive', 'covered', 'punish']),
  stats: statsSchema.nullable(),
  eval: evalSchema.nullable(),
  lossCp: z.number().nullable(),
  end: z
    .enum(['depth', 'few-games', 'no-replies', 'transposition', 'punished', 'game-over', 'no-engine-move'])
    .nullable(),
})

export const provenanceSchema = z.object({
  version: z.literal(PROVENANCE_VERSION),
  tree: z.string(),
  title: z.string(),
  builtAt: z.string(),
  /** When the explorer statistics were fetched (answers are cached, so rebuilds reuse them). */
  statsFetched: z.object({ from: z.string(), to: z.string() }).nullable(),
  rules: z.object({
    ratings: z.array(z.number()),
    speeds: z.array(z.string()),
    coverShare: z.number(),
    wideUntilMove: z.number(),
    deepCoverShare: z.number(),
    rareShare: z.number(),
    rareLossCp: z.number(),
    toleranceCp: z.number(),
    decisiveCp: z.number(),
    practicalMargin: z.number(),
    minGames: z.number(),
    minMoveGames: z.number(),
    maxMoves: z.number(),
    punishMoves: z.number(),
  }),
  moves: z.array(entrySchema),
})

export type Provenance = z.infer<typeof provenanceSchema>
export type ProvenanceEntry = Provenance['moves'][number]

export const moveKey = (fenBefore: string, uci: string): string => `${positionKey(fenBefore)}|${uci}`

/** Every move of the tree, depth first in PGN order. */
export function provenanceOf(
  tree: { id: string; title: string },
  moves: readonly TreeMove[],
  rules: TreeRules,
  builtAt: Date,
  statsFetched: Provenance['statsFetched'] = null,
): Provenance {
  const entries: ProvenanceEntry[] = []
  const visit = (nodes: readonly TreeMove[], path: readonly string[]) => {
    for (const node of nodes) {
      const here = [...path, node.san]
      entries.push({
        path: here.join(' '),
        key: moveKey(node.fenBefore, node.uci),
        san: node.san,
        byPlayer: node.byPlayer,
        rule: node.rule,
        stats: node.stats,
        eval: node.eval,
        lossCp: node.lossCp,
        end: node.end,
      })
      visit(node.children, here)
    }
  }
  visit(moves, [])
  return {
    version: PROVENANCE_VERSION,
    tree: tree.id,
    title: tree.title,
    builtAt: builtAt.toISOString(),
    statsFetched,
    rules: { ...rules, ratings: [...rules.ratings], speeds: [...rules.speeds] },
    moves: entries,
  }
}
