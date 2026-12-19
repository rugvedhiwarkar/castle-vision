import { describe, expect, it } from 'vitest'
import type { Game } from './model'
import { ALL_GAMES, filterGames, puzzlesOfGames, toggleAll, toggleSelected } from './selection'

const game = (id: string, overrides: Partial<Game> = {}): Game =>
  ({
    id,
    source: 'chesscom',
    timeClass: 'blitz',
    playerColor: 'white',
    result: '1-0',
    ...overrides,
  }) as Game

const GAMES = [
  game('win'),
  game('loss', { result: '0-1', source: 'lichess' }),
  game('draw', { result: '1/2-1/2', timeClass: 'rapid' }),
  game('maia', { source: 'maia', result: '0-1', playerColor: 'black' }),
]

const ids = (games: readonly Game[]) => games.map((entry) => entry.id)

describe('filterGames', () => {
  it('shows every game by default', () => {
    expect(ids(filterGames(GAMES, ALL_GAMES))).toEqual(['win', 'loss', 'draw', 'maia'])
  })

  it('filters by result from the owner’s side, by source and by speed together', () => {
    expect(ids(filterGames(GAMES, { ...ALL_GAMES, result: 'win' }))).toEqual(['win', 'maia'])
    expect(ids(filterGames(GAMES, { ...ALL_GAMES, source: 'maia' }))).toEqual(['maia'])
    expect(ids(filterGames(GAMES, { ...ALL_GAMES, speed: 'blitz', result: 'loss' }))).toEqual(['loss'])
  })
})

describe('selection', () => {
  it('toggles one game', () => {
    const one = toggleSelected(new Set(), 'a')
    expect([...one]).toEqual(['a'])
    expect([...toggleSelected(one, 'a')]).toEqual([])
  })

  it('selects every shown game, then clears them, leaving other selections alone', () => {
    const all = toggleAll(new Set(['x', 'a']), ['a', 'b'])
    expect([...all].toSorted()).toEqual(['a', 'b', 'x'])
    expect([...toggleAll(all, ['a', 'b'])]).toEqual(['x'])
    expect([...toggleAll(new Set(), [])]).toEqual([])
  })
})

describe('puzzlesOfGames', () => {
  it('takes the puzzles of the deleted games but keeps those in Woodpecker sets', () => {
    const puzzles = [
      { id: 'game:a:3', gameId: 'a' },
      { id: 'game:a:9', gameId: 'a' },
      { id: 'game:b:4', gameId: 'b' },
    ]
    expect(puzzlesOfGames(puzzles, new Set(['a']), new Set(['game:a:9']))).toEqual(['game:a:3'])
  })
})
