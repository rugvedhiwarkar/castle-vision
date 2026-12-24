import { useCallback, useMemo, useState, useEffect } from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Cpu,
  ExternalLink,
  FlipVertical2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Link, useParams } from 'react-router'
import { Chessboard, type BoardShape, type MovableConfig } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { ActionBar } from '@/components/ui/ActionBar'
import { Button } from '@/components/ui/Button'
import { FocusBar } from '@/components/ui/FocusBar'
import { useCompactShell } from '@/components/ui/focusBarSlot'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { AnalyseButton } from '@/features/analysis/components/AnalyseButton'
import { EvalBar } from '@/features/analysis/components/EvalBar'
import type { Score } from '@/features/analysis/engine'
import { formatScore } from '@/features/analysis/evaluation'
import { useFinishedAnalyses, useLiveAnalysis } from '@/features/analysis/useLiveAnalysis'
import { gameFacts, moveNumberOf, sanLine, type GameFacts } from '@/features/coach/facts'
import { ReviewCoach } from '@/features/coach/ReviewCoach'
import { useCoachNote } from '@/features/coach/useCoachNote'
import { useWalkthrough, type GameWalkthrough } from '@/features/coach/useWalkthrough'
import { deepestName, type OpeningNames } from '@/features/openings/openingNames'
import { useOpeningNames } from '@/features/openings/useOpeningNames'
import { OpeningCheck } from '@/features/principles/components/OpeningCheck'
import { useHotkeys } from '@/hooks/useHotkeys'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { usePersistentState } from '@/hooks/usePersistentState'
import { cx } from '@/lib/cx'
import { applyMove, isInCheck, isPromotion, legalDestinations, sideToMove } from '@/lib/chess/position'
import { opposite, type Color, type Square } from '@/lib/chess/square'
import { parseUci, toUci, type PromotionPiece } from '@/lib/chess/uci'
import { formatDate } from '@/lib/format'
import type { AskPosition } from './askViktor'
import type { Classification } from './classification'
import { markSvg } from './classificationStyle'
import { AskViktor } from './components/AskViktor'
import { EvalGraph } from './components/EvalGraph'
import { MarkSummary } from './components/MarkSummary'
import { ReviewBar, type ReviewTool } from './components/ReviewBar'
import { TOOL_KEYS } from './components/reviewKeys'
import { ReviewMoveList } from './components/ReviewMoveList'
import { GAME_LABELS, type Game } from './model'
import {
  analysisProgress,
  positionsOf,
  reviewGame,
  reviewOf,
  whiteWinPercent,
  type GameReview,
  type MoveReview,
} from './review'
import {
  captureSquare,
  commentFor,
  ERRORS,
  explainLine,
  moveComment,
  moveHeadline,
  ON_TARGET,
  phaseMarks,
  retryVerdict,
  type LineStep,
  type RetryVerdict,
} from './reviewSteps'
import { useWatchedAnalysis } from './backgroundAnalysis'
import { slipFacts, slipMoves } from './slipFacts'
import { mistakeReason, type MistakeReason } from './whyItMatters'
import {
  judgeSideMove,
  linesOf,
  playInLine,
  replayLine,
  viewOf,
  withLine,
  type PositionView,
  type SideMove,
  type SideMoveVerdict,
} from './sideLines'
import { needsReanalysis, queueAnalysis, reanalyse, sideLinesStore, useGames } from './store'
import { useRatingEstimate, type RatingEstimateState } from './useRatingEstimate'
import styles from './GameReviewPage.module.css'
import { COACH } from '@/features/coach/persona'
import { countUsage } from '@/features/usage/usage'

/** Moves of Stockfish's line played out by Explain. */
const EXPLAIN_MOVES = 6

/** One imported game: a summary first, then a move-by-move review with the coach. */
export function GameReviewPage() {
  const { gameId = '' } = useParams()
  const { status, records } = useGames()
  const game = records.find((record) => record.id === gameId)

  if (!game) {
    return (
      <div className={styles.missing}>
        <p>{status === 'loading' ? 'Loading the game…' : 'This game is not in your games any more.'}</p>
        <Link to="/games">Back to your games</Link>
      </div>
    )
  }
  return <Review key={game.id} game={game} />
}

const bookOf = (names: OpeningNames | null) => (names ? (fen: string) => names.at(fen) !== undefined : null)

/**
 * What the board shows besides the game itself, for the move at `ply`: Stockfish's line
 * played out, its best move, or the player's own try at a better move.
 */
type Detour =
  | { kind: 'explain'; ply: number; title: string; steps: readonly LineStep[]; index: number }
  | { kind: 'best'; ply: number }
  | { kind: 'retry'; ply: number; tried: { uci: string; fen: string; verdict: RetryVerdict } | null }
  /** The player's own line from the game position at `ply`, with its first `index` moves played. */
  | { kind: 'line'; ply: number; index: number }

/** How deep a live search must be before a tried move is judged on it; shallower ones still shift. */
const JUDGE_DEPTH = 14

/** Wide enough for the moves, the board with its evaluation bar, and the coach side by side. */
const THREE_COLUMNS = '(min-width: 1100px)'

/** A phone, where the coach talks over the board; keep in step with GameReviewPage.module.css. */
const ONE_COLUMN = '(max-width: 639px)'

function Review({ game }: { game: Game }) {
  useEffect(() => countUsage('review-opened', ''), [])
  useWatchedAnalysis(game.id)
  const threeColumns = useMediaQuery(THREE_COLUMNS)
  const oneColumn = useMediaQuery(ONE_COLUMN)
  const compact = useCompactShell()
  const fens = useMemo(() => positionsOf(game), [game])
  const names = useOpeningNames()
  const review = useMemo(() => {
    const isBook = bookOf(names)
    // Book moves need the opening names; until they load, the cached review stands in.
    return isBook ? reviewGame(game, { isBook }) : reviewOf(game)
  }, [game, names])
  const [ply, setPly] = useState(0)
  const [stepping, setStepping] = useState(false)
  const [detour, setDetour] = useState<Detour | null>(null)
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [orientation, setOrientation] = useState<Color>(game.playerColor ?? 'white')
  const last = fens.length - 1
  const clamp = (target: number) => Math.min(last, Math.max(0, target))
  const go = (target: number) => {
    setDetour(null)
    setPendingPromotion(null)
    setPly(clamp(target))
  }
  /** Relative steps read the latest position, so quick key repeats all count. */
  const step = (delta: number) => {
    setDetour(null)
    setPendingPromotion(null)
    setPly((current) => clamp(current + delta))
  }
  const startReview = () => {
    setStepping(true)
    go(0)
  }

  const facts = useMemo(() => {
    if (!review) return null
    const opening = names ? (deepestName(names, fens.slice(0, 30))?.name ?? null) : null
    return gameFacts(game, review, opening, GAME_LABELS[game.timeClass])
  }, [game, review, names, fens])

  const move: MoveReview | undefined = review?.moves[ply - 1]
  const active = detour?.ply === ply ? detour : null
  const explaining = active?.kind === 'explain' ? active : null

  // Free moves: the player's own line from the shown position (docs/plans/community-and-coach.md, Part 1).
  const [savedLines, setSavedLines] = usePersistentState(sideLinesStore)
  const lines = useMemo(() => linesOf(savedLines, game.id), [savedLines, game.id])
  const sideRows = useMemo(
    () =>
      [...lines]
        .toSorted(([a], [b]) => a - b)
        .map(([from, ucis]) => ({
          ply: from,
          sans: replayLine(fens[from] ?? game.startFen, ucis).map((entry) => entry.san),
        })),
    [lines, fens, game.startFen],
  )
  const lineMoves = useMemo(
    () => replayLine(fens[ply] ?? game.startFen, lines.get(ply) ?? []),
    [lines, fens, ply, game.startFen],
  )
  const sideLine = active?.kind === 'line' ? active : null
  const lineIndex = sideLine ? Math.min(sideLine.index, lineMoves.length) : 0
  const sideMove: SideMove | undefined = sideLine ? lineMoves[lineIndex - 1] : undefined
  /** Free moves belong to the step-through, from the game's positions or the player's line. */
  const free = stepping && review !== null && (active === null || sideLine !== null)

  // Stockfish's view of the line's positions: the one on the board as it searches, the others from
  // finished searches. The position before a move is searched first when nothing is known of it.
  const finishedAnalysis = useFinishedAnalyses(2)
  const gameView = (at: number): PositionView | null => {
    const position = game.analysis?.positions[at]
    return position ? { score: position.score, pv: position.pv, second: position.second ?? null } : null
  }
  const viewBefore = sideMove
    ? ((lineIndex === 1 ? gameView(ply) : null) ?? viewOf(finishedAnalysis(sideMove.fenBefore)))
    : null
  const analysedFen = sideMove ? (viewBefore ? sideMove.fen : sideMove.fenBefore) : null
  const live = useLiveAnalysis(analysedFen ?? game.startFen, { enabled: analysedFen !== null, lines: 2 })
  const deepEnough = live.analysis !== null && (live.analysis.done || live.analysis.depth >= JUDGE_DEPTH)
  const viewAfter =
    sideMove && analysedFen === sideMove.fen && deepEnough
      ? viewOf(live.analysis)
      : sideMove
        ? viewOf(finishedAnalysis(sideMove.fen))
        : null
  /** The score shown while Stockfish is still searching the position on the board. */
  const liveScore = sideMove && analysedFen === sideMove.fen ? (viewOf(live.analysis)?.score ?? null) : null
  const verdict: SideMoveVerdict | null =
    sideMove && viewBefore && viewAfter ? judgeSideMove(sideMove, viewBefore, viewAfter.score) : null

  const openLine = (from: number, index: number) => {
    setStepping(true)
    setPendingPromotion(null)
    setPly(clamp(from))
    setDetour({ kind: 'line', ply: from, index })
  }
  const stepSide = (delta: number) => {
    if (!sideLine) return
    const index = lineIndex + delta
    if (index <= 0) setDetour(null)
    else if (index <= lineMoves.length) setDetour({ ...sideLine, index })
  }
  const deleteLine = () => {
    setSavedLines((saved) => withLine(saved, game.id, ply, []))
    setDetour(null)
  }

  const stepLine = (delta: number) => {
    if (!explaining) return
    const index = explaining.index + delta
    if (index < 0 || index >= explaining.steps.length) return
    setDetour({ ...explaining, index })
  }

  useHotkeys((event) => {
    const actions: Record<string, () => void> = explaining
      ? { ArrowLeft: () => stepLine(-1), ArrowRight: () => stepLine(1), Escape: () => setDetour(null) }
      : sideLine
        ? { ArrowLeft: () => stepSide(-1), ArrowRight: () => stepSide(1), Escape: () => setDetour(null) }
        : {
            ArrowLeft: () => step(-1),
            ArrowRight: () => step(1),
            ArrowUp: () => go(0),
            Home: () => go(0),
            ArrowDown: () => go(last),
            End: () => go(last),
          }
    const action = actions[event.key]
    if (action) {
      event.preventDefault()
      action()
    } else if (event.key === 'f') {
      setOrientation(opposite)
    }
  })

  const retry = active?.kind === 'retry' ? active : null
  const tryMove = useCallback(
    (uci: string) => {
      if (!retry || !move) return
      const applied = applyMove(move.fenBefore, parseUci(uci))
      if (!applied) return
      setDetour({ ...retry, tried: { uci, fen: applied.fen, verdict: retryVerdict(move, uci) } })
    },
    [retry, move],
  )
  /** Where a free move is played from: the line's shown position, or the game's. */
  const freeFen = sideMove?.fen ?? fens[ply] ?? game.startFen
  const playFree = (uci: string) => {
    const index = sideLine ? lineIndex : 0
    const next = playInLine(
      lineMoves.map((entry) => entry.uci),
      index,
      uci,
    )
    if (next.index === index) return
    setSavedLines((saved) => withLine(saved, game.id, ply, next.ucis))
    setDetour({ kind: 'line', ply, index: next.index })
  }
  const onBoardMove = (from: Square, to: Square) => {
    const fromFen = retry && move ? move.fenBefore : freeFen
    if (!(retry && move) && !free) return
    if (isPromotion(fromFen, from, to)) setPendingPromotion({ from, to })
    else if (retry) tryMove(toUci({ from, to }))
    else playFree(toUci({ from, to }))
  }
  const promote = (piece: PromotionPiece) => {
    if (!pendingPromotion) return
    setPendingPromotion(null)
    const uci = toUci({ ...pendingPromotion, promotion: piece })
    if (retry) tryMove(uci)
    else playFree(uci)
  }

  const board = boardView({
    game,
    fens,
    ply,
    move,
    detour: active,
    line: sideMove ? { move: sideMove, mark: verdict?.classification ?? null } : null,
    free,
  })

  // Ask the coach about whatever is on the board: a game position or the player's own line.
  const askPosition: AskPosition = {
    fen: board.fen,
    owner: game.playerColor,
    last: sideMove
      ? {
          san: sideMove.san,
          by: sideToMove(sideMove.fenBefore),
          mark: verdict?.classification ?? null,
          better: verdict?.best ? { san: verdict.best.san, line: [verdict.best.san] } : null,
          comment: verdict ? commentFor(verdict.classification, verdict.best?.san ?? null) : null,
        }
      : active === null && move
        ? {
            san: move.san,
            by: move.color,
            mark: move.classification,
            better: move.best ? { san: move.best.san, line: sanLine(move.fenBefore, move.best.pv, 6) } : null,
            comment: moveComment(move),
          }
        : null,
  }
  const marks = review?.moves.map((entry) => entry.classification) ?? game.moves.map(() => null)
  const judgements = review?.moves.map((entry) => entry.judgement) ?? game.moves.map(() => null)
  const whiteWinPercents = (game.analysis?.positions ?? fens.map(() => null)).map((entry) =>
    entry ? whiteWinPercent(entry.score) : null,
  )
  const firstMoveNumber = Number.parseInt(game.startFen.split(' ')[5] ?? '1', 10) || 1
  const summary = review !== null && !stepping
  const askCoach = review && !summary ? <AskViktor gameId={game.id} position={askPosition} /> : null
  /** Choosing a move on the graph or in the list starts the step-through there. */
  const stepTo = (target: number) => {
    setStepping(true)
    go(target)
  }

  const chessboard = (
    <Chessboard
      resizable
      fen={board.fen}
      orientation={orientation}
      turnColor={sideToMove(board.fen)}
      check={isInCheck(board.fen)}
      lastMove={board.lastMove}
      shapes={board.shapes}
      movable={board.movable}
      onMove={onBoardMove}
      label="Game review board"
      overlay={
        pendingPromotion && (
          <PromotionPicker
            color={retry && move ? move.color : sideToMove(freeFen)}
            onSelect={promote}
            onCancel={() => setPendingPromotion(null)}
          />
        )
      }
    />
  )
  const graph = (
    <EvalGraph
      whiteWinPercents={whiteWinPercents}
      judgements={[null, ...judgements]}
      shownPly={ply}
      onSelect={stepTo}
    />
  )
  const header = (
    <header className={styles.header}>
      {!compact && (
        <>
          <Link to="/games" className={styles.back} aria-label="Your Games" title="Your Games">
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
          <h1 className={styles.title}>
            {game.white.name} <span className={styles.vs}>vs</span> {game.black.name}
          </h1>
        </>
      )}
      <p className={styles.meta}>
        {game.url && (
          <>
            <a className={styles.link} href={game.url} target="_blank" rel="noreferrer">
              View online
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            {' · '}
          </>
        )}
        {game.result} · {GAME_LABELS[game.timeClass]}
        {game.timeControl && ` (${game.timeControl})`}
        {game.playedAt > 0 && ` · ${formatDate(game.playedAt)}`}
        {game.termination && ` · ${game.termination}`}
      </p>
    </header>
  )
  const coached = review ? (
    <CoachedReview
      game={game}
      review={review}
      factsKey={`review:${game.id}:${game.analysis?.completedAt ?? 0}`}
      facts={facts}
      summary={summary}
      ply={ply}
      last={last}
      move={move}
      detour={active}
      onStart={startReview}
      onSummary={() => setStepping(false)}
      onGo={go}
      onDetour={setDetour}
      onStepLine={stepLine}
      line={
        sideLine && sideMove
          ? { moves: lineMoves, index: lineIndex, verdict, score: viewAfter?.score ?? liveScore }
          : null
      }
      onLineStep={stepSide}
      onLineSelect={(index) => openLine(ply, index)}
      onLineDelete={deleteLine}
    />
  ) : (
    <div className={styles.pending}>
      {game.analysisWanted ? (
        <>
          <p>Stockfish is analysing this game in the background.</p>
          <ProgressBar value={analysisProgress(game)} label="Analysis progress" />
        </>
      ) : (
        <>
          <p>This game was imported for later and has not been analysed.</p>
          <Button variant="primary" onClick={() => void queueAnalysis([game.id])}>
            <Cpu size={16} aria-hidden="true" />
            Analyse it now
          </Button>
        </>
      )}
    </div>
  )
  const moveList = (
    <ReviewMoveList
      sans={game.sans}
      marks={marks}
      whiteStarts={sideToMove(game.startFen) === 'white'}
      firstMoveNumber={firstMoveNumber}
      shownPly={ply}
      onSelect={stepTo}
      sideLines={sideRows}
      shownSide={sideLine ? { ply, index: lineIndex } : null}
      onSelectSide={openLine}
      className={styles.moves}
    />
  )
  const moveButtons = (
    <div className={styles.nav} role="group" aria-label="Move through the game">
      <button type="button" aria-label="First position" disabled={ply === 0} onClick={() => go(0)}>
        <ChevronsLeft size={18} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Previous move" disabled={ply === 0} onClick={() => step(-1)}>
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Next move" disabled={ply === last} onClick={() => step(1)}>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Last move" disabled={ply === last} onClick={() => go(last)}>
        <ChevronsRight size={18} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Flip the board" onClick={() => setOrientation(opposite)}>
        <FlipVertical2 size={18} aria-hidden="true" />
      </button>
    </div>
  )
  const analyse = (
    <AnalyseButton
      className={styles.analyse}
      label="Analyse"
      aria-label="Explore this position with Stockfish"
      title={`${game.white.name} vs ${game.black.name}`}
      game={() => {
        const tried = lineMoves.slice(0, lineIndex).map((entry) => entry.uci)
        return {
          fen: game.startFen,
          moves: [...game.moves.slice(0, ply), ...tried],
          ply: ply + tried.length,
          orientation,
        }
      }}
    />
  )

  if (threeColumns) {
    return (
      <div className={cx(styles.layout, styles.three)}>
        <aside className={styles.side} aria-label="Moves">
          {header}
          {moveList}
          {moveButtons}
        </aside>
        <section className={styles.boardWithBar} aria-label="Game board">
          <div className={styles.boardBox}>{chessboard}</div>
          <EvalBar
            score={
              sideMove ? (viewAfter?.score ?? liveScore) : (game.analysis?.positions[ply]?.score ?? null)
            }
            orientation={orientation}
          />
        </section>
        <aside className={styles.side} aria-label="Review">
          {coached}
          {askCoach}
          {graph}
          {analyse}
        </aside>
      </div>
    )
  }

  return (
    <div className={styles.layout}>
      <FocusBar
        back={{ to: '/games', label: 'Your Games' }}
        title={`${game.white.name} vs ${game.black.name}`}
        progress={!summary && review !== null && `${ply}/${last}`}
      />
      {oneColumn && (
        <aside className={styles.panel} aria-label="Review">
          {summary && header}
          {coached}
        </aside>
      )}
      <section className={styles.stage} aria-label="Game board">
        {chessboard}
        {graph}
      </section>

      <aside className={styles.panel} aria-label={oneColumn ? 'Moves' : 'Review'}>
        {!oneColumn && header}
        {!oneColumn && coached}
        {askCoach}
        {!summary && (
          <>
            {moveList}
            <div className={styles.controls}>
              {moveButtons}
              {analyse}
            </div>
          </>
        )}
      </aside>
    </div>
  )
}

interface BoardView {
  fen: string
  lastMove: readonly [Square, Square] | null
  shapes: BoardShape[]
  movable: MovableConfig | null
}

const fromTo = (uci: string | undefined): readonly [Square, Square] | null => {
  if (!uci) return null
  const { from, to } = parseUci(uci)
  return [from, to]
}

function arrow(uci: string | undefined, brush: BoardShape['brush']): BoardShape[] {
  if (!uci) return []
  const { from, to } = parseUci(uci)
  return [{ orig: from, dest: to, brush }]
}

const markAt = (uci: string, mark: Parameters<typeof markSvg>[0]): BoardShape => ({
  orig: uci.slice(2, 4) as Square,
  svg: markSvg(mark),
})

/** The board for the shown move, or for the detour taken from it. */
/** Every legal move for the side to move in `fen`. */
const movableAt = (fen: string): MovableConfig => ({ color: sideToMove(fen), dests: legalDestinations(fen) })

function boardView({
  game,
  fens,
  ply,
  move,
  detour,
  line,
  free,
}: {
  game: Game
  fens: readonly string[]
  ply: number
  move: MoveReview | undefined
  detour: Detour | null
  /** The shown move of the player's own line, with its mark once Stockfish has judged it. */
  line: { move: SideMove; mark: Classification | null } | null
  /** Whether the player may make free moves here. */
  free: boolean
}): BoardView {
  if (line) {
    return {
      fen: line.move.fen,
      lastMove: fromTo(line.move.uci),
      shapes: line.mark ? [markAt(line.move.uci, line.mark)] : [],
      movable: free ? movableAt(line.move.fen) : null,
    }
  }
  if (detour?.kind === 'explain') {
    const shown = detour.steps[detour.index]
    if (shown) return { fen: shown.fen, lastMove: fromTo(shown.uci), shapes: [], movable: null }
  }
  if (move && detour?.kind === 'best' && move.best) {
    const after = applyMove(move.fenBefore, parseUci(move.best.uci))
    return {
      fen: after?.fen ?? move.fenBefore,
      lastMove: fromTo(move.best.uci),
      shapes: [markAt(move.best.uci, 'best')],
      movable: null,
    }
  }
  if (move && detour?.kind === 'retry') {
    const { tried } = detour
    if (!tried) {
      return {
        fen: move.fenBefore,
        lastMove: null,
        shapes: [],
        movable: { color: move.color, dests: legalDestinations(move.fenBefore) },
      }
    }
    const mark = tried.verdict === 'best' ? 'best' : tried.verdict === 'good' ? 'excellent' : 'mistake'
    return { fen: tried.fen, lastMove: fromTo(tried.uci), shapes: [markAt(tried.uci, mark)], movable: null }
  }
  const fen = fens[ply] ?? game.startFen
  if (!move)
    return { fen, lastMove: fromTo(game.moves[ply - 1]), shapes: [], movable: free ? movableAt(fen) : null }
  // The better move after a slip; Stockfish's punishing reply after an opponent's error.
  const opponents = game.playerColor !== null && move.color !== game.playerColor
  const hints = ON_TARGET.has(move.classification)
    ? []
    : opponents && ERRORS.has(move.classification)
      ? arrow(move.best?.uci, 'blue')
      : arrow(move.best?.uci, 'green')
  return {
    fen,
    lastMove: fromTo(move.uci),
    shapes: [...hints, markAt(move.uci, move.classification)],
    movable: free ? movableAt(fen) : null,
  }
}

interface CoachedReviewProps {
  game: Game
  review: GameReview
  factsKey: string
  /** Null when the owner's side is unknown: Stockfish's comments stand alone then. */
  facts: GameFacts | null
  summary: boolean
  ply: number
  last: number
  move: MoveReview | undefined
  detour: Detour | null
  onStart: () => void
  onSummary: () => void
  onGo: (ply: number) => void
  onDetour: (detour: Detour | null) => void
  onStepLine: (delta: number) => void
  /** The player's own line on the board, if one is open. */
  line: SideLineState | null
  onLineStep: (delta: number) => void
  onLineSelect: (index: number) => void
  onLineDelete: () => void
}

interface SideLineState {
  moves: readonly SideMove[]
  /** How many of its moves are on the board. */
  index: number
  verdict: SideMoveVerdict | null
  /** Stockfish's score after the shown move, once it has one. */
  score: Score | null
}

/** Without the owner's side there is no story to tell, only Stockfish's marks. */
const NO_COACH_INTRO =
  'Stockfish has marked every move of this game. Press Start review to go through them one by one.'

/** The starting position in the step-through, when there is no walkthrough to introduce it. */
const START_TEXT =
  'The starting position. Press Next to go through the game move by move, or move a piece to try your own line.'

function CoachedReview(props: CoachedReviewProps) {
  return props.facts ? (
    <WithWalkthrough {...props} facts={props.facts} />
  ) : (
    <ReviewBody {...props} coach={null} />
  )
}

function WithWalkthrough(props: CoachedReviewProps & { facts: GameFacts }) {
  const coach = useWalkthrough(props.factsKey, props.facts)
  return <ReviewBody {...props} coach={coach} />
}

/** The summary, or the shown move, with the review's buttons. */
function ReviewBody(props: CoachedReviewProps & { coach: GameWalkthrough | null }) {
  const { game, review, summary, coach } = props
  const estimate = useRatingEstimate(game, review)
  const phases = useMemo(
    () => ({ white: phaseMarks(review, 'white'), black: phaseMarks(review, 'black') }),
    [review],
  )
  const scores = useMemo(
    () => game.analysis?.positions.map((position) => position?.score ?? null) ?? null,
    [game.analysis],
  )

  if (summary) {
    return (
      <>
        <ReviewCoach
          coach={coach}
          mark={null}
          headline={null}
          score={null}
          text={coach?.walkthrough.intro ?? NO_COACH_INTRO}
          offerAi
        >
          <ActionBar label="Review controls">
            <Button variant="primary" onClick={props.onStart}>
              Start review
              <ChevronRight size={16} aria-hidden="true" />
            </Button>
          </ActionBar>
        </ReviewCoach>
        <MarkSummary
          review={review}
          names={{ white: game.white.name, black: game.black.name }}
          you={game.playerColor}
          phases={phases}
          ratings={estimate?.phase === 'done' ? estimate.ratings : null}
        />
        {game.playerColor && (
          <OpeningCheck
            startFen={game.startFen}
            moves={game.moves}
            sans={game.sans}
            color={game.playerColor}
            scores={scores}
          />
        )}
        {estimate && estimate.phase !== 'done' && <EstimateStatus estimate={estimate} />}
        {needsReanalysis(game) && (
          <div className={styles.pending}>
            <p>
              This game was analysed before great moves were spotted. Analyse it again to see them (about a
              minute and a half).
            </p>
            <Button onClick={() => void reanalyse([game.id])}>
              <RefreshCw size={16} aria-hidden="true" />
              Analyse again
            </Button>
          </div>
        )}
      </>
    )
  }
  return <MoveStep {...props} />
}

function EstimateStatus({ estimate }: { estimate: Exclude<RatingEstimateState, { phase: 'done' }> }) {
  switch (estimate.phase) {
    case 'running':
      return (
        <div className={styles.pending}>
          <p>Maia is estimating each player’s game rating…</p>
          <ProgressBar value={estimate.progress} label="Game rating estimate" />
        </div>
      )
    case 'waiting':
      return (
        <div className={styles.pending}>
          <p>
            Maia can estimate the rating each player played at in this game. It loads Maia first (44 MB,
            once).
          </p>
          <Button onClick={estimate.start}>Estimate game ratings</Button>
        </div>
      )
    case 'error':
      return (
        <div className={styles.pending}>
          <p className={styles.error}>The game rating could not be estimated: {estimate.message}</p>
          <Button onClick={estimate.retry}>Try again</Button>
        </div>
      )
  }
}

/** The line after the move at `ply`, as Explain plays it out; empty after the last move. */
function lineAfter(review: GameReview, move: MoveReview): LineStep[] {
  const next = review.moves[move.ply]
  if (!next) return []
  return explainLine(next.fenBefore, next.line, {
    limit: EXPLAIN_MOVES,
    score: next.before,
    previousCapture: captureSquare(move),
  })
}

/** Why a slip mattered, from the positions in Stockfish's line after it and after its own choice. */
function slipReason(
  review: GameReview,
  move: MoveReview,
  explain: readonly LineStep[],
  best: readonly LineStep[],
  owner: Color | null,
): MistakeReason {
  const fenAfter =
    review.moves[move.ply]?.fenBefore ?? applyMove(move.fenBefore, parseUci(move.uci))?.fen ?? ''
  const better = move.best ? applyMove(move.fenBefore, parseUci(move.best.uci)) : null
  const first = explain[0]
  return mistakeReason({
    san: move.san,
    color: move.color,
    fenBefore: move.fenBefore,
    fenAfter,
    endAfter: explain.at(-1)?.fen ?? fenAfter,
    best:
      move.best && better
        ? { san: move.best.san, fenAfter: better.fen, end: best.at(-1)?.fen ?? better.fen }
        : null,
    reply: first ? { san: first.san, uci: first.uci, fenAfter: first.fen } : null,
    owner,
  })
}

function bestLine(review: GameReview, move: MoveReview): LineStep[] {
  if (!move.best) return []
  const previous = review.moves[move.ply - 2]
  return explainLine(move.fenBefore, move.best.pv, {
    limit: EXPLAIN_MOVES,
    score: move.before,
    previousCapture: previous ? captureSquare(previous) : null,
  })
}

const RETRY_TEXT: Readonly<Record<RetryVerdict, string>> = {
  best: 'Exactly: that is Stockfish’s move.',
  good: 'Good: that works too, though Stockfish preferred another move.',
  wrong: 'Not this one. Try again, or press Best (B) to see Stockfish’s move.',
}

function MoveStep({
  review,
  ply,
  last,
  move,
  detour,
  coach,
  game,
  factsKey,
  onSummary,
  onGo,
  onDetour,
  onStepLine,
  line,
  onLineStep,
  onLineSelect,
  onLineDelete,
}: CoachedReviewProps & { coach: GameWalkthrough | null }) {
  const walkthrough = coach?.walkthrough ?? null
  const slip = useCoachNote(`${factsKey}:slip:${ply}`)
  const moments = useMemo(
    () => new Map(walkthrough?.moments.map((moment) => [moment.ply, moment.text])),
    [walkthrough],
  )

  const explain = move ? lineAfter(review, move) : []
  const better = move ? bestLine(review, move) : []
  const explaining = detour?.kind === 'explain' ? detour : null
  const own = move !== undefined && (game.playerColor === null || move.color === game.playerColor)

  // Explain plays a line out on the board: Stockfish's best line while Best is shown.
  const explainSteps = detour?.kind === 'best' ? better : explain
  const explainTitle = detour?.kind === 'best' ? `Why ${move?.best?.san ?? ''}` : `After ${move?.san ?? ''}`
  const tools = {
    explain: {
      available: explaining !== null || explainSteps.length > 0,
      active: explaining !== null,
      toggle: () =>
        onDetour(
          explaining ? null : { kind: 'explain', ply, title: explainTitle, steps: explainSteps, index: 0 },
        ),
    },
    best: {
      available: move?.best != null && !ON_TARGET.has(move.classification),
      active: detour?.kind === 'best',
      toggle: () => onDetour(detour?.kind === 'best' ? null : { kind: 'best', ply }),
    },
    retry: {
      available: own && move !== undefined && ERRORS.has(move.classification) && move.best !== null,
      active: detour?.kind === 'retry',
      toggle: () => onDetour(detour?.kind === 'retry' ? null : { kind: 'retry', ply, tried: null }),
    },
  } satisfies Record<string, ReviewTool>

  useHotkeys((event) => {
    const key = event.key.toLowerCase()
    const tool = key === TOOL_KEYS.explain ? tools.explain : key === TOOL_KEYS.best ? tools.best : null
    if (!tool?.available) return
    event.preventDefault()
    tool.toggle()
  })

  // While Explain is on, ‹ and Next step through Stockfish's line; past its end lies the game.
  // The player's own line is stepped the same way.
  const atLineEnd = explaining !== null && explaining.index >= explaining.steps.length - 1
  const atSideEnd = line !== null && line.index >= line.moves.length
  const bar = (
    <ReviewBar
      back={
        explaining
          ? { label: 'Previous step', disabled: explaining.index === 0, onClick: () => onStepLine(-1) }
          : line
            ? {
                label: line.index === 1 ? 'Back to the game' : 'Previous step',
                disabled: false,
                onClick: () => onLineStep(-1),
              }
            : { label: 'Previous move', disabled: ply === 0, onClick: () => onGo(ply - 1) }
      }
      next={
        explaining
          ? {
              label: atLineEnd ? 'Back to the game' : 'Next step',
              disabled: false,
              onClick: () => (atLineEnd ? onDetour(null) : onStepLine(1)),
            }
          : line
            ? {
                label: atSideEnd ? 'Back to the game' : 'Next step',
                disabled: false,
                onClick: () => (atSideEnd ? onDetour(null) : onLineStep(1)),
              }
            : { label: 'Next move', disabled: ply === last, onClick: () => onGo(ply + 1) }
      }
      {...tools}
      onSummary={onSummary}
    />
  )

  if (line) {
    const shown = line.moves[line.index - 1]
    return (
      <ReviewCoach
        steady
        coach={coach}
        mark={line.verdict?.classification ?? null}
        headline={shown ? `Your move: ${shown.san}` : 'Your line'}
        score={line.score ? formatScore(line.score) : null}
        text={
          line.verdict
            ? commentFor(line.verdict.classification, line.verdict.best?.san ?? null)
            : 'Stockfish is looking at your move…'
        }
        extra={
          <>
            <ol className={styles.line} aria-label="Moves of your line">
              {line.moves.map((entry, index) => (
                <li key={entry.fen}>
                  <button
                    type="button"
                    className={index === line.index - 1 ? styles.lineCurrent : undefined}
                    aria-current={index === line.index - 1 ? 'step' : undefined}
                    onClick={() => onLineSelect(index + 1)}
                  >
                    {entry.san}
                  </button>
                </li>
              ))}
            </ol>
            <Button className={styles.inlineAction} onClick={onLineDelete}>
              <Trash2 size={16} aria-hidden="true" />
              Delete this line
            </Button>
          </>
        }
      >
        {bar}
      </ReviewCoach>
    )
  }

  if (!move) {
    return (
      <ReviewCoach
        steady
        coach={coach}
        mark={null}
        headline={null}
        score={null}
        text={walkthrough?.intro ?? START_TEXT}
      >
        {bar}
      </ReviewCoach>
    )
  }

  if (explaining) {
    const shown = explaining.steps[explaining.index]
    return (
      <ReviewCoach
        steady
        coach={coach}
        mark={null}
        headline={explaining.title}
        score={null}
        text={shown?.text ?? ''}
        extra={
          <ol className={styles.line} aria-label="Stockfish’s line">
            {explaining.steps.map((entry, index) => (
              <li key={entry.fen}>
                <button
                  type="button"
                  className={index === explaining.index ? styles.lineCurrent : undefined}
                  aria-current={index === explaining.index ? 'step' : undefined}
                  onClick={() => onDetour({ ...explaining, index })}
                >
                  {entry.san}
                </button>
              </li>
            ))}
          </ol>
        }
      >
        {bar}
      </ReviewCoach>
    )
  }

  if (detour?.kind === 'best' && move.best) {
    const continuation = sanLine(move.fenBefore, move.best.pv, 4)
    return (
      <ReviewCoach
        steady
        coach={coach}
        mark="best"
        headline={`${move.best.san} is best`}
        score={formatScore(move.before)}
        text={`Instead of ${move.san}, Stockfish plays ${move.best.san}${continuation.length > 1 ? `, expecting ${continuation.slice(1).join(' ')}` : ''}.`}
      >
        {bar}
      </ReviewCoach>
    )
  }

  if (detour?.kind === 'retry') {
    const { tried } = detour
    return (
      <ReviewCoach
        steady
        coach={coach}
        mark={
          tried
            ? tried.verdict === 'wrong'
              ? 'mistake'
              : tried.verdict === 'best'
                ? 'best'
                : 'excellent'
            : null
        }
        headline={`Find a better move than ${move.san}`}
        score={null}
        text={
          tried
            ? RETRY_TEXT[tried.verdict]
            : `${move.color === 'white' ? 'White' : 'Black'} to move. Play your move on the board.`
        }
        extra={
          tried?.verdict === 'wrong' && (
            <Button className={styles.inlineAction} onClick={() => onDetour({ ...detour, tried: null })}>
              <RotateCcw size={16} aria-hidden="true" />
              Try again
            </Button>
          )
        }
      >
        {bar}
      </ReviewCoach>
    )
  }

  const reason = ERRORS.has(move.classification)
    ? slipReason(review, move, explain, better, game.playerColor)
    : null
  // Positional slips, where the board shows no concrete reason, are Claude's to explain.
  const question =
    reason?.kind === 'activity' && coach && game.playerColor
      ? slipFacts({
          moveNumber: moveNumberOf(game, move),
          move,
          owner: game.playerColor,
          fenAfter: review.moves[move.ply]?.fenBefore ?? move.fenBefore,
          playedLine: explain,
          bestLine: better,
        })
      : null
  const moment = moments.get(ply)
  const text = [
    moment ?? moveComment(move),
    (question && slip.note?.text) ?? reason?.text,
    ply === last ? (walkthrough?.closing ?? null) : null,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <ReviewCoach
      steady
      coach={coach}
      mark={move.classification}
      headline={moveHeadline(move)}
      score={formatScore(move.after)}
      text={text}
      notice={question ? slip.error : null}
      credit={question ? (slip.note?.model ?? null) : null}
      extra={
        question &&
        coach?.canAsk &&
        !slip.note && (
          <Button
            className={styles.inlineAction}
            onClick={() => slip.ask({ facts: question, allowedMoves: slipMoves(question) })}
            disabled={slip.writing}
          >
            <Sparkles size={16} aria-hidden="true" />
            {slip.writing ? `${COACH.name} is thinking…` : `Ask ${COACH.name} why`}
          </Button>
        )
      }
    >
      {bar}
    </ReviewCoach>
  )
}
