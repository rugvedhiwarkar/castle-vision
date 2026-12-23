import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, Compass } from 'lucide-react'
import { ActionBar } from '@/components/ui/ActionBar'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { FirstGameButton } from '@/features/basics/components/FirstGameButton'
import { basicsPracticePath } from '@/features/basics/paths'
import type { TestResult } from '@/features/endgames/drills/tests'
import { drillsPath, endingPath } from '@/features/endgames/paths'
import { chapterPracticePath, positionPlayoutPath } from '@/features/middlegame/paths'
import { chapterExercisesPath, rulePlayoutPath } from '@/features/principles/paths'
import { cx } from '@/lib/cx'
import { chapterSide, type Course } from '../course'
import { explorerPath } from '../explorer/explorerLine'
import { formatMoves } from '../notation'
import { deepestName, type OpeningNames } from '../openingNames'
import { chapterPath, type OutlineChapter } from '../outline'
import { progressOf, type MemoryBook } from '../progress'
import type { CompiledChapter, StudyLine } from '../repertoire'
import styles from './ChapterDetails.module.css'

interface ChapterDetailsProps {
  course: Course
  entry: OutlineChapter
  /** Its lesson; tests and chapters still to be written have none. */
  compiled: CompiledChapter | undefined
  result: TestResult | undefined
  names: OpeningNames
  memory: MemoryBook
  now: number
  /** The line shown on the board. */
  selected: StudyLine | undefined
  onSelectLine: (id: string | null) => void
  /** Shown in place of the chapter's text; its buttons stay. */
  info: ReactNode
}

/** Right of the course page's board: what the chosen chapter teaches, and its lesson and practice. */
export function ChapterDetails(props: ChapterDetailsProps) {
  const { course, entry, compiled, result, info } = props
  const { chapter } = entry
  const number = course.chapters.indexOf(chapter) + 1
  const heading = (
    <>
      <p className={styles.number}>Chapter {number}</p>
      <h2 className={styles.title}>{chapter.title}</h2>
    </>
  )
  if (compiled) return <LessonDetails {...props} compiled={compiled} heading={heading} />
  return (
    <>
      {info}
      <section className={styles.body} aria-label={chapter.title} hidden={Boolean(info)}>
        {heading}
        <p className={styles.summary}>{chapter.summary}</p>
        {!chapter.test && <p className={styles.progressText}>Coming soon</p>}
        {result && (
          <p className={styles.progressText}>
            Best {result.best} / {result.total}
          </p>
        )}
      </section>
      {chapter.test && (
        <ActionBar label="Chapter">
          <ButtonLink to={chapterPath(course.id, entry)} variant="primary">
            {result ? 'Take it again' : 'Take the test'}
          </ButtonLink>
        </ActionBar>
      )}
    </>
  )
}

function LessonDetails({
  course,
  entry,
  compiled,
  heading,
  names,
  memory,
  now,
  selected,
  onSelectLine,
  info,
}: ChapterDetailsProps & { compiled: CompiledChapter; heading: ReactNode }) {
  const { chapter, lines, cards, trunk } = compiled
  const courseId = course.id
  const side = chapterSide(course, chapter)
  // Endgame and beginners' positions are made for their lessons: the explorer knows nothing of them.
  const explorer = course.category === 'openings'
  // First Moves players have yet to learn to read moves.
  const notation = course.category !== 'basics'
  // Folded by default: the lines are the bulk of a chapter.
  const [linesOpen, setLinesOpen] = useState(false)
  const linesToggleId = useId()
  const linesId = useId()
  const progress = progressOf(cards, memory, now)
  const opening = deepestName(
    names,
    trunk.map((move) => move.fenAfter),
  )

  return (
    <>
      {info}
      <section className={styles.body} aria-label={chapter.title} hidden={Boolean(info)}>
        {heading}
        {notation && opening && (
          <p className={styles.opening}>
            {opening.eco} · {opening.name}
          </p>
        )}
        <p className={styles.summary}>{chapter.summary}</p>
        {notation && <p className={styles.trunk}>{formatMoves(trunk)}</p>}

        {chapter.demo ? (
          <p className={styles.progressText}>Demo: watch and listen</p>
        ) : (
          <div className={styles.progress}>
            <ProgressBar
              value={progress.total ? progress.learnt / progress.total : 0}
              label={`${chapter.title} progress`}
            />
            <span className={styles.progressText}>
              {progress.learnt} / {progress.total} moves
            </span>
          </div>
        )}

        <button
          type="button"
          id={linesToggleId}
          className={styles.linesToggle}
          aria-expanded={linesOpen}
          aria-controls={linesId}
          onClick={() => {
            // A line selected in a folded list could no longer be seen, so folding clears it.
            if (linesOpen) onSelectLine(null)
            setLinesOpen(!linesOpen)
          }}
        >
          <ChevronDown size={16} aria-hidden="true" className={styles.chevron} />
          {lines.length} {lines.length === 1 ? 'line' : 'lines'}
        </button>
        <ol id={linesId} className={styles.lines} aria-labelledby={linesToggleId} hidden={!linesOpen}>
          {lines.map((line) => {
            const name = deepestName(
              names,
              line.moves.map((move) => move.fenAfter),
            )
            const active = line.id === selected?.id
            return (
              <li key={line.id}>
                <button
                  type="button"
                  className={cx(styles.line, active && styles.lineActive)}
                  aria-pressed={active}
                  onClick={() => onSelectLine(active ? null : line.id)}
                >
                  <span className={styles.lineMoves}>
                    {formatMoves(line.moves.slice(trunk.length)) || 'Main line'}
                  </span>
                  {name && <span className={styles.lineName}>{name.name}</span>}
                </button>
              </li>
            )
          })}
        </ol>
      </section>

      <ActionBar
        label="Chapter"
        start={
          chapter.practice ? (
            // An endgame chapter is practised against the tablebase; the opening explorer has nothing to add.
            <>
              <ButtonLink to={drillsPath(chapter.practice)}>Drills</ButtonLink>
              <ButtonLink to={endingPath(chapter.practice)}>Play out</ButtonLink>
            </>
          ) : chapter.principles ? (
            // A chapter on opening rules is practised with exercises and a game against Maia.
            <>
              <ButtonLink to={chapterExercisesPath(courseId, chapter.id)}>Exercises</ButtonLink>
              <ButtonLink
                to={rulePlayoutPath(chapter.principles.rules[0], {
                  side,
                  ruleBreaker: chapter.principles.ruleBreaker,
                  chapter: { courseId, chapterId: chapter.id },
                })}
              >
                Play out
              </ButtonLink>
            </>
          ) : chapter.basics ? (
            // A First Moves chapter is practised with its exercises; the last ones end in a real game.
            <>
              {chapter.basics.exercises && (
                <ButtonLink to={basicsPracticePath(courseId, chapter.id)}>Practice</ButtonLink>
              )}
              {chapter.basics.firstGame && <FirstGameButton />}
            </>
          ) : chapter.middlegame ? (
            // A middlegame chapter is practised with its puzzles or exercises, then a game from a position.
            <>
              {(chapter.middlegame.exercises ?? chapter.middlegame.puzzles) && (
                <ButtonLink to={chapterPracticePath(courseId, chapter.id)}>
                  {chapter.middlegame.puzzles ? 'Puzzles' : 'Exercises'}
                </ButtonLink>
              )}
              {chapter.middlegame.playout && (
                <ButtonLink
                  to={positionPlayoutPath({
                    fen: chapter.middlegame.playout.fen,
                    moves: chapter.middlegame.playout.moves,
                    courseId,
                    chapterId: chapter.id,
                  })}
                >
                  Play out
                </ButtonLink>
              )}
            </>
          ) : (
            explorer && (
              <ButtonLink to={explorerPath(selected?.moves ?? trunk)}>
                <Compass size={16} aria-hidden="true" />
                {selected ? 'Explore this line' : 'Explore'}
              </ButtonLink>
            )
          )
        }
      >
        <ButtonLink to={chapterPath(courseId, entry)} variant="primary">
          {chapter.demo
            ? 'Watch'
            : entry.status === 'done'
              ? 'Replay lesson'
              : entry.status === 'started'
                ? 'Continue lesson'
                : 'Start lesson'}
        </ButtonLink>
      </ActionBar>
    </>
  )
}
