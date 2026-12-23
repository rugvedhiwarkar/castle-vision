import { ChessKnight } from 'lucide-react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { Nudge } from '@/components/ui/Nudge'
import { dismissLevelCard } from '../finish'
import { welcomePath } from '../paths'

/**
 * Home's reminder for players who came before the welcome, or skipped it: without a level,
 * puzzles, Maia and suggestions start from a guess.
 */
export function LevelCard() {
  return (
    <Nudge
      id="level-card-title"
      icon={ChessKnight}
      title="Tell us your level"
      lead="So puzzles, Maia and the course suggestions fit you. It takes a minute."
      action={
        <ButtonLink to={welcomePath('level')} variant="primary">
          Set my level
        </ButtonLink>
      }
      onDismiss={dismissLevelCard}
    />
  )
}
