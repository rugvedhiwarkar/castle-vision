import type { ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import type { Classification } from '@/features/games/classification'
import { MoveMark } from '@/features/games/components/MoveMark'
import { CoachPortrait } from '@/features/coach/CoachPortrait'
import { cx } from '@/lib/cx'
import { formatDate } from '@/lib/format'
import { coachModelLabel } from './persistence'
import type { GameWalkthrough } from './useWalkthrough'
import styles from './ReviewCoach.module.css'
import { COACH } from '@/features/coach/persona'

const modelLabel = coachModelLabel

interface ReviewCoachProps {
  /** Null when the review has no walkthrough (the owner's side is unknown). */
  coach: GameWalkthrough | null
  /** The move's mark, shown beside the headline. */
  mark: Classification | null
  /** "Nxd4 is a mistake"; none for the introduction. */
  headline: string | null
  /** The evaluation after the move, as players read it. */
  score: string | null
  text: string
  /** More in the bubble under the text: Stockfish's line, a follow-up such as Try again. */
  extra?: ReactNode
  /** The button bar, kept in place under the bubble whatever it says. */
  children?: ReactNode
  /** Give the bubble a fixed height, as when stepping through moves, so the buttons stay put. */
  steady?: boolean
  /** Offers to have Claude write the review (on the summary, not on every move). */
  offerAi?: boolean
  /** A problem with something asked of the coach on this step, such as an explanation. */
  notice?: string | null
  /** The model that wrote part of this step's text on request, credited under it. */
  credit?: string | null
}

/** The coach's speech bubble in the game review: one move, or the game as a whole. */
export function ReviewCoach({
  coach,
  mark,
  headline,
  score,
  text,
  extra,
  children,
  steady = false,
  offerAi = false,
  notice = null,
  credit = null,
}: ReviewCoachProps) {
  const state = coach?.state ?? null
  const writing = state?.phase === 'writing'
  return (
    <section
      className={cx(styles.card, steady && styles.steadyCard)}
      aria-labelledby="review-coach-title"
      aria-busy={writing}
    >
      <div className={styles.header}>
        <CoachPortrait speaking={writing} className={styles.portrait} />
        {/* Stepping through moves, the bubble needs the room: the title stays for screen readers. */}
        <div className={steady ? 'visually-hidden' : undefined}>
          <h2 id="review-coach-title" className={styles.title}>
            Game review with {COACH.name}
          </h2>
          <p className={styles.meta}>
            {state?.phase === 'ai'
              ? `Written by ${modelLabel(state.model)} from Stockfish’s analysis · ${formatDate(state.at)}`
              : writing
                ? `${COACH.name} is writing your review…`
                : 'From Stockfish’s analysis'}
          </p>
        </div>
      </div>

      <div className={cx(styles.bubble, steady && styles.steady)}>
        <div className={styles.bubbleBody} aria-live="polite">
          {headline && (
            <p className={styles.headline}>
              {mark && <MoveMark mark={mark} large />}
              <span className={styles.headlineText}>{headline}</span>
              {score && <span className={styles.score}>{score}</span>}
            </p>
          )}
          <p>{text}</p>
          {credit && (
            <p className={styles.meta}>
              Why, in {COACH.name}’s words: written by {modelLabel(credit)}
            </p>
          )}
          {steady && state?.phase === 'ai' && (
            <p className={styles.meta}>
              {COACH.name}’s words written by {modelLabel(state.model)}
            </p>
          )}
          {extra}
          {state?.phase === 'error' && (
            <p className={styles.error} role="alert">
              {state.message}
            </p>
          )}
          {notice && (
            <p className={styles.error} role="alert">
              {notice}
            </p>
          )}
        </div>
      </div>

      {children}

      {offerAi &&
        coach &&
        (coach.canAsk ? (
          <Button onClick={coach.ask} disabled={writing}>
            <Sparkles size={16} aria-hidden="true" />
            {state?.phase === 'ai' ? 'Write it again' : `Have ${COACH.name} write it`}
          </Button>
        ) : (
          <p className={styles.meta}>
            Add an AI key (Gemini is free to start) in <Link to="/preferences#coach">Preferences</Link> and{' '}
            {COACH.name} will write this review in his own words.
          </p>
        ))}
    </section>
  )
}
