import { Puzzle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PLACEMENT_PUZZLES } from '../placement'
import styles from './FindLevelButton.module.css'

/** Offers the six placement puzzles to someone unsure which band fits. */
export function FindLevelButton({ onClick }: { onClick: () => void }) {
  return (
    <Button onClick={onClick} className={styles.button}>
      <Puzzle size={16} aria-hidden="true" />
      Not sure? Find my level with {PLACEMENT_PUZZLES} puzzles
    </Button>
  )
}
