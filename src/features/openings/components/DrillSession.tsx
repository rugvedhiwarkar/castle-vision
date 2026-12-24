import { ArrowLeft, Lightbulb } from 'lucide-react'
import { Link } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { FocusBar } from '@/components/ui/FocusBar'
import { useCompactShell } from '@/components/ui/focusBarSlot'
import { KeyHint } from '@/components/ui/KeyHint'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { isInCheck, sideToMove } from '@/lib/chess/position'
import { cx } from '@/lib/cx'
import { formatWait } from '@/lib/format'
import { summarise, type DrillItem, type DrillResult } from '../drill'
import { movesLabel } from '../notation'
import { memoryStore } from '../persistence'
import type { MemoryBook } from '../progress'
import type { Grade } from '../srs'
import { useDrill } from '../useDrill'
import styles from './DrillSession.module.css'

interface DrillSessionProps {
  items: readonly DrillItem[]
  /** Save answers to the review schedule (off for practice). */
  record: boolean
  title: string
  back: { href: string; label: string }
}

const VERDICTS: Readonly<Record<Grade, string>> = {
  easy: 'Instant recall!',
  good: 'Correct.',
  hard: 'Correct, with a hint.',
  again: 'Now you have it. This move comes back soon.',
}

/** A run of drill cards: board, prompt, verdict, and a summary at the end. */
export function DrillSession({ items, record, title, back }: DrillSessionProps) {
  const drill = useDrill(items, record)
  const { state, item, grade, board } = drill
  const [memory] = usePersistentState(memoryStore)
  const done = state.phase === 'done'
  const compact = useCompactShell()
  const moves =
    item && !done ? movesLabel(item.card.history, item.card.history[0]?.fenBefore ?? item.card.fen) : ''

  return (
    <>
      <FocusBar
        back={{ to: back.href, label: back.label }}
        title={title}
        progress={!done && `${state.index + 1}/${items.length}`}
      />
      <BoardLayout
        label="Drill board"
        order={compact ? ['right', 'board', 'left'] : ['board', 'right', 'left']}
        fill
        phone="screen"
        left={{
          label: 'Drill',
          content: (
            <>
              {!compact && (
                <header className={styles.header}>
                  <Link to={back.href} className={styles.back}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    {back.label}
                  </Link>
                  <h1 className={styles.title}>{title}</h1>
                  {!done && (
                    <>
                      <div className={styles.progress}>
                        <ProgressBar value={state.index / items.length} label="Drill progress" />
                        <span className={styles.count}>
                          {state.index + 1} / {items.length}
                        </span>
                      </div>
                      <p className={styles.meta}>
                        {item?.courseTitle} · you play {item?.side}
                        {!record && ' · practice: your schedule is not affected'}
                      </p>
                    </>
                  )}
                </header>
              )}
              {!compact && <p className={styles.moves}>{moves}</p>}
            </>
          ),
        }}
        right={{
          label: 'Answer',
          content: (
            <>
              {done ? (
                <DrillSummary
                  items={items}
                  results={state.results}
                  record={record}
                  memory={memory}
                  back={back}
                />
              ) : (
                <div
                  className={cx(styles.card, grade && styles[grade === 'again' ? 'wrong' : 'right'])}
                  aria-live="polite"
                >
                  {state.phase === 'ask' && <p className={styles.prompt}>What does the course play here?</p>}
                  {state.phase === 'reveal' && (
                    <p className={styles.prompt}>
                      Not quite. The course plays {item?.card.san}: play it on the board.
                    </p>
                  )}
                  {state.phase === 'answered' && grade && (
                    <>
                      <p className={styles.prompt}>
                        {item?.card.san}. {VERDICTS[grade]}
                      </p>
                      {item?.card.comment && <p className={styles.comment}>{item.card.comment}</p>}
                    </>
                  )}
                </div>
              )}
              {compact && !done && <p className={styles.moves}>{moves}</p>}
              {!done && (
                <ActionBar
                  label="Drill controls"
                  start={
                    state.phase === 'ask' && (
                      <Button onClick={drill.hint} disabled={state.hinted} aria-keyshortcuts="H">
                        <Lightbulb size={16} aria-hidden="true" />
                        Hint <KeyHint>H</KeyHint>
                      </Button>
                    )
                  }
                >
                  {state.phase === 'answered' && grade && (
                    <Button variant="primary" onClick={drill.next} aria-keyshortcuts={NEXT_KEYSHORTCUTS}>
                      Next <KeyHint>Enter</KeyHint>
                    </Button>
                  )}
                </ActionBar>
              )}
            </>
          ),
        }}
      >
        <Chessboard
          resizable
          fen={board?.fen ?? item?.card.fenAfter}
          orientation={item?.side ?? 'white'}
          turnColor={board ? sideToMove(board.fen) : undefined}
          check={board ? isInCheck(board.fen) : false}
          lastMove={board?.lastMove ? [board.lastMove.from, board.lastMove.to] : null}
          shapes={board?.shapes}
          movable={drill.movable}
          revision={drill.revision}
          onMove={drill.play}
          label={item ? `Drill board, ${item.side} to play` : 'Drill board'}
        />
      </BoardLayout>
    </>
  )
}

interface DrillSummaryProps {
  items: readonly DrillItem[]
  results: readonly DrillResult[]
  record: boolean
  memory: MemoryBook
  back: { href: string; label: string }
}

function DrillSummary({ items, results, record, memory, back }: DrillSummaryProps) {
  const summary = summarise(results)
  const now = useWallClock()
  const nextDue = Math.min(...items.map((item) => memory[item.card.id]?.dueAt ?? Infinity))

  return (
    <div className={styles.card} role="status">
      <h2 className={styles.summaryTitle}>
        {summary.correct} of {summary.total} right first time
      </h2>
      <ul className={styles.grades}>
        <li>Instant: {summary.byGrade.easy}</li>
        <li>Correct: {summary.byGrade.good}</li>
        <li>With a hint: {summary.byGrade.hard}</li>
        <li>Missed: {summary.byGrade.again}</li>
      </ul>
      <p className={styles.meta}>
        {record
          ? Number.isFinite(nextDue)
            ? nextDue <= now
              ? 'You can review again now.'
              : `These moves come back ${formatWait(nextDue - now)} at the earliest.`
            : ''
          : 'Practice does not change your review schedule.'}
      </p>
      <ButtonLink to={back.href} variant="primary">
        {back.label}
      </ButtonLink>
    </div>
  )
}
