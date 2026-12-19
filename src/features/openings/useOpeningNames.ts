import { useEffect, useState } from 'react'
import { loadOpeningNames, type OpeningNames } from './openingNames'

/** The opening names once loaded; null while loading or if they could not be loaded. */
export function useOpeningNames(): OpeningNames | null {
  const [names, setNames] = useState<OpeningNames | null>(null)
  useEffect(() => {
    let active = true
    loadOpeningNames().then(
      (loaded) => active && setNames(loaded),
      // Names are a nicety: without them, games are simply described without an opening.
      () => undefined,
    )
    return () => {
      active = false
    }
  }, [])
  return names
}
