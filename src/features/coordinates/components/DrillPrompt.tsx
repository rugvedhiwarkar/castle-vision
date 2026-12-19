import { Button } from '@/components/ui/Button'
import type { File } from '@/lib/chess/square'
import { cx } from '@/lib/cx'
import type { ActiveRound, RoundState } from '../model'
import { askLabel } from '../path'
import type { AnswerFeedback } from '../useCoordinateTrainer'
import styles from './DrillPrompt.module.css'

interface DrillPromptProps {
  round: RoundState
  pendingFile: File | null
  feedback: AnswerFeedback | null
  onRepeat: () => void
}

function RunningPrompt({
  round,
  pendingFile,
  onRepeat,
}: Omit<DrillPromptProps, 'round' | 'feedback'> & {
  round: ActiveRound
}) {
  if (round.missed !== null) {
    return (
      <>
        <span className={styles.caption}>{round.move ? 'The move was' : 'The answer was'}</span>
        <span className={styles.square}>
          {round.quiz?.answer ?? round.move?.san ?? askLabel(round.ask, round.target)}
        </span>
      </>
    )
  }
  switch (round.mode) {
    case 'find':
      if (round.step !== null) {
        return (
          <span className={styles.caption}>
            {round.ask === 'square'
              ? `Click ${round.target}`
              : `Click any square on ${round.ask === 'file' ? 'the ' : ''}${askLabel(round.ask, round.target)}`}
          </span>
        )
      }
      return (
        <span className={styles.caption}>
          Click the square that flashed on the board
          <span className="visually-hidden">: {round.target}</span>
        </span>
      )
    case 'hear':
      return (
        <>
          <span className={styles.caption}>Listen, then click the square</span>
          <Button onClick={onRepeat}>
            Hear again <kbd className={styles.kbd}>R</kbd>
          </Button>
        </>
      )
    case 'name':
      return (
        <>
          <span className={styles.caption}>Type the highlighted square</span>
          <span className={styles.square}>{pendingFile ? `${pendingFile}·` : '··'}</span>
        </>
      )
    case 'choice':
      return <span className={styles.caption}>Which square is highlighted?</span>
    case 'blind':
      return <span className={styles.caption}>Picture the board</span>
    case 'write':
      return <span className={styles.caption}>Write the move the arrow shows</span>
    case 'move':
      return (
        <>
          <span className={styles.caption}>Play</span>
          <span className={styles.square}>{round.move?.san}</span>
        </>
      )
  }
}

export function DrillPrompt({ round, pendingFile, feedback, onRepeat }: DrillPromptProps) {
  const tone = feedback ? (feedback.correct ? styles.correct : styles.wrong) : undefined

  return (
    <div aria-live="polite" aria-atomic="true">
      {/* Keyed by answer so each answer re-mounts the box and replays its feedback animation. */}
      <div key={feedback?.seq ?? 'steady'} className={cx(styles.prompt, tone)}>
        {round.status === 'running' ? (
          <RunningPrompt round={round} pendingFile={pendingFile} onRepeat={onRepeat} />
        ) : (
          <span className={styles.caption}>
            {round.status === 'finished' ? 'Round complete' : 'Press Start or Space to begin'}
          </span>
        )}
      </div>
    </div>
  )
}
