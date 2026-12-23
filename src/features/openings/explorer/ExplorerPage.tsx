import { use, useCallback, useEffect, useMemo, useState } from 'react'
import { FlipVertical2, SkipBack, StepBack } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { Chessboard, type MovableConfig } from '@/components/chessboard/Chessboard'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { Button } from '@/components/ui/Button'
import { AnalyseButton } from '@/features/analysis/components/AnalyseButton'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { useHotkeys } from '@/hooks/useHotkeys'
import { usePersistentState } from '@/hooks/usePersistentState'
import { INITIAL_FEN, isInCheck, isPromotion, legalDestinations, sideToMove } from '@/lib/chess/position'
import type { Color, Square } from '@/lib/chess/square'
import { parseUci, toUci, type UciMove } from '@/lib/chess/uci'
import { cx } from '@/lib/cx'
import { RATING_GROUPS, SPEEDS, type ExplorerDatabase, type ExplorerProblem } from '@/lib/lichess/explorer'
import { ConnectLichess } from '@/features/lichess/ConnectLichess'
import { lichessAuthStore } from '@/features/lichess/persistence'
import { useLichessAuth } from '@/features/lichess/useLichessAuth'
import { COURSES } from '../courses'
import { deepestName, loadOpeningNames } from '../openingNames'
import { lineParam, replayLine, type PlayedMove } from './explorerLine'
import { ExplorerTable } from './ExplorerTable'
import { explorerSettingsStore } from './persistence'
import { buildRepertoireIndex, marksAt } from './repertoireIndex'
import { ToggleChips } from '@/components/ui/ToggleChips'
import { useExplorer } from './useExplorer'
import styles from './ExplorerPage.module.css'

const DATABASE_OPTIONS: readonly { value: ExplorerDatabase; label: string }[] = [
  { value: 'lichess', label: 'Lichess players' },
  { value: 'masters', label: 'Masters' },
]

const RATING_OPTIONS = RATING_GROUPS.map((group) => ({
  value: group,
  label: group === 0 ? '<1000' : `${group}`,
}))
const SPEED_OPTIONS = SPEEDS.map((speed) => ({ value: speed, label: speed }))

const PROBLEMS: Readonly<Record<Exclude<ExplorerProblem, 'unauthorized'>, string>> = {
  'rate-limited': 'Lichess asks us to slow down. Wait a minute, then try again.',
  offline: 'You are offline, and this position has not been saved yet.',
  unavailable: 'The Lichess explorer is not answering right now. Try again later.',
}

const repertoireIndex = buildRepertoireIndex(COURSES)

export function ExplorerPage() {
  const [params, setParams] = useSearchParams()
  const line = useMemo(() => replayLine(params.get('moves')), [params])
  const fen = line.at(-1)?.fenAfter ?? INITIAL_FEN
  const [settings, setSettings] = usePersistentState(explorerSettingsStore)
  const { auth, disconnect } = useLichessAuth()
  const names = use(loadOpeningNames())
  const [orientation, setOrientation] = useState<Color>('white')

  const query = useMemo(
    () => ({ database: settings.database, fen, speeds: settings.speeds, ratings: settings.ratings }),
    [settings, fen],
  )
  const status = useExplorer(query, auth?.token ?? null)
  const marks = marksAt(repertoireIndex, fen)

  // A refused token is gone for good: forget it so the page offers to reconnect.
  useEffect(() => {
    if (status.kind === 'error' && status.problem === 'unauthorized') lichessAuthStore.set(null)
  }, [status])

  const goTo = useCallback(
    (moves: readonly { uci: UciMove }[]) => setParams(moves.length > 0 ? { moves: lineParam(moves) } : {}),
    [setParams],
  )
  const playUci = (move: UciMove) => goTo([...line, { uci: move }])
  const back = () => goTo(line.slice(0, -1))

  const onMove = (from: Square, to: Square) =>
    playUci(isPromotion(fen, from, to) ? { from, to, promotion: 'q' } : { from, to })

  useHotkeys((event) => {
    if (event.key === 'ArrowLeft') back()
    else if (event.key === 'Home') goTo([])
  })

  const movable = useMemo<MovableConfig>(
    () => ({ color: sideToMove(fen), dests: legalDestinations(fen) }),
    [fen],
  )
  const answer = status.kind === 'ready' ? status.answer : status.kind === 'loading' ? status.previous : null
  const opening =
    answer?.position.opening ??
    deepestName(
      names,
      line.map((move) => move.fenAfter),
    ) ??
    null
  const last = line.at(-1)

  return (
    <BoardLayout
      label="Explorer board"
      order={['board', 'right', 'left']}
      fill
      left={{
        label: 'Opening Explorer',
        content: (
          <>
            <header className={styles.header}>
              <h1 className={styles.title}>Opening Explorer</h1>
              <p className={styles.opening}>
                {opening ? `${opening.eco} · ${opening.name}` : 'Starting position'}
              </p>
            </header>
            {!auth ? (
              <ConnectLichess reason="The explorer shows which moves real players choose in this position, and how they score. It reads the Lichess game database, which needs a free Lichess account." />
            ) : (
              <div className={styles.card}>
                <SegmentedControl
                  label="Games from"
                  value={settings.database}
                  options={DATABASE_OPTIONS}
                  onChange={(database) => setSettings({ ...settings, database })}
                />
                {settings.database === 'lichess' && (
                  <div className={styles.filters}>
                    <ToggleChips
                      label="Player ratings"
                      options={RATING_OPTIONS}
                      selected={settings.ratings}
                      onChange={(ratings) => setSettings({ ...settings, ratings })}
                    />
                    <ToggleChips
                      label="Time controls"
                      options={SPEED_OPTIONS}
                      selected={settings.speeds}
                      onChange={(speeds) => setSettings({ ...settings, speeds })}
                    />
                  </div>
                )}

                <p className={styles.account}>
                  Connected to Lichess as {auth.username} ·{' '}
                  <button type="button" className={styles.link} onClick={() => void disconnect()}>
                    Disconnect
                  </button>
                </p>
              </div>
            )}
          </>
        ),
      }}
      right={{
        label: 'Moves',
        content: (
          <>
            <MoveTrail line={line} listed={auth !== null} onJump={(ply) => goTo(line.slice(0, ply))} />
            {auth && (
              <div
                className={cx(styles.results, status.kind === 'loading' && styles.loading)}
                aria-busy={status.kind === 'loading'}
              >
                {status.kind === 'error' && status.problem !== 'unauthorized' && (
                  <p className={styles.problem}>{PROBLEMS[status.problem]}</p>
                )}
                {answer?.stale && <p className={styles.note}>Offline: showing statistics saved earlier.</p>}
                {answer ? (
                  answer.position.total === 0 && marks.size === 0 ? (
                    <p className={styles.note}>No games reached this position with these filters.</p>
                  ) : (
                    <ExplorerTable
                      fen={fen}
                      position={answer.position}
                      marks={marks}
                      onPlay={(uci) => playUci(parseUci(uci))}
                    />
                  )
                ) : (
                  status.kind === 'loading' && <p className={styles.note}>Loading…</p>
                )}
              </div>
            )}
            <ActionBar
              label="Board controls"
              start={
                <>
                  <Button
                    onClick={() => goTo([])}
                    disabled={line.length === 0}
                    aria-label="Back to the start"
                    title="Start"
                  >
                    <SkipBack size={16} aria-hidden="true" />
                  </Button>
                  <Button
                    onClick={back}
                    disabled={line.length === 0}
                    aria-label="Take back a move"
                    title="Back (←)"
                  >
                    <StepBack size={16} aria-hidden="true" />
                  </Button>
                  <Button
                    onClick={() => setOrientation((side) => (side === 'white' ? 'black' : 'white'))}
                    aria-label="Flip the board"
                    title="Flip"
                  >
                    <FlipVertical2 size={16} aria-hidden="true" />
                  </Button>
                </>
              }
            >
              <AnalyseButton
                label="Analyse"
                title="Opening analysis"
                game={() => ({
                  fen: INITIAL_FEN,
                  moves: line.map((move) => toUci(move.uci)),
                  ply: line.length,
                  orientation,
                })}
              />
            </ActionBar>
          </>
        ),
      }}
    >
      <Chessboard
        resizable
        fen={fen}
        orientation={orientation}
        turnColor={sideToMove(fen)}
        check={isInCheck(fen)}
        lastMove={last ? [last.uci.from, last.uci.to] : null}
        movable={movable}
        onMove={onMove}
        label="Explorer board: play moves for either side"
      />
    </BoardLayout>
  )
}

interface MoveTrailProps {
  line: readonly PlayedMove[]
  /** Whether a list of moves to pick from is shown too. */
  listed: boolean
  onJump: (ply: number) => void
}

function MoveTrail({ line, listed, onJump }: MoveTrailProps) {
  if (line.length === 0)
    return <p className={styles.trail}>Play a move on the board{listed && ' or pick one from the list'}.</p>
  return (
    <ol className={styles.trail} aria-label="Moves played">
      {line.map((move, index) => {
        const [, turn, , , , fullmove] = move.fenBefore.split(' ')
        const number = turn === 'w' ? `${fullmove}.` : index === 0 ? `${fullmove}...` : ''
        return (
          <li key={move.fenAfter}>
            <button type="button" className={styles.trailMove} onClick={() => onJump(index + 1)}>
              {number}
              {move.san}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
