import { Check, Lightbulb, Pause, Play, Repeat, RotateCcw, Undo2, Volume2, VolumeX, X } from 'lucide-react'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { KeyHint } from '@/components/ui/KeyHint'
import { NEXT_KEYSHORTCUTS } from '@/hooks/nextKey'
import { cx } from '@/lib/cx'
import { COACH } from '@/features/coach/persona'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import type { Bubble, ChoiceView, Waiting } from '../lesson'
import styles from './CoachPanel.module.css'

interface CoachPanelProps {
  bubbles: readonly Bubble[]
  waiting: Waiting
  canGoBack: boolean
  onNext: () => void
  onHint: () => void
  /** Hints exist only for questions; shown moves already have an arrow. */
  canHint: boolean
  onBack: () => void
  onRestart: () => void
  /** Present when recordings exist, so the coach can speak. */
  voice?: CoachVoiceControls
  /** Whether talk moves on by itself; Next then only skips ahead. */
  autoContinue: { on: boolean; onToggle: () => void }
  /** A quiz's choices while the lesson waits for one, and what picking one does. */
  choices?: readonly ChoiceView[] | null
  onChoose?: (index: number) => void
}

export interface CoachVoiceControls {
  on: boolean
  speaking: boolean
  canReplay: boolean
  onToggle: () => void
  onReplay: () => void
}

/** Scrolls the bubble list so a newly added bubble is visible. */
const keepInView = (bubble: HTMLLIElement | null) => {
  const list = bubble?.parentElement
  if (list) list.scrollTop = list.scrollHeight
}

/** The coach's speech bubbles for the current line, with the lesson controls. */
export function CoachPanel({
  bubbles,
  waiting,
  canGoBack,
  onNext,
  onHint,
  canHint,
  onBack,
  onRestart,
  voice,
  autoContinue,
  choices,
  onChoose,
}: CoachPanelProps) {
  return (
    <section className={styles.panel} aria-label={`${COACH.name}'s lesson`}>
      <header className={styles.header}>
        <span className={styles.avatar} aria-hidden="true">
          <CoachPortrait speaking={voice?.speaking} />
        </span>
        <span className={styles.name}>{COACH.name}</span>
        {voice && (
          <span className={styles.voice}>
            <Button
              onClick={voice.onReplay}
              disabled={!voice.on || !voice.canReplay}
              aria-label="Say it again"
              title="Say it again"
            >
              <Repeat size={16} aria-hidden="true" />
            </Button>
            <Button
              onClick={voice.onToggle}
              aria-pressed={voice.on}
              aria-label={voice.on ? 'Turn the voice off' : 'Turn the voice on'}
              title={voice.on ? 'Voice on' : 'Voice off'}
            >
              {voice.on ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
            </Button>
          </span>
        )}
      </header>

      <ol className={styles.bubbles} aria-live="polite">
        {bubbles.map((bubble, index) => (
          <li
            key={bubble.id}
            ref={index === bubbles.length - 1 ? keepInView : undefined}
            className={cx(styles.bubble, styles[bubble.tone], index === bubbles.length - 1 && styles.latest)}
          >
            {bubble.text}
          </li>
        ))}
      </ol>

      {choices && (
        <ul className={styles.choices} aria-label="Choose an answer">
          {choices.map((choice, index) => (
            <li key={choice.text}>
              <button
                type="button"
                className={cx(styles.choice, styles[`choice-${choice.state}`])}
                disabled={choice.state !== 'open' || waiting !== 'choose'}
                aria-pressed={choice.state === 'right'}
                onClick={() => onChoose?.(index)}
              >
                {choice.state === 'right' && <Check size={16} aria-hidden="true" />}
                {choice.state === 'wrong' && <X size={16} aria-hidden="true" />}
                <span>{choice.text}</span>
                {choice.state === 'wrong' && <span className="visually-hidden"> (not this one)</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <ActionBar
        label="Lesson controls"
        start={
          <>
            <Button onClick={onHint} disabled={!canHint} aria-label="Hint" title="Hint (H)">
              <Lightbulb size={16} aria-hidden="true" />
            </Button>
            <Button onClick={onBack} disabled={!canGoBack} aria-label="Back one step" title="Back (←)">
              <Undo2 size={16} aria-hidden="true" />
            </Button>
            <Button
              onClick={onRestart}
              disabled={!canGoBack}
              aria-label="Restart this line"
              title="Restart this line"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </Button>
            <Button
              onClick={autoContinue.onToggle}
              aria-pressed={autoContinue.on}
              aria-label={autoContinue.on ? 'Pause: wait for Next after each line' : 'Continue automatically'}
              title={autoContinue.on ? 'Pause' : 'Continue automatically'}
            >
              {autoContinue.on ? (
                <Pause size={16} aria-hidden="true" />
              ) : (
                <Play size={16} aria-hidden="true" />
              )}
            </Button>
          </>
        }
      >
        <Button
          variant="primary"
          className={styles.next}
          onClick={onNext}
          disabled={waiting !== 'next'}
          aria-keyshortcuts={NEXT_KEYSHORTCUTS}
        >
          {waiting === 'move'
            ? 'Your move…'
            : waiting === 'choose'
              ? 'Pick an answer…'
              : autoContinue.on
                ? 'Skip'
                : 'Next'}
          {waiting === 'next' && <KeyHint>Enter</KeyHint>}
        </Button>
      </ActionBar>
    </section>
  )
}
