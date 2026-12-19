import { describe, expect, it } from 'vitest'
import { INITIAL_FEN } from '@/lib/chess/position'
import {
  back,
  createTree,
  currentNode,
  forward,
  goTo,
  pathTo,
  play,
  playLine,
  ROOT,
  toEnd,
  toStart,
} from './tree'

const ITALIAN = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']

describe('analysis tree', () => {
  it('builds the given line and shows the requested position', () => {
    const tree = createTree(INITIAL_FEN, ITALIAN, 2)
    expect(tree.nodes).toHaveLength(6)
    expect(currentNode(tree).move).toEqual({ uci: 'e7e5', san: 'e5', color: 'black', moveNumber: 1 })
    expect(currentNode(toEnd(tree)).move).toMatchObject({ san: 'Bc4', color: 'white', moveNumber: 3 })
  })

  it('clamps the shown position to the line and drops moves after an illegal one', () => {
    expect(currentNode(createTree(INITIAL_FEN, ITALIAN, 99)).move?.san).toBe('Bc4')
    const broken = createTree(INITIAL_FEN, ['e2e4', 'e2e4', 'e7e5'], 3)
    expect(broken.nodes).toHaveLength(2)
    expect(currentNode(broken).move?.san).toBe('e4')
  })

  it('rejects an invalid starting position', () => {
    expect(() => createTree('not a fen')).toThrow('Invalid FEN')
  })

  it('numbers moves from a position with Black to move', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 2'
    const tree = createTree(fen, ['g8f6', 'f3e5'], 2)
    expect(pathTo(tree, tree.current).map((id) => tree.nodes[id]?.move?.san ?? null)).toEqual([
      null,
      'Nf6',
      'Nxe5',
    ])
    expect(tree.nodes[1]?.move).toMatchObject({ color: 'black', moveNumber: 2 })
    expect(tree.nodes[2]?.move).toMatchObject({ color: 'white', moveNumber: 3 })
  })

  it('follows the line when the played move matches it', () => {
    const tree = createTree(INITIAL_FEN, ITALIAN, 1)
    const next = play(tree, 'e7e5')
    expect(next.nodes).toBe(tree.nodes)
    expect(next.current).toBe(2)
  })

  it('starts a variation for a different move, keeping the line first', () => {
    const tree = play(createTree(INITIAL_FEN, ITALIAN, 1), 'c7c5')
    expect(tree.nodes).toHaveLength(7)
    expect(currentNode(tree).move?.san).toBe('c5')
    expect(tree.nodes[1]?.children).toEqual([2, 6])
    // Forward from the branch point still follows the game.
    expect(currentNode(forward(back(tree))).move?.san).toBe('e5')
  })

  it('ignores illegal moves', () => {
    const tree = createTree(INITIAL_FEN)
    expect(play(tree, 'e2e5')).toBe(tree)
    expect(play(tree, 'zz')).toBe(tree)
  })

  it('plays a line of moves', () => {
    const tree = playLine(createTree(INITIAL_FEN), ['d2d4', 'd7d5', 'c2c4'])
    expect(pathTo(tree, tree.current)).toHaveLength(4)
    expect(currentNode(tree).move?.san).toBe('c4')
  })

  it('navigates without leaving the tree', () => {
    const tree = createTree(INITIAL_FEN, ITALIAN, 3)
    expect(toStart(tree).current).toBe(ROOT)
    expect(back(toStart(tree)).current).toBe(ROOT)
    expect(forward(toEnd(tree)).current).toBe(5)
    expect(goTo(tree, 42)).toBe(tree)
    expect(goTo(tree, 4).current).toBe(4)
  })
})
