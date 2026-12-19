import { ChessKnight, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { dismissLevelCard } from '../finish'
import { welcomePath } from '../paths'
import { onboardingStore } from '../persistence'
import styles from './LevelCard.module.css'

/**
 * Home's reminder for players who came before the welcome, or skipped it: without a level,
 * puzzles, Maia and suggestions start from a guess.
 */
export function LevelCard() {
  const profile = activeProfile(useProfiles())
  const [onboarding] = usePersistentState(onboardingStore)
  if (profile.level !== null || onboarding.status === 'pending' || onboarding.levelCardDismissed) return null

  return (
    <section className={styles.card} aria-labelledby="level-card-title">
      <ChessKnight size={28} className={styles.icon} aria-hidden="true" />
      <div className={styles.text}>
        <h2 id="level-card-title" className={styles.title}>
          Tell us your level
        </h2>
        <p className={styles.lead}>So puzzles, Maia and the course suggestions fit you. It takes a minute.</p>
      </div>
      <ButtonLink to={welcomePath('level')} variant="primary">
        Set my level
      </ButtonLink>
      <Button onClick={dismissLevelCard} aria-label="Not now" title="Not now" className={styles.close}>
        <X size={16} aria-hidden="true" />
      </Button>
    </section>
  )
}
