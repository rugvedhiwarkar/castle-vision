import { useId } from 'react'
import { Plus } from 'lucide-react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { SetCard } from '../components/SetCard'
import { useWoodpeckerSets } from '../useWoodpeckerSets'
import styles from './WoodpeckerHomePage.module.css'
import { NEW_SET_PATH } from '../paths'

export function WoodpeckerHomePage() {
  const { sets, remove } = useWoodpeckerSets()
  const setsHeadingId = useId()

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>woodpecker</h1>
        <p className={styles.lead}>
          Solve one fixed set of puzzles, then solve the same set again: each cycle in roughly half the time.
          Give it a daily schedule and repetition turns tactical patterns into instinct.
        </p>
      </header>

      <section aria-labelledby={setsHeadingId} className={styles.sets}>
        <div className={styles.headingRow}>
          <h2 id={setsHeadingId} className={styles.heading}>
            Your sets
          </h2>
          <ButtonLink to={NEW_SET_PATH} variant="primary">
            <Plus size={16} aria-hidden="true" />
            New set
          </ButtonLink>
        </div>
        {sets.length === 0 ? (
          <p className={styles.empty}>No sets yet. Create your first one to begin cycle 1.</p>
        ) : (
          <ul className={styles.list}>
            {sets.map((set) => (
              <SetCard key={set.id} set={set} onDelete={remove} />
            ))}
          </ul>
        )}
      </section>

      <p className={styles.credit}>
        Puzzles from the{' '}
        <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer">
          Lichess puzzle database
        </a>{' '}
        (CC0).
      </p>
    </div>
  )
}
