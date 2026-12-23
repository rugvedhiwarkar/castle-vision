import { useState } from 'react'
import { levelFromBand, levelFromRating, type Level, type LevelBandId } from './level'

const typedText = (level: Level | null): string => (level && level.band !== 'new' ? String(level.rating) : '')

/** A level chosen as a band or typed as a rating, the two kept in step. */
export function useLevelChoice(value: Level | null, onChange: (level: Level) => void) {
  const [typed, setTyped] = useState(() => typedText(value))
  // A level set elsewhere (the puzzles, a site's rating) shows in the box too.
  const [shown, setShown] = useState(value)
  if (shown !== value) {
    setShown(value)
    setTyped(typedText(value))
  }

  return {
    typed,
    type: (text: string) => setTyped(text.replace(/\D/g, '').slice(0, 4)),
    saveTyped: () => {
      const rating = Number.parseInt(typed, 10)
      if (!Number.isFinite(rating)) return setTyped(typedText(value))
      const level = levelFromRating(rating, 'typed')
      setTyped(String(level.rating))
      if (level.rating !== value?.rating || level.band !== value.band) onChange(level)
    },
    chooseBand: (id: LevelBandId | '') => {
      if (id === '') return
      const level = levelFromBand(id)
      setTyped(typedText(level))
      onChange(level)
    },
  }
}
