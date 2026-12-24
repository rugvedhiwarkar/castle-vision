import { Compass, Cpu } from 'lucide-react'
import { use, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { FocusBar } from '@/components/ui/FocusBar'
import { useCompactShell } from '@/components/ui/focusBarSlot'
import { useBesideBoard } from '@/components/ui/useBesideBoard'
import { AnalysisDialog } from '@/features/analysis/components/AnalysisDialog'
import { INITIAL_FEN, isInCheck, sideToMove } from '@/lib/chess/position'
import { toUci } from '@/lib/chess/uci'
import { drillsPath, endingPath } from '@/features/endgames/paths'
import { FirstGameButton } from '@/features/basics/components/FirstGameButton'
import { basicsPracticePath } from '@/features/basics/paths'
import { lessonDrawings } from '@/features/principles/aids'
import { DevelopmentCounter } from '@/features/principles/components/DevelopmentCounter'
import { afterPractice } from '@/features/cards/conceptCards'
import { chapterExercisesPath, rulePlayoutPath } from '@/features/principles/paths'
import { principleCardsStore } from '@/features/principles/persistence'
import { countUsage } from '@/features/usage/usage'
import { ChapterSummary } from '../components/ChapterSummary'
import { CoachPanel } from '../components/CoachPanel'
import { CourseOutline } from '../components/CourseOutline'
import { explorerPath } from '../explorer/explorerLine'
import { chapterSide, type BoardAid, type Course } from '../course'
import { findCourse } from '../courses'
import { isLowGuessScore, movesSoFar } from '../lesson'
import { movesLabel } from '../notation'
import { courseChapterPath, lessonPath, type LessonMode } from '../paths'
import { chapterPath } from '../outline'
import { chapterKey, openingSettingsStore, watchedStore } from '../persistence'
import { repertoireFor, type CompiledChapter } from '../repertoire'
import { usePersistentState } from '@/hooks/usePersistentState'
import { usePreferences } from '@/preferences/usePreferences'
import { loadVoiceManifest, type VoiceManifest } from '../coachVoice'
import { useCourseOutline } from '../useCourseOutline'
import { useLesson } from '../useLesson'
import styles from './LessonPage.module.css'

const NO_AIDS: readonly BoardAid[] = []

export function LessonPage() {
  const { courseId = '', chapterId = '' } = useParams()
  const [params] = useSearchParams()
  const course = findCourse(courseId)
  const compiled = course && repertoireFor(course).chapters.find((c) => c.chapter.id === chapterId)
  if (!course || !compiled) return null
  const mode: LessonMode = params.get('mode') === 'replay' ? 'replay' : 'continue'
  return (
    <LessonSession
      key={`${chapterId}:${mode}`}
      course={course}
      compiled={compiled}
      mode={mode}
      manifest={use(loadVoiceManifest())}
    />
  )
}

interface LessonSessionProps {
  course: Course
  compiled: CompiledChapter
  mode: LessonMode
  manifest: VoiceManifest
}

function LessonSession({ course, compiled, mode, manifest }: LessonSessionProps) {
  const [settings, setSettings] = usePersistentState(openingSettingsStore)
  const { preferences } = usePreferences()
  const side = chapterSide(course, compiled.chapter)
  // A demo plays by itself from the start; pausing it doesn't change the reading setting.
  const demo = compiled.chapter.demo === true
  const [demoPlaying, setDemoPlaying] = useState(true)
  const flowing = demo ? demoPlaying : settings.autoContinue
  const lesson = useLesson(compiled, side, mode, {
    limited: course.kind === 'repertoire',
    enabled: settings.coachVoice,
    manifest,
    volume: preferences.soundVolume,
    autoContinue: flowing,
  })
  const { state, waiting, board, segment } = lesson
  const courseHref = courseChapterPath(course.id, compiled.chapter.id)
  const chapters = repertoireFor(course).chapters
  const nextChapter = chapters[chapters.indexOf(compiled) + 1]
  const played = movesSoFar(lesson.lesson, state)
  const [analysing, setAnalysing] = useState(false)
  const outline = useCourseOutline(course)
  const beside = useBesideBoard()
  const compact = useCompactShell()
  const { practice, principles, basics } = compiled.chapter
  const exercised = Boolean(practice || principles || basics?.exercises || basics?.firstGame)
  const aids = course.boardAids ?? NO_AIDS
  const shownFen =
    board?.fen ?? played.at(-1)?.fenAfter ?? compiled.lines[0]?.moves[0]?.fenBefore ?? INITIAL_FEN
  const spoken = lesson.bubbles.at(-1)?.text ?? ''
  // Opening lessons light up the centre and loose pieces while the coach talks about them.
  const drawn = lessonDrawings(aids, {
    fen: shownFen,
    text: spoken,
    highlights: lesson.highlights,
    shapes: board?.shapes ?? [],
    asking: waiting === 'move',
  })
  // Endgame positions are practised against the tablebase, and the beginners' boards are made up for
  // the lesson: the opening explorer has nothing to add to either.
  const explorer = course.category !== 'endgames' && course.category !== 'basics'
  const { guessPoints, guessMax } = state
  const finished = waiting === 'done'
  const counter = aids.includes('development') && <DevelopmentCounter fen={shownFen} player={side} />
  const card = principles?.rules[0]
  const questions = compiled.cards.length
  // The session is remade for each chapter (its key), so these count once per chapter played.
  useEffect(() => countUsage('chapter-started', course.id), [course.id])
  useEffect(() => {
    if (finished) countUsage('chapter-finished', course.id)
  }, [finished, course.id])
  useEffect(() => {
    if (finished && questions === 0)
      watchedStore.set((watched) => ({
        ...watched,
        [chapterKey(course.id, compiled.chapter.id)]: { at: Date.now() },
      }))
  }, [finished, questions, course.id, compiled.chapter.id])
  // A master game guessed badly brings the chapter's idea back for review (docs/plans/
  // opening-principles-advanced-course.md, "Guess the master's move").
  useEffect(() => {
    if (finished && card && isLowGuessScore(guessPoints, guessMax))
      principleCardsStore.set((cards) => afterPractice(cards, card, true, Date.now()))
  }, [finished, card, guessPoints, guessMax])
  const completion = demo
    ? 'That’s the whole demo. Watch it again whenever you like.'
    : [
        lesson.learntNow > 0
          ? `You learnt ${lesson.learntNow} new ${lesson.learntNow === 1 ? 'move' : 'moves'} and scored ${state.points} points.`
          : `You replayed the chapter and scored ${state.points} points.`,
        practice
          ? 'Now practise it: drills first, then play it out against perfect defence.'
          : principles?.opening
            ? `Now practise it: exercises first, then play on from the ${principles.opening.name} to move ${principles.opening.untilMove} against Maia.`
            : principles
              ? 'Now practise it: exercises first, then play the first twelve moves against Maia.'
              : basics?.firstGame
                ? 'Now play your first real game. I’ll be your opponent, and I’ll go easy on you.'
                : basics?.exercises
                  ? 'Now practise it: a few exercises, and the rules come back for review later.'
                  : 'Each move will come back for review just before you would forget it.',
      ].join(' ')
  const guessing =
    guessMax > 0
      ? `Guessing the masters’ moves: ${guessPoints} of ${guessMax} points.${
          isLowGuessScore(guessPoints, guessMax) ? ' This idea will come back for review soon.' : ''
        }`
      : null

  const tools = (
    <>
      {explorer && (
        <Link
          to={explorerPath(played)}
          className={styles.tool}
          aria-label="Explore this position"
          title="Explore this position"
        >
          <Compass size={18} aria-hidden="true" />
        </Link>
      )}
      <button
        type="button"
        className={styles.tool}
        aria-label="Analyse with Stockfish"
        title="Analyse with Stockfish"
        onClick={() => setAnalysing(true)}
      >
        <Cpu size={18} aria-hidden="true" />
      </button>
    </>
  )

  return (
    <>
      <FocusBar
        back={{ to: courseHref, label: course.title }}
        title={compiled.chapter.title}
        progress={!finished && `${segment?.lineNumber ?? 1}/${lesson.lesson.lineCount}`}
        tools={tools}
      />
      <BoardLayout
        label="Lesson board"
        order={compact ? ['right', 'board', 'left'] : ['board', 'right', 'left']}
        fill
        // Once the chapter is over, its summary needs the whole page.
        phone={finished ? 'scroll' : 'screen'}
        left={{
          label: 'Course',
          content: (
            <>
              <CourseOutline
                course={course}
                outline={outline}
                currentId={compiled.chapter.id}
                linkTo={(entry) => chapterPath(course.id, entry)}
              />
              {beside && counter}
            </>
          ),
        }}
        right={{
          label: 'Coach',
          content: (
            <>
              {!compact && (
                <header className={styles.header}>
                  <div className={styles.heading}>
                    <h1 className={styles.title}>{compiled.chapter.title}</h1>
                    {tools}
                  </div>
                  <p className={styles.meta}>
                    {waiting === 'done'
                      ? 'Lesson complete'
                      : `Line ${segment?.lineNumber ?? 1} of ${lesson.lesson.lineCount}`}
                    {!demo && (
                      <>
                        {' · '}
                        <span className={styles.points}>{state.points} points</span>
                      </>
                    )}
                    {mode === 'replay' && !demo && waiting !== 'done' && (
                      <span title="Your review schedule is not affected"> · replay</span>
                    )}
                  </p>
                  <p className={styles.moves}>
                    {movesLabel(
                      played,
                      played[0]?.fenBefore ?? compiled.lines[0]?.moves[0]?.fenBefore ?? INITIAL_FEN,
                    )}
                  </p>
                </header>
              )}
              {waiting === 'done' ? (
                <div className={styles.card} role="status">
                  <h2 className={styles.cardTitle}>Chapter complete</h2>
                  <p>{completion}</p>
                  {guessing && <p>{guessing}</p>}
                  {compiled.chapter.recap && (
                    <ChapterSummary recap={compiled.chapter.recap} headings={course.recapHeadings} />
                  )}
                  <ActionBar
                    label="Chapter complete"
                    start={
                      <ButtonLink
                        to={courseHref}
                        variant={nextChapter || exercised ? 'secondary' : 'primary'}
                      >
                        Back to the course
                      </ButtonLink>
                    }
                  >
                    {practice && (
                      <>
                        <ButtonLink to={drillsPath(practice)} variant="primary">
                          Drills
                        </ButtonLink>
                        <ButtonLink to={endingPath(practice)}>Play out</ButtonLink>
                      </>
                    )}
                    {principles && (
                      <>
                        <ButtonLink
                          to={chapterExercisesPath(course.id, compiled.chapter.id)}
                          variant="primary"
                        >
                          Exercises
                        </ButtonLink>
                        <ButtonLink
                          to={rulePlayoutPath(principles.rules[0], {
                            side,
                            ruleBreaker: principles.ruleBreaker,
                            chapter: { courseId: course.id, chapterId: compiled.chapter.id },
                          })}
                        >
                          Play out
                        </ButtonLink>
                      </>
                    )}
                    {basics?.exercises && (
                      <ButtonLink to={basicsPracticePath(course.id, compiled.chapter.id)} variant="primary">
                        Practice
                      </ButtonLink>
                    )}
                    {basics?.firstGame && (
                      <FirstGameButton variant={basics.exercises ? 'secondary' : 'primary'} />
                    )}
                    {nextChapter && (
                      <ButtonLink
                        to={lessonPath(course.id, nextChapter.chapter.id)}
                        variant={exercised ? 'secondary' : 'primary'}
                      >
                        Next chapter
                      </ButtonLink>
                    )}
                  </ActionBar>
                </div>
              ) : waiting === 'paused' ? (
                <div className={styles.card} role="status">
                  <h2 className={styles.cardTitle}>That’s today’s new moves</h2>
                  <p>
                    You have learnt your {settings.newPerDay} new moves for today. Spacing them out helps them
                    stick; you can change the daily number on the Openings page.
                  </p>
                  <ActionBar
                    label="Today’s new moves"
                    start={<Button onClick={lesson.resume}>Keep going</Button>}
                  >
                    <ButtonLink to={courseHref} variant="primary">
                      Stop for today
                    </ButtonLink>
                  </ActionBar>
                </div>
              ) : (
                <CoachPanel
                  bubbles={lesson.bubbles}
                  waiting={waiting}
                  canGoBack={state.beat > 0}
                  onNext={lesson.next}
                  onHint={lesson.hint}
                  canHint={lesson.canHint}
                  autoContinue={{
                    on: flowing,
                    onToggle: demo
                      ? () => setDemoPlaying((playing) => !playing)
                      : () => setSettings({ ...settings, autoContinue: !settings.autoContinue }),
                  }}
                  onBack={lesson.back}
                  onRestart={lesson.restartLine}
                  choices={lesson.choices}
                  onChoose={lesson.choose}
                  voice={
                    lesson.voice.available
                      ? {
                          on: settings.coachVoice,
                          speaking: lesson.voice.speaking,
                          canReplay: lesson.voice.canReplay,
                          onToggle: () => setSettings({ ...settings, coachVoice: !settings.coachVoice }),
                          onReplay: lesson.voice.replay,
                        }
                      : undefined
                  }
                />
              )}
            </>
          ),
        }}
      >
        <Chessboard
          resizable
          fen={board?.fen ?? played.at(-1)?.fenAfter}
          orientation={side}
          turnColor={board ? sideToMove(board.fen) : undefined}
          check={board ? isInCheck(board.fen) : false}
          lastMove={board?.lastMove ? [board.lastMove.from, board.lastMove.to] : null}
          shapes={drawn.shapes}
          highlights={drawn.highlights}
          movable={lesson.movable}
          revision={lesson.revision}
          onMove={lesson.play}
          label={`Lesson board, you play ${side}`}
          overlay={
            lesson.pendingPromotion && (
              <PromotionPicker color={side} onSelect={lesson.promote} onCancel={lesson.cancelPromotion} />
            )
          }
        />
        {!beside && !finished && counter && <div className={styles.counter}>{counter}</div>}
      </BoardLayout>
      {analysing && (
        <AnalysisDialog
          title={compiled.chapter.title}
          game={{
            fen: played[0]?.fenBefore ?? INITIAL_FEN,
            moves: played.map((move) => toUci(move.uci)),
            ply: played.length,
            orientation: side,
          }}
          onClose={() => setAnalysing(false)}
        />
      )}
    </>
  )
}
