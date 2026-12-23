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
        <h1 className={styles.title}>Woodpecker</h1>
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
          <p className={styles.empty}>
            No sets yet. Solve one set of puzzles, then solve it again and again, each time faster.
          </p>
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
