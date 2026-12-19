import { FILES, RANKS, type File, type Rank } from '@/lib/chess/square'
import { cx } from '@/lib/cx'
import styles from './NamePad.module.css'

interface NamePadProps {
  enabled: boolean
  pendingFile: File | null
  onFile: (file: File) => void
  onRank: (rank: Rank) => void
}

/** Two-step answer input for "name the square": choose a file, then a rank. */
export function NamePad({ enabled, pendingFile, onFile, onRank }: NamePadProps) {
  return (
    <div className={styles.pad}>
      <div role="group" aria-label="File" className={styles.row}>
        {FILES.map((file) => (
          <button
            key={file}
            type="button"
            className={cx(styles.key, pendingFile === file && styles.selected)}
            aria-pressed={pendingFile === file}
            disabled={!enabled}
            onClick={() => onFile(file)}
          >
            {file}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Rank" className={styles.row}>
        {RANKS.map((rank) => (
          <button
            key={rank}
            type="button"
            className={styles.key}
            disabled={!enabled || pendingFile === null}
            onClick={() => onRank(rank)}
          >
            {rank}
          </button>
        ))}
      </div>
    </div>
  )
}
