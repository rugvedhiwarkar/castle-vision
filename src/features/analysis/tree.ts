import { applyMove, sideToMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { parseUci } from '@/lib/chess/uci'

/**
 * The positions of an analysis: a game's moves plus any variations the player tries.
 * A node's first child continues its line; later children are alternatives. The tree
 * only grows, so node ids are indices into `nodes` and stay valid.
 */

export interface AnalysisNode {
  id: number
  fen: string
  parent: number | null
  children: readonly number[]
  /** The move that led here; null at the root. */
  move: { uci: string; san: string; color: Color; moveNumber: number } | null
}

export interface AnalysisTree {
  nodes: readonly AnalysisNode[]
  current: number
}

export const ROOT = 0

const fullmoveNumber = (fen: string): number => Number.parseInt(fen.split(' ')[5] ?? '1', 10) || 1

/** Appends `uci` as a child of `parent`, or returns the existing child that already plays it. */
function addChild(nodes: AnalysisNode[], parentId: number, uci: string): number | null {
  const parent = nodes[parentId]
  if (!parent) return null
  const existing = parent.children.find((child) => nodes[child]?.move?.uci === uci)
  if (existing !== undefined) return existing
  let move
  try {
    move = parseUci(uci)
  } catch {
    return null
  }
  const applied = applyMove(parent.fen, move)
  if (!applied) return null
  const id = nodes.length
  nodes.push({
    id,
    fen: applied.fen,
    parent: parentId,
    children: [],
    move: {
      uci,
      san: applied.san,
      color: sideToMove(parent.fen),
      moveNumber: fullmoveNumber(parent.fen),
    },
  })
  nodes[parentId] = { ...parent, children: [...parent.children, id] }
  return id
}

/**
 * Builds a tree from a starting position and a line of UCI moves, showing the position
 * after `shownPly` moves (clamped to the line). Moves after an illegal one are dropped.
 */
export function createTree(startFen: string, moves: readonly string[] = [], shownPly = 0): AnalysisTree {
  sideToMove(startFen) // Validates the FEN.
  const nodes: AnalysisNode[] = [{ id: ROOT, fen: startFen, parent: null, children: [], move: null }]
  const line = [ROOT]
  for (const uci of moves) {
    const id = addChild(nodes, line.at(-1) ?? ROOT, uci)
    if (id === null) break
    line.push(id)
  }
  return { nodes, current: line[Math.max(0, Math.min(shownPly, line.length - 1))] ?? ROOT }
}

export const currentNode = (tree: AnalysisTree): AnalysisNode => tree.nodes[tree.current] ?? rootNode(tree)

const rootNode = (tree: AnalysisTree): AnalysisNode => {
  const root = tree.nodes[ROOT]
  if (!root) throw new Error('An analysis tree always has a root.')
  return root
}

/** Plays `uci` from the current position, entering a variation when it differs from the line. */
export function play(tree: AnalysisTree, uci: string): AnalysisTree {
  const nodes = [...tree.nodes]
  const id = addChild(nodes, tree.current, uci)
  if (id === null) return tree
  return { nodes: id < tree.nodes.length ? tree.nodes : nodes, current: id }
}

/** Plays several moves in a row, stopping at the first illegal one. */
export const playLine = (tree: AnalysisTree, moves: readonly string[]): AnalysisTree =>
  moves.reduce((result, uci) => play(result, uci), tree)

export function goTo(tree: AnalysisTree, id: number): AnalysisTree {
  return id === tree.current || !tree.nodes[id] ? tree : { ...tree, current: id }
}

export const back = (tree: AnalysisTree): AnalysisTree => goTo(tree, currentNode(tree).parent ?? tree.current)

export const forward = (tree: AnalysisTree): AnalysisTree =>
  goTo(tree, currentNode(tree).children[0] ?? tree.current)

export const toStart = (tree: AnalysisTree): AnalysisTree => goTo(tree, ROOT)

/** Follows the current line to its end. */
export function toEnd(tree: AnalysisTree): AnalysisTree {
  let id = tree.current
  for (let next = tree.nodes[id]?.children[0]; next !== undefined; next = tree.nodes[id]?.children[0])
    id = next
  return goTo(tree, id)
}

/** Node ids from the root to `id`, inclusive. */
export function pathTo(tree: AnalysisTree, id: number): number[] {
  const path: number[] = []
  for (let node = tree.nodes[id]; node; node = node.parent === null ? undefined : tree.nodes[node.parent]) {
    path.push(node.id)
  }
  return path.toReversed()
}
