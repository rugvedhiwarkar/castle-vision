import { useSyncExternalStore } from 'react'
import {
  createRecordStore,
  indexedDbBackend,
  memoryBackend,
  type RecordBackend,
  type RecordSnapshot,
} from '@/lib/storage/recordStore'
import { ownPuzzleSchema, type OwnPuzzle } from './model'

let backend: RecordBackend | null = null

const puzzlesBackend = (): RecordBackend =>
  (backend ??= typeof indexedDB === 'undefined' ? memoryBackend() : indexedDbBackend('own-puzzles'))

/** Puzzles made from the owner's games, newest first. */
export const ownPuzzlesStore = createRecordStore({
  name: 'own-puzzles',
  cloud: true,
  version: 1,
  schema: ownPuzzleSchema,
  id: (puzzle) => puzzle.id,
  order: (a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id),
  backend: puzzlesBackend,
})

export const useOwnPuzzles = (): RecordSnapshot<OwnPuzzle> =>
  useSyncExternalStore(ownPuzzlesStore.subscribe, ownPuzzlesStore.get, ownPuzzlesStore.get)
