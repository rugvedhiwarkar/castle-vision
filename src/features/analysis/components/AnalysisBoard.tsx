import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, FlipVertical2 } from 'lucide-react'
import { Chessboard, type BoardShape, type MovableConfig } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { useHotkeys } from '@/hooks/useHotkeys'
import { usePersistentState } from '@/hooks/usePersistentState'
import { isInCheck, isPromotion, legalDestinations, sideToMove } from '@/lib/chess/position'
import { opposite, type Color, type Square } from '@/lib/chess/square'
import { parseUci, toUci, type PromotionPiece } from '@/lib/chess/uci'
import { analysisSettingsStore, type AnalysisSettings } from '../persistence'
import {
  back,
  createTree,
  currentNode,
  forward,
  goTo,
  play,
  toEnd,
  toStart,
  type AnalysisTree,
} from '../tree'
import { useLiveAnalysis } from '../useLiveAnalysis'
import { EngineLines } from './EngineLines'
import { EvalBar } from './EvalBar'
import { MoveTree } from './MoveTree'
import styles from './AnalysisBoard.module.css'

/** What to analyse: a starting position, optionally the moves that followed and where to begin. */
export interface AnalysisGame {
  fen: string
  /** Moves from `fen` in UCI notation, e.g. a game or a puzzle's solution. */
  moves?: readonly string[]
  /** How many of `moves` to show played at first (default: none). */
  ply?: number
  /** The side at the bottom; defaults to the side to move in the first position shown. */
  orientation?: Color
}

/**
 * A board for exploring a position with Stockfish: free moves for both sides, variations,
 * an evaluation bar, the engine's best lines and its best move as an arrow.
 */
interface AnalysisBoardProps {
  game: AnalysisGame
  /** Extra controls at the foot of the side panel, such as the page's position loader. */
  children?: ReactNode
}

export function AnalysisBoard({ game, children }: AnalysisBoardProps) {
  const [tree, setTree] = useState<AnalysisTree>(() => createTree(game.fen, game.moves, game.ply))
  const [orientation, setOrientation] = useState<Color>(
    () => game.orientation ?? sideToMove(currentNode(tree).fen),
  )
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [revision, setRevision] = useState(0)
  const [settings, setSettings] = usePersistentState(analysisSettingsStore)
  const updateSettings = useCallback(
    (patch: Partial<AnalysisSettings>) => setSettings((current) => ({ ...current, ...patch })),
    [setSettings],
  )

  const node = currentNode(tree)
  const fen = node.fen
  const turn = sideToMove(fen)
  const { status, analysis } = useLiveAnalysis(fen, { enabled: settings.engine, lines: settings.lines })

  const movable = useMemo<MovableConfig>(() => ({ color: turn, dests: legalDestinations(fen) }), [fen, turn])
  const lastMove = useMemo(() => {
    if (!node.move) return null
    const { from, to } = parseUci(node.move.uci)
    return [from, to] as const
  }, [node.move])
  const best = analysis?.lines[0]?.pv[0]
  const shapes = useMemo<BoardShape[]>(() => {
    if (!settings.engine || !settings.arrow || !best) return []
    const { from, to } = parseUci(best)
    return [{ orig: from, dest: to, brush: 'blue' }]
  }, [best, settings.arrow, settings.engine])

  const playUci = useCallback((uci: string) => setTree((current) => play(current, uci)), [])

  const onMove = useCallback(
    (from: Square, to: Square) => {
      if (isPromotion(fen, from, to)) setPendingPromotion({ from, to })
      else playUci(toUci({ from, to }))
    },
    [fen, playUci],
  )

  const promote = (promotion: PromotionPiece) => {
    if (pendingPromotion) playUci(toUci({ ...pendingPromotion, promotion }))
    setPendingPromotion(null)
  }

  const cancelPromotion = () => {
    setPendingPromotion(null)
    setRevision((value) => value + 1)
  }

  const flip = () => setOrientation(opposite)

  useHotkeys((event) => {
    const step: Record<string, (current: AnalysisTree) => AnalysisTree> = {
      ArrowLeft: back,
      ArrowRight: forward,
      ArrowUp: toStart,
      Home: toStart,
      ArrowDown: toEnd,
      End: toEnd,
    }
    const action = step[event.key]
    if (action) {
      event.preventDefault()
      setTree(action)
    } else if (event.key === 'f') {
      flip()
    }
  }, pendingPromotion === null)

  const atStart = node.parent === null
  const atEnd = node.children.length === 0

  return (
    <div className={styles.layout}>
      <section className={styles.stage} aria-label="Analysis board">
        <EvalBar
          score={settings.engine ? (analysis?.lines[0]?.score ?? null) : null}
          orientation={orientation}
        />
        <div className={styles.board}>
          <Chessboard
            resizable
            fen={fen}
            orientation={orientation}
            turnColor={turn}
            check={isInCheck(fen)}
            lastMove={lastMove}
            movable={movable}
            onMove={onMove}
            revision={revision}
            shapes={shapes}
            label={`Analysis board, ${turn} to move`}
            overlay={
              pendingPromotion && (
                <PromotionPicker color={turn} onSelect={promote} onCancel={cancelPromotion} />
              )
            }
          />
        </div>
      </section>

      <aside className={styles.panel} aria-label="Analysis">
        <EngineLines
          fen={fen}
          status={status}
          analysis={analysis}
          settings={settings}
          onSettings={updateSettings}
          onPlay={playUci}
        />
        <MoveTree tree={tree} onSelect={(id) => setTree((current) => goTo(current, id))} />
        <div className={styles.nav} role="group" aria-label="Move through the analysis">
          <button
            type="button"
            aria-label="First position"
            title="First position (↑)"
            disabled={atStart}
            onClick={() => setTree(toStart)}
          >
            <ChevronsLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Previous move"
            title="Previous move (←)"
            disabled={atStart}
            onClick={() => setTree(back)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next move"
            title="Next move (→)"
            disabled={atEnd}
            onClick={() => setTree(forward)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Last move"
            title="Last move (↓)"
            disabled={atEnd}
            onClick={() => setTree(toEnd)}
          >
            <ChevronsRight size={18} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Flip the board" title="Flip the board (F)" onClick={flip}>
            <FlipVertical2 size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </aside>
    </div>
  )
}
