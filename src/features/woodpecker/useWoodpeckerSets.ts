import { useCallback } from 'react'
import { usePersistentState } from '@/hooks/usePersistentState'
import { defaultRng } from '@/lib/random'
import { createSet, type CreateSetOptions, type PoolPuzzleRef, type WoodpeckerSet } from './model'
import { setsStore } from './persistence'

/** CRUD over the persisted Woodpecker sets (newest first). */
export function useWoodpeckerSets() {
  const [sets, setSets] = usePersistentState(setsStore)

  const create = useCallback(
    (puzzles: readonly PoolPuzzleRef[], options: CreateSetOptions): WoodpeckerSet => {
      const set = createSet(puzzles, options, {
        rng: defaultRng,
        now: Date.now(),
        id: crypto.randomUUID(),
      })
      setSets((current) => [set, ...current])
      return set
    },
    [setSets],
  )

  const update = useCallback(
    (id: string, transform: (set: WoodpeckerSet) => WoodpeckerSet) =>
      setSets((current) => current.map((set) => (set.id === id ? transform(set) : set))),
    [setSets],
  )

  const remove = useCallback(
    (id: string) => setSets((current) => current.filter((set) => set.id !== id)),
    [setSets],
  )

  return { sets, create, update, remove }
}
