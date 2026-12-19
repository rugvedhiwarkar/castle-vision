import { cx } from '@/lib/cx'
import type { RoundState } from '../model'
import { askLabel } from '../path'
import styles from './BoardPrompt.module.css'

/**
 * The square's name across the board, so the eyes never leave it. In the find drill it flashes
 * and fades, so the player has to hold it in mind; on the beginner path it stays. Other drills
 * only show it after a miss, and drills with pieces never do: it would cover the pieces. Clicks
 * pass through.
 */
export function BoardPrompt({ round }: { round: RoundState }) {
  if (round.status !== 'running') return null
  const missed = round.missed !== null
  if (round.move || (round.mode !== 'find' && !missed)) return null

  return (
    <div
      // A new element restarts the flash, even if the same square comes up again.
      key={round.promptedAt}
      className={cx(
        styles.prompt,
        missed && styles.missed,
        !missed && round.step === null && styles.flash,
        round.ask !== 'square' && styles.line,
      )}
      aria-hidden="true"
    >
      {askLabel(round.ask, round.target)}
    </div>
  )
}
