import { useCallback, useEffect, useState } from 'react'
import type { Game } from '@/features/games/model'
import type { OpeningName, OpeningNames } from '@/features/openings/openingNames'
import { openingOfGame } from './summary'

/** Games named per slice of work: small enough that the page keeps responding. */
const BATCH = 15

/** Openings already worked out, per name table and game id (a game's moves never change). */
const known = new WeakMap<OpeningNames, Map<string, OpeningName | null>>()

const cacheFor = (names: OpeningNames) => {
  let cache = known.get(names)
  if (!cache) {
    cache = new Map()
    known.set(names, cache)
  }
  return cache
}

export interface GameOpenings {
  /** The game's opening; undefined while it is still being worked out. */
  openingOf: (game: Game) => OpeningName | null | undefined
  /** Games still to be named. */
  pending: number
}

/**
 * The opening of each game, worked out a few games at a time between frames: naming an
 * opening means replaying the game's first moves, which for hundreds of games at once would
 * freeze the page. Results are kept for the rest of the session.
 */
export function useGameOpenings(games: readonly Game[], names: OpeningNames | null): GameOpenings {
  /** The openings named so far, copied out of the session cache after each slice of work. */
  const [named, setNamed] = useState<ReadonlyMap<string, OpeningName | null>>(() =>
    names ? new Map(cacheFor(names)) : new Map(),
  )

  useEffect(() => {
    if (!names) return
    const cache = cacheFor(names)
    const todo = games.filter((game) => !cache.has(game.id))
    if (todo.length === 0) return
    let next = 0
    let timer: number | undefined
    const step = () => {
      for (const game of todo.slice(next, next + BATCH)) cache.set(game.id, openingOfGame(game, names))
      next += BATCH
      setNamed(new Map(cache))
      if (next < todo.length) timer = window.setTimeout(step, 0)
    }
    timer = window.setTimeout(step, 0)
    return () => window.clearTimeout(timer)
  }, [games, names])

  const openingOf = useCallback((game: Game) => (names ? named.get(game.id) : null), [names, named])
  const pending = names ? games.filter((game) => !named.has(game.id)).length : 0
  return { openingOf, pending }
}
