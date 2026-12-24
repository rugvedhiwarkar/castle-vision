import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  GraduationCap,
  Handshake,
  RotateCcw,
  Undo2,
} from 'lucide-react'
import { useNavigate } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { PromotionPicker } from '@/components/chessboard/PromotionPicker'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { Button } from '@/components/ui/Button'
import { FocusBar } from '@/components/ui/FocusBar'
import { useCompactShell } from '@/components/ui/focusBarSlot'
import { AnalyseButton } from '@/features/analysis/components/AnalyseButton'
import { useClipboard } from '@/hooks/useClipboard'
import { useHotkeys } from '@/hooks/useHotkeys'
import { sounds } from '@/sound/soundPlayer'
import { useTransient } from '@/hooks/useTransient'
import { INITIAL_FEN } from '@/lib/chess/position'
import type { Color } from '@/lib/chess/square'
import { cx } from '@/lib/cx'
import { usePersistentState } from '@/hooks/usePersistentState'
import { describeTermination, maiaColor, opponentName, resultOf, toPgn, type Game } from '../game'
import { MIN_DRAW_PLY } from '../maiaPlay'
import { reviewPlayedGame } from '../reviewPlayedGame'
import { GameCoachPanel } from '../coach/GameCoachPanel'
import { useGameCoachCommentary } from '../coach/useGameCoach'
import { playSettingsStore } from '../persistence'
import { closeGame, startGame, useMaiaGame } from '../useMaiaGame'
import { EngineStatus } from './EngineStatus'
import { MoveList } from './MoveList'
import styles from './GameScreen.module.css'
import { COACH } from '@/features/coach/persona'
import { OpeningCheck } from '@/features/principles/components/OpeningCheck'

function Player({
  name,
  color,
  detail,
  active,
}: {
  name: string
  color: Color
  detail?: string
  active: boolean
}) {
  return (
    <div className={cx(styles.player, active && styles.active)}>
      <span className={cx(styles.side, styles[color])} aria-hidden="true" />
      <span className={styles.playerName}>{name}</span>
      {detail && <span className={styles.playerDetail}>{detail}</span>}
    </div>
  )
}

function outcomeHeadline(game: Game): { text: string; tone: 'success' | 'danger' | 'neutral' } {
  const { outcome } = game
  if (!outcome) return { text: '', tone: 'neutral' }
  if (outcome.winner === null) return { text: 'Draw', tone: 'neutral' }
  return outcome.winner === game.playerColor
    ? { text: 'You won', tone: 'success' }
    : { text: `${opponentName(game)} won`, tone: 'danger' }
}

/** A game in progress or just finished: board, players, moves and game actions. */
export function GameScreen({ game, onBack }: { game: Game; onBack: () => void }) {
  const controller = useMaiaGame(game)
  const { timeline, board, engine } = controller
  const commentary = useGameCoachCommentary(game, timeline)
  const navigate = useNavigate()
  const name = opponentName(game)
  const [settings] = usePersistentState(playSettingsStore)
  const [confirmingResign, setConfirmingResign, cancelResign] = useTransient<true>(3000)
  const { feedback, copy } = useClipboard()
  const [flipped, setFlipped] = useState(false)

  // A bell when the game ends while being watched (not when a finished game is reopened).
  const ended = useRef(game.outcome !== null)
  useEffect(() => {
    if (game.outcome && !ended.current) sounds.play('end')
    ended.current = game.outcome !== null
  }, [game.outcome])

  const maia = maiaColor(game)
  const rematch = {
    opponent: game.opponent,
    maiaRating: game.maiaRating,
    playerRating: game.playerRating,
    style: game.style,
  }
  const compact = useCompactShell()
  const orientation: Color = flipped ? maia : game.playerColor
  const over = game.outcome !== null
  const headline = outcomeHeadline(game)
  const thinking = controller.maiaToMove && engine.phase === 'ready' && !controller.inferenceError
  const pgnButton = (
    <Button onClick={() => void copy('pgn', toPgn(game))}>
      {feedback?.ok ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      {feedback ? (feedback.ok ? 'Copied' : 'Copy failed') : 'PGN'}
    </Button>
  )

  useHotkeys((event) => {
    const keys: Record<string, number> = {
      ArrowLeft: controller.shownPly - 1,
      ArrowRight: controller.shownPly + 1,
      ArrowUp: 0,
      Home: 0,
      ArrowDown: controller.livePly,
      End: controller.livePly,
    }
    const ply = keys[event.key]
    if (ply !== undefined) {
      event.preventDefault()
      controller.review(ply)
    } else if (event.key === 'f') {
      setFlipped((value) => !value)
    }
  })

  let status: string
  if (over) status = ''
  else if (!controller.live) status = 'Reviewing an earlier position — press End or → to return.'
  else if (controller.inferenceError) status = `Maia hit a problem: ${controller.inferenceError}`
  else if (controller.drawPending) status = `${name} is considering your draw offer…`
  else if (thinking) status = `${name} is thinking…`
  else if (controller.maiaToMove) status = 'Waiting for Maia to load…'
  else status = 'Your move.'

  const moveList = (
    <MoveList sans={timeline.sans} shownPly={controller.shownPly} onSelect={controller.review} fill />
  )
  const gameButtons = (
    <>
      <Button aria-label="Takeback" onClick={controller.undo} disabled={!controller.canTakeBack}>
        <Undo2 size={16} aria-hidden="true" />
        <span className={styles.buttonLabel}>Takeback</span>
      </Button>
      <Button
        aria-label="Draw"
        onClick={() => void controller.offerDraw()}
        disabled={!controller.canOfferDraw}
        title={
          timeline.sans.length < MIN_DRAW_PLY
            ? `${name} only considers draws after move ${MIN_DRAW_PLY / 2}.`
            : undefined
        }
      >
        <Handshake size={16} aria-hidden="true" />
        <span className={styles.buttonLabel}>Draw</span>
      </Button>
      {!compact && pgnButton}
      {confirmingResign ? (
        <Button
          className={styles.confirmResign}
          aria-label="Confirm resign"
          onClick={() => {
            cancelResign()
            controller.resign()
          }}
        >
          <Flag size={16} aria-hidden="true" />
          <span className={styles.buttonLabel}>Confirm</span>
        </Button>
      ) : (
        <Button aria-label="Resign" onClick={() => setConfirmingResign(true)}>
          <Flag size={16} aria-hidden="true" />
          <span className={styles.buttonLabel}>Resign</span>
        </Button>
      )}
    </>
  )

  const topPlayer = orientation === game.playerColor ? 'maia' : 'you'
  const players = {
    maia: (
      <Player
        name={name}
        color={maia}
        detail={
          game.opponent === 'coach'
            ? `plays like ${game.maiaRating}`
            : game.style === 'human'
              ? 'human-like'
              : 'most likely'
        }
        active={!over && controller.maiaToMove}
      />
    ),
    you: (
      <Player
        name="You"
        color={game.playerColor}
        detail={`${game.takebacks > 0 ? `${game.takebacks} takeback${game.takebacks === 1 ? '' : 's'} · ` : ''}${game.playerRating}`}
        active={!over && !controller.maiaToMove}
      />
    ),
  }

  return (
    <>
      <FocusBar
        back={{ onClick: onBack, label: 'Play' }}
        title={name}
        progress={game.opponent === 'coach' ? `plays like ${game.maiaRating}` : null}
      />
      {!compact && <h1 className="visually-hidden">Game against {name}</h1>}
      <BoardLayout
        label="Game"
        order={compact ? ['left', 'board', 'right'] : ['board', 'left', 'right']}
        fill
        phone={over ? 'scroll' : 'screen'}
        left={{
          label: 'Opponent',
          content: (
            <>
              {!compact && (
                <button type="button" className={styles.back} onClick={onBack}>
                  <ArrowLeft size={16} aria-hidden="true" />
                  Play
                </button>
              )}

              {over && game.outcome ? (
                <div className={styles.result} role="status">
                  <p className={cx(styles.headline, styles[headline.tone])}>
                    {headline.text} <span className={styles.score}>{resultOf(game.outcome)}</span>
                  </p>
                  <p className={styles.reason}>{describeTermination(game.outcome.termination)}</p>
                </div>
              ) : (
                <p
                  className={cx(styles.status, controller.inferenceError && styles.statusError)}
                  aria-live="polite"
                >
                  {status}
                </p>
              )}

              {over && (
                <OpeningCheck
                  startFen={timeline.fens[0] ?? INITIAL_FEN}
                  moves={game.moves}
                  sans={timeline.sans}
                  color={game.playerColor}
                />
              )}

              {controller.notice && (
                <p className={styles.notice} role="status">
                  {controller.notice}
                </p>
              )}

              {(engine.phase === 'loading' || engine.phase === 'error') && (
                <EngineStatus status={engine} onRetry={controller.retry} />
              )}
              {controller.inferenceError && engine.phase === 'ready' && (
                <Button onClick={controller.retry}>Ask Maia again</Button>
              )}

              {commentary && (
                <GameCoachPanel
                  commentary={commentary}
                  shownPly={controller.shownPly}
                  onSelect={controller.review}
                  fill={!(compact && over)}
                />
              )}
              {compact && !over && !commentary && moveList}
              {compact && !over && (
                <ActionBar label="Game controls" start={gameButtons}>
                  <Button
                    aria-label="Previous move"
                    disabled={controller.shownPly === 0}
                    onClick={() => controller.review(controller.shownPly - 1)}
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </Button>
                  <Button
                    aria-label="Next move"
                    disabled={controller.live}
                    onClick={() => controller.review(controller.shownPly + 1)}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </Button>
                </ActionBar>
              )}

              {over ? (
                <div className={styles.controls} role="group" aria-label="Game over">
                  <Button
                    variant="primary"
                    onClick={() =>
                      void reviewPlayedGame(game).then((path) => {
                        if (path) void navigate(path)
                      })
                    }
                  >
                    <GraduationCap size={16} aria-hidden="true" />
                    Review with {COACH.name}
                  </Button>
                  <Button onClick={closeGame}>New game</Button>
                  <Button
                    onClick={() => startGame({ ...settings, ...rematch }, maia)}
                    title={`You play ${maia} this time`}
                  >
                    <RotateCcw size={16} aria-hidden="true" />
                    Rematch
                  </Button>
                  {pgnButton}
                  <AnalyseButton
                    label="Analyse"
                    title={`Your game against ${name}`}
                    game={() => ({
                      fen: INITIAL_FEN,
                      moves: game.moves,
                      ply: controller.shownPly,
                      orientation: game.playerColor,
                    })}
                  />
                </div>
              ) : (
                !compact && (
                  <div className={styles.controls} role="group" aria-label="Game controls">
                    {gameButtons}
                  </div>
                )
              )}
            </>
          ),
        }}
        right={{
          label: 'Moves',
          content: (
            <>
              {players[topPlayer]}
              {moveList}
              {players[topPlayer === 'maia' ? 'you' : 'maia']}
              {!compact && (
                <p className={styles.keys}>
                  <kbd>←</kbd> <kbd>→</kbd> review moves · <kbd>F</kbd> flip board
                </p>
              )}
            </>
          ),
        }}
      >
        <Chessboard
          resizable
          fen={board.fen}
          orientation={orientation}
          turnColor={board.turnColor}
          check={board.check}
          lastMove={board.lastMove}
          movable={board.movable}
          revision={board.revision}
          onMove={controller.move}
          label={`Game against ${name}, you play ${game.playerColor}`}
          overlay={
            controller.pendingPromotion && (
              <PromotionPicker
                color={game.playerColor}
                onSelect={controller.promote}
                onCancel={controller.cancelPromotion}
              />
            )
          }
        />
      </BoardLayout>
    </>
  )
}
