import { useId, useState } from 'react'
import { ChevronDown, Compass } from 'lucide-react'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { FirstGameButton } from '@/features/basics/components/FirstGameButton'
import { basicsPracticePath } from '@/features/basics/paths'
import { drillsPath, endingPath } from '@/features/endgames/paths'
import { chapterPracticePath, positionPlayoutPath } from '@/features/middlegame/paths'
import { chapterExercisesPath, rulePlayoutPath } from '@/features/principles/paths'
import type { Color } from '@/lib/chess/square'
import { cx } from '@/lib/cx'
import { explorerPath } from '../explorer/explorerLine'
import { formatMoves } from '../notation'
import { deepestName, type OpeningNames } from '../openingNames'
import { lessonPath } from '../paths'
import { progressOf, type MemoryBook } from '../progress'
import type { CompiledChapter } from '../repertoire'
import styles from './ChapterCard.module.css'

interface ChapterCardProps {
  courseId: string
  number: number
  compiled: CompiledChapter
  side: Color
  names: OpeningNames
  memory: MemoryBook
  now: number
  /** Whether the opening explorer has anything to say about this course's positions. */
  explorer: boolean
  /**
   * Whether to show the opening's name and the moves in chess notation: not for players who have
   * yet to learn to read it.
   */
  notation?: boolean
}

export function ChapterCard({
  courseId,
  number,
  compiled,
  side,
  names,
  memory,
  now,
  explorer,
  notation = true,
}: ChapterCardProps) {
  const { chapter, lines, cards, trunk } = compiled
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Folded by default: a course page lists every chapter, and the lines are the bulk of each card.
  const [linesOpen, setLinesOpen] = useState(false)
  const linesToggleId = useId()
  const linesId = useId()
  const progress = progressOf(cards, memory, now)
  const selected = lines.find((line) => line.id === selectedId)
  const shown = selected?.moves.at(-1) ?? trunk.at(-1)
  // Example positions share no moves: the board then shows where the first one starts.
  const firstPosition = lines[0]?.moves[0]?.fenBefore
  const opening = deepestName(
    names,
    trunk.map((move) => move.fenAfter),
  )

  // A line selected in a folded list could no longer be seen or unselected, so folding clears it.
  const toggleLines = () => {
    if (linesOpen) setSelectedId(null)
    setLinesOpen(!linesOpen)
  }

  return (
    <li className={styles.card}>
      <div className={styles.board}>
        <Chessboard
          fen={shown?.fenAfter ?? firstPosition}
          orientation={side}
          lastMove={shown ? [shown.uci.from, shown.uci.to] : null}
          label={`${chapter.title}: ${selected ? 'end of the selected line' : 'where the lines branch'}`}
        />
      </div>

      <div className={styles.body}>
        <p className={styles.number}>Chapter {number}</p>
        <h3 className={styles.title}>{chapter.title}</h3>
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

        <div className={styles.actions}>
          {chapter.demo ? (
            <ButtonLink to={lessonPath(courseId, chapter.id, 'replay')} variant="primary">
              Watch
            </ButtonLink>
          ) : progress.learnt < progress.total ? (
            <ButtonLink to={lessonPath(courseId, chapter.id)} variant="primary">
              {progress.learnt === 0 ? 'Start lesson' : 'Continue lesson'}
            </ButtonLink>
          ) : (
            <ButtonLink to={lessonPath(courseId, chapter.id, 'replay')} variant="primary">
              Replay lesson
            </ButtonLink>
          )}
          {chapter.practice ? (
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
          )}
        </div>

        <button
          type="button"
          id={linesToggleId}
          className={styles.linesToggle}
          aria-expanded={linesOpen}
          aria-controls={linesId}
          onClick={toggleLines}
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
            const active = line.id === selectedId
            return (
              <li key={line.id}>
                <button
                  type="button"
                  className={cx(styles.line, active && styles.lineActive)}
                  aria-pressed={active}
                  onClick={() => setSelectedId(active ? null : line.id)}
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
      </div>
    </li>
  )
}
