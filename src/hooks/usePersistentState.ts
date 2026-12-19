import { useSyncExternalStore } from 'react'
import type { PersistentStore } from '@/lib/storage/persistentStore'

/** Subscribes a component to a {@link PersistentStore}; returns the current value and its setter. */
export function usePersistentState<T>(store: PersistentStore<T>): readonly [T, PersistentStore<T>['set']] {
  const value = useSyncExternalStore(store.subscribe, store.get, store.get)
  return [value, store.set] as const
}
