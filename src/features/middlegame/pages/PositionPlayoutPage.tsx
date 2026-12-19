import { Chess } from 'chess.js'
import { Navigate, useSearchParams } from 'react-router'
import { afterPractice } from '@/features/cards/conceptCards'
import { findCourse } from '@/features/openings/courses'
import { coursePath } from '@/features/openings/paths'
import { PlayoutScreen } from '@/features/principles/components/PlayoutScreen'
import { useOpeningPlayout, type PlayoutWords } from '@/features/principles/useOpeningPlayout'
import { sideToMove } from '@/lib/chess/position'
import { middlegameCardsStore } from '../persistence'

const MIN_MOVES = 1
const MAX_MOVES = 40

const isLegalFen = (fen: string): boolean => {
  try {
    return new Chess(fen).moves().length > 0
  } catch {
    return false
  }
}

const WORDS: PlayoutWords = {
  start: () => 'Play it out against Maia. I’ll stop the game if a move gives the position away.',
  checkmate: 'Checkmate! The position gave you that, and you took it.',
  clean: 'You played it through without a slip. That’s how it’s done.',
  solved: 'Played through. You needed a retry or two, and that’s how the ideas stick.',
  drawn: 'Stalemate. The game is drawn.',
  gaveUp: 'We’ll stop here. This idea will come back for review, and the next game is a fresh start.',
}

/**
 * `/position-playout?fen=…&moves=…`: a game against Maia from a lesson's position, to a set number
 * of moves (docs/plans/middlegame-course.md, "Play-out mode"). Stockfish judges every move; the
 * player takes the side to move.
 */
export function PositionPlayoutPage() {
  const [params] = useSearchParams()
  const fen = params.get('fen') ?? ''
  const moves = Number(params.get('moves') ?? 12)
  if (!isLegalFen(fen) || !Number.isInteger(moves) || moves < MIN_MOVES || moves > MAX_MOVES)
    return <Navigate to="/courses" replace />
  return (
    <Playout
      key={`${fen}:${moves}`}
      fen={fen}
      moves={moves}
      courseId={params.get('course')}
      chapterId={params.get('chapter')}
    />
  )
}

interface PlayoutProps {
  fen: string
  moves: number
  courseId: string | null
  chapterId: string | null
}

function Playout({ fen, moves, courseId, chapterId }: PlayoutProps) {
  const course = courseId ? findCourse(courseId) : undefined
  const chapter = course?.chapters.find((candidate) => candidate.id === chapterId)
  const card = chapter?.middlegame?.rules?.[0]
  const side = sideToMove(fen)
  const playout = useOpeningPlayout(null, {
    side,
    ruleBreaker: false,
    startFen: fen,
    moveLimit: moves,
    words: WORDS,
    onGrade: (grade) => {
      if (card)
        middlegameCardsStore.set((cards) => afterPractice(cards, card, grade === 'missed', Date.now()))
    },
  })
  return (
    <PlayoutScreen
      playout={playout}
      side={side}
      title={chapter ? `Play out: ${chapter.title}` : 'Play it out'}
      goal={chapter?.middlegame?.playout?.goal ?? 'Keep what the position gives you.'}
      back={
        course ? { to: coursePath(course.id), label: course.title } : { to: '/courses', label: 'Courses' }
      }
      moveLimit={moves}
      boardLabel={`Play-out from a position, you play ${side}`}
    />
  )
}
