import { createPortal } from 'react-dom'
import { Eye, Lightbulb } from 'lucide-react'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { Button } from '@/components/ui/Button'
import { cx } from '@/lib/cx'
import type { PuzzleLine } from '../puzzle'
import { usePuzzleRunner, type PuzzleRunnerOptions } from '../usePuzzleRunner'
import styles from './PuzzleBoard.module.css'

interface PuzzleBoardProps extends PuzzleRunnerOptions {
  line: PuzzleLine
  /** Offers Hint and Show solution; off where help makes no sense (Puzzle Storm's clock). */
  assists?: boolean
  /** Where the page wants Hint and Show solution, such as its side panel; under the board if not given. */
  assistsTarget?: HTMLElement | null
  /** Where the page wants the side to move and the verdict; above the board if not given. */
  statusTarget?: HTMLElement | null
}

/** Interactive board for a single puzzle; remount (via `key`) to load the next one. */
export function PuzzleBoard({
  line,
  assists = true,
  assistsTarget,
  statusTarget,
  ...options
}: PuzzleBoardProps) {
  const runner = usePuzzleRunner(line, options)
  const { state, board, playback } = runner
  const side = line.player === 'white' ? 'White' : 'Black'

  let status: string
  let tone: 'neutral' | 'success' | 'danger' = 'neutral'
  switch (state.phase) {
    case 'setup':
      status = 'Get ready…'
      break
    case 'awaiting-player':
      if (state.mistake && state.hint === 0) tone = 'danger'
      status =
        state.hint === 1
          ? 'Hint: move the highlighted piece'
          : state.hint === 2
            ? 'Hint: play the move on the arrow'
            : state.mistake
              ? 'Not that move. Try again.'
              : state.ply === 0
                ? `${side} to move — find the best move`
                : 'Good. Keep going…'
      break
    case 'awaiting-reply':
      status = 'Correct!'
      tone = 'success'
      break
    case 'solved':
      status = state.assisted && !options.retry ? 'Solved with a hint' : 'Solved'
      tone = 'success'
      break
    case 'failed':
      tone = 'danger'
      status = !runner.expectedSan
        ? 'Not quite'
        : state.gaveUp
          ? `The move was ${runner.expectedSan}${playback?.done ? '' : '. Showing the solution…'}`
          : options.revealSolution === false
            ? `Not quite — the move was ${runner.expectedSan}`
            : `Not quite — the move was ${runner.expectedSan}${playback?.done ? '' : '. Showing the solution…'}`
      break
  }

  const statusLine = (
    <p className={cx(styles.status, styles[tone])} aria-live="polite">
      <span className={cx(styles.turn, line.player === 'white' ? styles.white : styles.black)} aria-hidden />
      {status}
    </p>
  )

  const assistButtons = (
    <div className={styles.assists}>
      <Button disabled={state.phase !== 'awaiting-player' || state.hint === 2} onClick={runner.hint}>
        <Lightbulb size={16} aria-hidden="true" />
        {state.hint === 0 ? 'Hint' : 'Show the move'}
      </Button>
      <Button disabled={state.phase !== 'awaiting-player'} onClick={runner.giveUp}>
        <Eye size={16} aria-hidden="true" />
        Show solution
      </Button>
    </div>
  )

  return (
    <div className={styles.root} data-status-line={statusTarget ? undefined : ''}>
      {statusTarget ? createPortal(statusLine, statusTarget) : statusLine}
      <Chessboard
        resizable
        fen={board.fen}
        orientation={line.player}
        turnColor={board.turnColor}
        check={board.check}
        lastMove={board.lastMove}
        movable={board.movable}
        highlights={board.highlights}
        shapes={board.shapes}
        revision={board.revision}
        onMove={runner.move}
        label={`Puzzle board, ${side} to play`}
        overlay={
          runner.pendingPromotion && (
            <PromotionPicker
              color={line.player}
              onSelect={runner.promote}
              onCancel={runner.cancelPromotion}
            />
          )
        }
      />
      {assists &&
        state.phase !== 'solved' &&
        state.phase !== 'failed' &&
        (assistsTarget ? createPortal(assistButtons, assistsTarget) : assistButtons)}
    </div>
  )
}
