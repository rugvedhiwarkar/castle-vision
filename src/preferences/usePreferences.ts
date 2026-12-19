import { useCallback } from 'react'
import { usePersistentState } from '@/hooks/usePersistentState'
import { DEFAULT_PREFERENCES, type Preferences } from './model'
import { preferencesStore } from './persistence'

export function usePreferences() {
  const [preferences, setPreferences] = usePersistentState(preferencesStore)

  const update = useCallback(
    (patch: Partial<Preferences>) => setPreferences((current) => ({ ...current, ...patch })),
    [setPreferences],
  )

  const reset = useCallback(() => setPreferences(DEFAULT_PREFERENCES), [setPreferences])

  return { preferences, update, reset }
}
