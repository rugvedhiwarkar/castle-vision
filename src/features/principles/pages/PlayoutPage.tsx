import { Navigate, useParams, useSearchParams } from 'react-router'
import { COURSES } from '@/features/openings/courses'
import { sideToMove } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { isPrincipleId, principleById, type PrincipleId } from '../catalogue'
import { DevelopmentCounter } from '../components/DevelopmentCounter'
import { PlayoutScreen } from '../components/PlayoutScreen'
import screen from '../components/PracticeScreen.module.css'
import { findOpeningStart, openingStartPosition, type OpeningStartPosition } from '../openingStart'
import { OPENING_PRACTICE_PATH } from '../paths'
import { OPENING_START_STOP_CP, PLAYOUT_MOVES } from '../playout'
import { useOpeningPlayout, type PlayoutWords } from '../useOpeningPlayout'

/**
 * `/opening-practice/:rule/play`: the first twelve moves against Maia, with the rule in force; or,
 * for a rule taught from a named opening, the game from that opening to its set move.
 */
export function PlayoutPage() {
  const { rule = '' } = useParams()
  const [params] = useSearchParams()
  if (!isPrincipleId(rule)) return <Navigate to={OPENING_PRACTICE_PATH} replace />
  const courseId = params.get('course')
  const chapterId = params.get('chapter')
  const chapter = courseId && chapterId ? { courseId, chapterId } : null
  const opening = findOpeningStart(COURSES, rule, chapter)
  const start = opening ? openingStartPosition(opening) : null
  const side: Color = start ? sideToMove(start.fen) : params.get('side') === 'black' ? 'black' : 'white'
  const ruleBreaker = !start && params.get('breaker') === '1'
  return (
    <Playout
      key={`${rule}:${side}:${ruleBreaker}:${chapterId ?? ''}`}
      rule={rule}
      side={side}
      ruleBreaker={ruleBreaker}
      start={start}
    />
  )
}

/** What the coach says in a game from a named opening. */
const openingWords = (start: OpeningStartPosition): PlayoutWords => ({
  start: () =>
    `Play on to move ${start.untilMove}. I’ll stop you if a move gives away what the opening gave you.`,
  checkmate: 'Checkmate! That ends the game early.',
  clean: `Move ${start.untilMove}, and not one slip. That’s how the opening turns into a plan.`,
  solved: `Move ${start.untilMove}. You needed a retry or two, and that’s how the ideas stick.`,
  drawn: 'Stalemate. The game is drawn.',
  gaveUp: 'We’ll stop here. This idea will come back for review, and the next game is a fresh start.',
})

interface PlayoutProps {
  rule: PrincipleId
  side: Color
  ruleBreaker: boolean
  start: OpeningStartPosition | null
}

function Playout({ rule, side, ruleBreaker, start }: PlayoutProps) {
  const playout = useOpeningPlayout(rule, {
    side,
    ruleBreaker,
    ...(start && {
      startFen: start.fen,
      startLastMove: start.lastMove,
      moveLimit: start.playerMoves,
      words: openingWords(start),
      stopCp: OPENING_START_STOP_CP,
    }),
  })
  const principle = principleById(rule)
  return (
    <PlayoutScreen
      playout={playout}
      side={side}
      title={`Play out: ${principle.title}`}
      goal={start?.goal ?? principle.rule}
      note={
        start ? (
          <p className={screen.rule}>
            From the {start.name}, to move {start.untilMove}, against Maia at your level.
          </p>
        ) : (
          ruleBreaker && (
            <p className={screen.rule}>
              Rule-breaker mode: now and then Maia breaks a rule for you to punish.
            </p>
          )
        )
      }
      back={{ to: OPENING_PRACTICE_PATH, label: 'Opening practice' }}
      moveLimit={start?.playerMoves ?? PLAYOUT_MOVES}
      boardLabel={`Opening play-out, you play ${side}`}
      belowBoard={<DevelopmentCounter fen={playout.board.fen} player={side} />}
    />
  )
}
