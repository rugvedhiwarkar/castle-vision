import { Suspense, use } from 'react'
import { Chessboard } from '@/components/chessboard/Chessboard'
import type { Warmup } from '@/features/coordinates/progress'
import { usePuzzleLookup } from '@/features/tactics/puzzleLookup'
import { loadPuzzlePool } from '@/features/tactics/puzzlePool'
import { parseThemeQuery } from '@/features/tactics/themeQuery'
import { nextPuzzle } from '@/features/tactics/trainer/nextPuzzle'
import { gameBoard, positionBoard, puzzleBoard, type PlanBoard } from './board'
import type { PlanSession } from './plan'
import type { SessionStarts } from './usePlan'

/** The position a session starts with. The puzzles are fetched only for the sessions that need them. */
export function SessionBoard({ session, starts }: { session: PlanSession; starts: SessionStarts }) {
  if (session.kind === 'openings')
    return <Board board={starts.openings ? positionBoard(starts.openings) : null} label={session.title} />
  if (session.kind === 'game')
    return <Board board={starts.game && gameBoard(starts.game)} label={session.title} />
  return (
    <Suspense fallback={<Board board={null} label={session.title} />}>
      <PuzzleBoard session={session} starts={starts} />
    </Suspense>
  )
}

function PuzzleBoard({ session, starts }: { session: PlanSession; starts: SessionStarts }) {
  const pool = use(loadPuzzlePool())
  const lookup = usePuzzleLookup(pool)
  const waiting =
    session.kind === 'woodpecker'
      ? [starts.woodpecker ?? '']
      : session.kind === 'blunders'
        ? starts.blunders
        : null
  // Storm draws its own puzzles once it starts; the next rated one stands in for them.
  const puzzle = waiting
    ? lookup?.get(waiting.find((id) => lookup.has(id)) ?? '')
    : nextPuzzle(pool, parseThemeQuery(new URLSearchParams(session.to.split('?')[1])))
  return <Board board={puzzle ? puzzleBoard(puzzle) : null} label={session.title} />
}

/** The warm-up's empty board, with the squares that need work lit up. */
export function WarmupBoard({ warmup }: { warmup: Warmup }) {
  return (
    <Chessboard
      resizable
      orientation={warmup.settings.side === 'black' ? 'black' : 'white'}
      highlights={new Map(warmup.squares.map((square) => [square, 'centre']))}
      label="Coordinates warm-up"
    />
  )
}

/** An empty board while there is nothing to show yet. */
function Board({ board, label }: { board: PlanBoard | null; label: string }) {
  return (
    <Chessboard
      resizable
      fen={board?.fen}
      orientation={board?.side ?? 'white'}
      lastMove={board?.lastMove ? [board.lastMove.from, board.lastMove.to] : null}
      label={label}
    />
  )
}
