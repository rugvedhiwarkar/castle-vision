import { applySan, INITIAL_FEN, positionKey, sideToMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { toUci } from '@/lib/chess/uci'
import { inSequence } from '@/lib/sequence'
import {
  chooseOurMove,
  coveredReplies,
  isPunishable,
  rareReplies,
  replyLossCp,
  type Evaluation,
  type MoveStats,
  type PositionStats,
  type TreeRules,
} from './rules'

/**
 * Builds a repertoire tree from data: at the player's turn the rules pick one move, at the
 * opponent's turn every reply that is common enough (or bad enough to punish) is followed.
 * Each move records why it is there, which becomes the chapter's provenance log.
 */

export interface TreeSpec {
  id: string
  title: string
  side: Color
  /** Moves from the initial position to where the tree starts, in SAN. */
  start: readonly string[]
  /** Moves decided by the plan rather than the data: space-separated SAN path → our move. */
  fixed?: Readonly<Record<string, string>>
  /**
   * A shallower depth than the course rules allow, in our moves: for the set-ups a course
   * teaches without deep theory (the rare defences). Never deeper than the rules.
   */
  maxMoves?: number
}

/** The rules a tree is built by: the course's, with the tree's own depth limit if it has one. */
export const treeRules = (spec: Pick<TreeSpec, 'maxMoves'>, rules: TreeRules): TreeRules =>
  spec.maxMoves === undefined ? rules : { ...rules, maxMoves: Math.min(rules.maxMoves, spec.maxMoves) }

/** Why a move is in the tree. */
export type MoveRule = 'start' | 'fixed' | 'engine' | 'practical' | 'decisive' | 'covered' | 'punish'

/** Why a line stops where it does. */
export type LineEnd =
  'depth' | 'few-games' | 'no-replies' | 'transposition' | 'punished' | 'game-over' | 'no-engine-move'

export interface StatsNote {
  /** Games in the position the move was played from. */
  of: number
  games: number
  share: number
  score: number
}

export interface EvalNote {
  source: Evaluation['source']
  depth: number
  /** The move's own score from its mover's side, when the engine ranked it. */
  cp: number | null
  bestSan: string
  bestCp: number
}

export interface TreeMove {
  san: string
  uci: string
  fenBefore: string
  fenAfter: string
  byPlayer: boolean
  rule: MoveRule
  stats: StatsNote | null
  eval: EvalNote | null
  /** For a punished reply: how much it loses, in centipawns. */
  lossCp: number | null
  /** Set on the last move of a line. */
  end: LineEnd | null
  /** The first child continues the main line. */
  children: TreeMove[]
}

export interface TreeSources {
  /** Statistics for the side to move; `null` when the position has no games. */
  stats(fen: string): Promise<PositionStats | null>
  /** `null` when no engine evaluation can be had. */
  evaluate(fen: string): Promise<Evaluation | null>
}

export class TreeError extends Error {
  override name = 'TreeError'
}

interface Walk {
  spec: TreeSpec
  sources: TreeSources
  rules: TreeRules
  /** Positions already in the tree: a transposition ends its line instead of repeating a subtree. */
  seen: Set<string>
  onVisit: ((path: readonly string[]) => void) | undefined
}

interface Branch {
  /** How many moves the player has made so far. */
  playerMoves: number
  /** Player moves left in a punishing line; `null` outside one. */
  punishLeft: number | null
}

const statsNote = (move: MoveStats, of: number): StatsNote => ({
  of,
  games: move.games,
  share: move.share,
  score: move.score,
})

function evalNote(evaluation: Evaluation, uci: string): EvalNote | null {
  const [best] = evaluation.candidates
  if (!best) return null
  return {
    source: evaluation.source,
    depth: evaluation.depth,
    cp: evaluation.candidates.find((candidate) => candidate.uci === uci)?.cp ?? null,
    bestSan: best.san,
    bestCp: best.cp,
  }
}

function makeMove(
  fen: string,
  san: string,
  byPlayer: boolean,
  note: Pick<TreeMove, 'rule' | 'stats' | 'eval' | 'lossCp'>,
): TreeMove {
  const applied = applySan(fen, san)
  if (!applied) throw new TreeError(`Illegal move ${san} in ${fen}`)
  return {
    san: applied.san,
    uci: toUci(applied.uci),
    fenBefore: fen,
    fenAfter: applied.fen,
    byPlayer,
    end: null,
    children: [],
    ...note,
  }
}

/** Follows `move`: fills in its children, or the reason its line ends there. */
async function grow(move: TreeMove, path: readonly string[], branch: Branch, walk: Walk): Promise<void> {
  const key = positionKey(move.fenAfter)
  if (walk.seen.has(key)) {
    move.end = 'transposition'
    return
  }
  walk.seen.add(key)
  const result =
    sideToMove(move.fenAfter) === walk.spec.side
      ? await playerTurn(move.fenAfter, path, branch, walk)
      : await opponentTurn(move.fenAfter, path, branch, walk)
  if ('end' in result) {
    move.end = result.end
    return
  }
  move.children = result.children
}

type TurnResult = { children: TreeMove[] } | { end: LineEnd }

async function playerTurn(
  fen: string,
  path: readonly string[],
  branch: Branch,
  walk: Walk,
): Promise<TurnResult> {
  const { rules, sources } = walk
  if (branch.playerMoves >= rules.maxMoves) return { end: 'depth' }
  if (branch.punishLeft === 0) return { end: 'punished' }
  walk.onVisit?.(path)

  const evaluation = await sources.evaluate(fen)
  const stats = await sources.stats(fen)
  if (evaluation?.candidates.length === 0) return { end: 'game-over' }
  const fixed = walk.spec.fixed?.[path.join(' ')]
  let move: TreeMove
  if (fixed) {
    const applied = applySan(fen, fixed)
    if (!applied) throw new TreeError(`Fixed move ${fixed} is illegal after ${path.join(' ')}`)
    const uci = toUci(applied.uci)
    const played = stats?.moves.find((candidate) => candidate.uci === uci)
    move = makeMove(fen, fixed, true, {
      rule: 'fixed',
      stats: played && stats ? statsNote(played, stats.games) : null,
      eval: evaluation ? evalNote(evaluation, uci) : null,
      lossCp: null,
    })
  } else {
    if (!evaluation) return { end: 'no-engine-move' }
    const choice = chooseOurMove(evaluation, stats, rules)
    if (!choice) return { end: 'no-engine-move' }
    const played = stats?.moves.find((candidate) => candidate.uci === choice.move.uci)
    move = makeMove(fen, choice.move.san, true, {
      rule: choice.rule,
      stats: played && stats ? statsNote(played, stats.games) : null,
      eval: evalNote(evaluation, choice.move.uci),
      lossCp: null,
    })
  }
  await grow(
    move,
    [...path, move.san],
    {
      playerMoves: branch.playerMoves + 1,
      punishLeft: branch.punishLeft === null ? null : branch.punishLeft - 1,
    },
    walk,
  )
  return { children: [move] }
}

async function opponentTurn(
  fen: string,
  path: readonly string[],
  branch: Branch,
  walk: Walk,
): Promise<TurnResult> {
  const { rules, sources } = walk
  walk.onVisit?.(path)
  const stats = await sources.stats(fen)
  if (!stats || stats.games < rules.minGames) return { end: 'few-games' }

  const replies: { reply: MoveStats; lossCp: number | null }[] = coveredReplies(fen, stats, rules).map(
    (reply) => ({ reply, lossCp: null }),
  )
  // Rare blunders are punished in the main tree only, not inside another punishing line.
  const rare = branch.punishLeft === null ? rareReplies(fen, stats, rules) : []
  const best = rare.length > 0 ? (await sources.evaluate(fen))?.candidates[0] : undefined
  if (best) {
    await inSequence(rare, async (reply) => {
      const after = applySan(fen, reply.san)
      const answer = after && (await sources.evaluate(after.fen))?.candidates[0]
      if (!answer) return
      const lossCp = replyLossCp(best.cp, answer.cp)
      if (isPunishable(lossCp, rules)) replies.push({ reply, lossCp })
    })
  }
  if (replies.length === 0) return { end: 'no-replies' }

  const children: TreeMove[] = []
  await inSequence(replies, async ({ reply, lossCp }) => {
    const move = makeMove(fen, reply.san, false, {
      rule: lossCp === null ? 'covered' : 'punish',
      stats: statsNote(reply, stats.games),
      eval: null,
      lossCp,
    })
    await grow(
      move,
      [...path, move.san],
      {
        playerMoves: branch.playerMoves,
        punishLeft: lossCp === null ? branch.punishLeft : rules.punishMoves,
      },
      walk,
    )
    children.push(move)
  })
  return { children }
}

/**
 * The tree for `spec`: its start moves, then everything the rules add. Sources are asked
 * one position at a time, so a rate-limited service is never hit in parallel by the walk.
 */
export async function buildTree(
  spec: TreeSpec,
  sources: TreeSources,
  rules: TreeRules,
  onVisit?: (path: readonly string[]) => void,
): Promise<TreeMove[]> {
  const walk: Walk = {
    spec,
    sources,
    rules: treeRules(spec, rules),
    seen: new Set([positionKey(INITIAL_FEN)]),
    onVisit,
  }
  let fen = INITIAL_FEN
  const trunk: TreeMove[] = []
  for (const san of spec.start) {
    const move = makeMove(fen, san, sideToMove(fen) === spec.side, {
      rule: 'start',
      stats: null,
      eval: null,
      lossCp: null,
    })
    trunk.at(-1)?.children.push(move)
    trunk.push(move)
    walk.seen.add(positionKey(move.fenAfter))
    fen = move.fenAfter
  }
  const last = trunk.at(-1)
  const playerMoves = trunk.filter((move) => move.byPlayer).length
  const branch: Branch = { playerMoves, punishLeft: null }
  const path = trunk.map((move) => move.san)
  if (!last) {
    const result =
      sideToMove(fen) === spec.side
        ? await playerTurn(fen, path, branch, walk)
        : await opponentTurn(fen, path, branch, walk)
    return 'children' in result ? result.children : []
  }
  // The start position is already in `seen`; grow its children without the transposition check.
  walk.seen.delete(positionKey(last.fenAfter))
  await grow(last, path, branch, walk)
  const [first] = trunk
  return first ? [first] : []
}
