import { playerScore, type Game, type GameSource, type TimeClass } from './model'

/** Which games the list shows, and so which ones "select all" takes. */
export interface GameFilter {
  speed: TimeClass | 'all'
  result: 'all' | 'win' | 'draw' | 'loss'
  source: GameSource | 'all'
}

export const ALL_GAMES: GameFilter = { speed: 'all', result: 'all', source: 'all' }

const RESULT_SCORES = { win: 1, draw: 0.5, loss: 0 } as const

export const matchesFilter = (game: Game, { speed, result, source }: GameFilter): boolean =>
  (speed === 'all' || game.timeClass === speed) &&
  (source === 'all' || game.source === source) &&
  (result === 'all' || playerScore(game) === RESULT_SCORES[result])

export const filterGames = (games: readonly Game[], filter: GameFilter): Game[] =>
  games.filter((game) => matchesFilter(game, filter))

export function toggleSelected(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected)
  if (!next.delete(id)) next.add(id)
  return next
}

/** Selects every one of `ids`, or clears them all when every one is already selected. */
export function toggleAll(selected: ReadonlySet<string>, ids: readonly string[]): Set<string> {
  const next = new Set(selected)
  const all = ids.length > 0 && ids.every((id) => selected.has(id))
  for (const id of ids) {
    if (all) next.delete(id)
    else next.add(id)
  }
  return next
}

/**
 * The puzzles to delete with `gameIds`: those made from them, except puzzles a Woodpecker
 * set still uses, since a set is a fixed list that would otherwise break.
 */
export const puzzlesOfGames = (
  puzzles: readonly { id: string; gameId: string }[],
  gameIds: ReadonlySet<string>,
  keep: ReadonlySet<string>,
): string[] =>
  puzzles.filter((puzzle) => gameIds.has(puzzle.gameId) && !keep.has(puzzle.id)).map(({ id }) => id)
