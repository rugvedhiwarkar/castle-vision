import { useMemo } from 'react'
import {
  Chessboard,
  EMPTY_BOARD_FEN,
  type BoardShape,
  type MovableConfig,
  type SquareHighlight,
} from '@/components/chessboard/Chessboard'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { FocusBar } from '@/components/ui/FocusBar'
import { Button } from '@/components/ui/Button'
import { StatTile } from '@/components/ui/StatTile'
import type { Square } from '@/lib/chess/square'
import { BoardPrompt } from './components/BoardPrompt'
import { ChoicePad } from './components/ChoicePad'
import { CoachRemark } from './components/CoachRemark'
import { DrillPrompt } from './components/DrillPrompt'
import { NameInput } from './components/NameInput'
import { NamePad } from './components/NamePad'
import { NotationInput } from './components/NotationInput'
import { PathPanel } from './components/PathPanel'
import { QuizCard } from './components/QuizCard'
import { RecentRounds } from './components/RecentRounds'
import { RoundSummary } from './components/RoundSummary'
import { SquareMap } from './components/SquareMap'
import { TrainerOptions } from './components/TrainerOptions'
import { acceptedSquares, PATH_QUESTIONS, stepAfter } from './path'
import { isTimed, SURVIVAL_LIVES, type DrillMode, type RoundState } from './model'
import { coachRemark } from './progress'
import { useCoordinateTrainer } from './useCoordinateTrainer'
import styles from './CoordinateTrainer.module.css'

/** Drills answered by clicking a square of the empty board. */
const answersByClick = (mode: DrillMode): boolean => mode === 'find' || mode === 'hear'
/** Drills that highlight a square for the player to name. */
const asksForName = (mode: DrillMode): boolean => mode === 'name' || mode === 'choice'

function clockLabel(round: RoundState, remainingMs: number, timed: boolean): string {
  if (round.status === 'running' && round.survival) {
    return round.deadline === null ? '—' : `${(remainingMs / 1000).toFixed(1)}s`
  }
  if (!timed) return '—'
  if (round.status === 'finished') return '0s'
  return `${Math.ceil(remainingMs / 1000)}s`
}

const hearts = (lives: number): string => '♥'.repeat(lives) + '♡'.repeat(SURVIVAL_LIVES - lives)

export function CoordinateTrainer() {
  const trainer = useCoordinateTrainer()
  const { settings, round, feedback, mode } = trainer
  const isRunning = round.status === 'running'
  const timed = !settings.survival && isTimed(isRunning ? round.length : settings.length)

  const highlights = useMemo(() => {
    const map = new Map<Square, SquareHighlight>()
    if (round.status === 'running' && asksForName(round.mode)) map.set(round.target, 'target')
    if (feedback) map.set(feedback.square, feedback.correct ? 'correct' : 'wrong')
    if (round.status === 'running' && round.missed !== null) {
      map.set(round.missed, 'wrong')
      for (const square of acceptedSquares(round.ask, round.target)) map.set(square, 'correct')
    }
    return map
  }, [round, feedback])

  const drillMove = round.status === 'running' ? round.move : null
  const showingMiss = round.status === 'running' && round.missed !== null
  const movable = useMemo<MovableConfig | null>(
    () =>
      drillMove && mode === 'move' && !showingMiss
        ? { color: trainer.orientation, dests: drillMove.dests }
        : null,
    [drillMove, mode, showingMiss, trainer.orientation],
  )
  const shapes = useMemo<readonly BoardShape[] | undefined>(
    () =>
      drillMove && (showingMiss || mode === 'write')
        ? [{ orig: drillMove.from, dest: drillMove.to }]
        : undefined,
    [drillMove, mode, showingMiss],
  )

  const finishedStep = round.status === 'finished' ? round.result.step : null
  const startLabel =
    round.status !== 'finished'
      ? 'Start'
      : finishedStep === null
        ? 'Play again'
        : stepAfter(finishedStep, round.result.correct) === finishedStep
          ? 'Try again'
          : stepAfter(finishedStep, round.result.correct)
            ? 'Next step'
            : 'Play again'
  const inStep = isRunning && round.step !== null
  const finishedRound = round.status === 'finished' && round.result.step === null
  const remark = useMemo(
    () => (finishedRound ? coachRemark(trainer.squareRecords, trainer.orientation) : null),
    [finishedRound, trainer.squareRecords, trainer.orientation],
  )

  const score = round.status === 'running' ? round : round.status === 'finished' ? round.result : null

  return (
    <>
      <FocusBar back={{ to: '/train', label: 'Train' }} title="Coordinates" />
      <BoardLayout
        label="Drill"
        order={['board', 'right', 'left']}
        left={{
          label: 'Settings',
          content: (
            <>
              <TrainerOptions
                settings={settings}
                mode={trainer.selectedMode}
                voiceReady={trainer.voiceReady}
                disabled={isRunning}
                onChange={trainer.updateSettings}
              />
              <RecentRounds history={trainer.history} />
            </>
          ),
        }}
        right={{
          label: 'Round controls',
          content: (
            <>
              <dl className={styles.stats}>
                {inStep ? (
                  <StatTile
                    label="Question"
                    value={`${Math.min(round.attempts.length + 1, PATH_QUESTIONS)}/${PATH_QUESTIONS}`}
                  />
                ) : (
                  <StatTile label="Time" value={clockLabel(round, trainer.remainingMs, timed)} />
                )}
                <StatTile label="Correct" value={score?.correct ?? 0} tone="success" />
                {isRunning && round.lives !== null ? (
                  <StatTile label="Lives" value={hearts(round.lives)} tone="danger" />
                ) : (
                  <StatTile label="Mistakes" value={score?.mistakes ?? 0} tone="danger" />
                )}
                <StatTile label="Best" value={inStep || finishedStep ? '—' : (trainer.best ?? '—')} />
              </dl>

              {isRunning ? (
                <Button block onClick={trainer.finish}>
                  End round <kbd className={styles.kbd}>Esc</kbd>
                </Button>
              ) : (
                <Button variant="primary" block onClick={trainer.start}>
                  {startLabel} <kbd className={styles.kbd}>Space</kbd>
                </Button>
              )}

              <div className={styles.answer}>
                <DrillPrompt
                  round={round}
                  pendingFile={trainer.pendingFile}
                  feedback={feedback}
                  onRepeat={trainer.repeatSquare}
                />
                {isRunning && (
                  <>
                    {mode === 'name' && (
                      <>
                        <NameInput
                          running={isRunning}
                          paused={isRunning && round.missed !== null}
                          pendingFile={trainer.pendingFile}
                          onType={trainer.typeSquare}
                          onEscape={trainer.finish}
                        />
                        <NamePad
                          enabled={isRunning && round.missed === null}
                          pendingFile={trainer.pendingFile}
                          onFile={trainer.chooseFile}
                          onRank={trainer.chooseRank}
                        />
                      </>
                    )}
                    {mode === 'choice' && (
                      <ChoicePad
                        options={isRunning ? round.choices : []}
                        answer={isRunning ? round.target : null}
                        revealing={showingMiss}
                        chosen={isRunning ? round.missed : null}
                        onChoose={(option) => trainer.answerSquare(option as Square)}
                      />
                    )}
                    {mode === 'write' && (
                      <NotationInput
                        key={isRunning ? round.promptedAt : 'idle'}
                        running={isRunning}
                        paused={showingMiss}
                        onSubmit={trainer.answerOption}
                        onEscape={trainer.finish}
                      />
                    )}
                    {mode === 'blind' && (
                      <ChoicePad
                        options={isRunning ? (round.quiz?.options ?? []) : []}
                        answer={isRunning ? (round.quiz?.answer ?? null) : null}
                        revealing={showingMiss}
                        chosen={isRunning ? round.chosen : null}
                        onChoose={trainer.answerOption}
                      />
                    )}
                  </>
                )}
              </div>

              {round.status === 'finished' && (
                <RoundSummary result={round.result} previousBest={round.previousBest} />
              )}

              {remark && <CoachRemark text={remark} />}

              {!isRunning && (
                <PathPanel
                  passed={trainer.passedSteps}
                  startOpen={trainer.history.length === 0}
                  onStart={trainer.startStep}
                />
              )}

              {!isRunning && (
                <SquareMap records={trainer.squareRecords} mode={mode} orientation={trainer.orientation} />
              )}
            </>
          ),
        }}
      >
        {mode === 'blind' ? (
          <QuizCard round={round} />
        ) : (
          <Chessboard
            resizable
            animated={false}
            fen={drillMove?.fen ?? EMPTY_BOARD_FEN}
            orientation={trainer.orientation}
            turnColor={trainer.orientation}
            showCoordinates={isRunning ? round.showCoordinates : settings.showCoordinates}
            highlights={highlights}
            movable={movable}
            onMove={trainer.playMove}
            revision={trainer.boardRevision}
            shapes={shapes}
            onSquareSelect={answersByClick(mode) ? trainer.answerSquare : undefined}
            label="Coordinate training board"
            overlay={<BoardPrompt round={round} />}
          />
        )}
      </BoardLayout>
    </>
  )
}
