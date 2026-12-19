import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { cx } from '@/lib/cx'
import type { GameCoachCommentary } from './useGameCoach'
import styles from './GameCoachPanel.module.css'
import { COACH } from '@/features/coach/persona'

/** Keeps the newest remark in view as it arrives, scrolling the list rather than the page. */
const scrollIntoList = (item: HTMLLIElement | null) => {
  const list = item?.parentElement
  if (list) list.scrollTop = list.scrollHeight
}

interface GameCoachPanelProps {
  commentary: GameCoachCommentary
  /** The ply on the board; remarks after it are greyed while reviewing earlier moves. */
  shownPly: number
  onSelect: (ply: number) => void
  /** Take the height the parent gives it, scrolling inside, instead of a fixed height. */
  fill?: boolean
}

/** The coach's running commentary beside the board; each remark jumps to its move. */
export function GameCoachPanel({ commentary, shownPly, onSelect, fill = false }: GameCoachPanelProps) {
  const { remarks, ending, thinking, rewording, failure } = commentary

  return (
    <section className={cx(styles.panel, fill && styles.fill)} aria-labelledby="game-coach-title">
      <div className={styles.header}>
        <CoachPortrait speaking={thinking || rewording} className={styles.portrait} />
        <div>
          <h2 id="game-coach-title" className={styles.title}>
            {COACH.name}
          </h2>
          <p className={styles.meta}>
            {failure
              ? `Stockfish could not look at the position: ${failure}`
              : thinking
                ? 'Looking at the position…'
                : rewording
                  ? 'Choosing his words…'
                  : 'Comments from Stockfish’s analysis'}
          </p>
        </div>
      </div>

      {remarks.length === 0 && !ending ? (
        <p className={styles.empty}>Make your move. I will tell you what I think as we go.</p>
      ) : (
        <ol className={styles.remarks} aria-live="polite">
          {remarks.map((remark) => (
            <li
              key={remark.ply}
              ref={remark === remarks.at(-1) && !ending ? scrollIntoList : undefined}
              className={cx(styles.remark, remark.ply > shownPly && styles.later)}
            >
              <button type="button" className={styles.remarkButton} onClick={() => onSelect(remark.ply)}>
                {remark.text}
              </button>
            </li>
          ))}
          {ending && (
            <li ref={scrollIntoList} className={cx(styles.remark, styles.ending)}>
              {ending}
            </li>
          )}
        </ol>
      )}
    </section>
  )
}
