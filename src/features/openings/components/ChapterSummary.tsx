import { DEFAULT_RECAP_HEADINGS, type ChapterRecap, type RecapHeadings } from '../course'
import styles from './ChapterSummary.module.css'

interface ChapterSummaryProps {
  recap: ChapterRecap
  headings?: RecapHeadings
}

/** A chapter's summary screen: its points in three groups, to reread before a game. */
export function ChapterSummary({ recap, headings = DEFAULT_RECAP_HEADINGS }: ChapterSummaryProps) {
  const groups = [
    { title: headings.keyMoves, points: recap.keyMoves },
    { title: headings.plan, points: recap.plan },
    { title: headings.avoid, points: recap.avoid },
  ].filter(({ points }) => points.length > 0)
  return (
    <div className={styles.summary}>
      {groups.map(({ title, points }) => (
        <section key={title} className={styles.group} aria-label={title}>
          <h3 className={styles.heading}>{title}</h3>
          <ul className={styles.points}>
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
