import { useEffect, useState } from 'react'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { usePersistentState } from '@/hooks/usePersistentState'
import { GameHistory } from './components/GameHistory'
import { GameScreen } from './components/GameScreen'
import { OpponentPanel, StartPanel, WaitingGame } from './components/GameSetup'
import { maiaEngine } from './engine'
import { START_FEN, type Game } from './game'
import { currentGameStore, gameHistoryStore, playSettingsStore } from './persistence'
import { closeGame, startGame, useCurrentGame, useEngineStatus } from './useMaiaGame'

const retryLoad = () => {
  maiaEngine.load().catch(() => {
    // Reported through the engine status.
  })
}

export function PlayPage() {
  const game = useCurrentGame()
  // A game that was already over when the player came to Play belongs to their history: the page
  // opens on a new game instead (it used to reopen the finished game, which looked stuck). A game
  // that ends during this visit stays on screen until they leave.
  const [stale] = useState(() => {
    const arrived = currentGameStore.get()
    return arrived?.outcome ? arrived.id : null
  })
  useEffect(() => {
    if (stale !== null && currentGameStore.get()?.id === stale) closeGame()
  }, [stale])
  // The player looks at the setup while a game waits for them; it is kept until they start another.
  const [away, setAway] = useState(false)
  const current = game && game.id !== stale ? game : null

  if (current && !away) {
    const underWay = current.outcome === null && current.moves.length > 0
    return (
      <GameScreen key={current.id} game={current} onBack={() => (underWay ? setAway(true) : closeGame())} />
    )
  }
  return <SetupScreen waiting={current} onPlay={() => setAway(false)} />
}

interface SetupScreenProps {
  /** An unfinished game the player stepped away from. */
  waiting: Game | null
  /** Shows the current game, the waiting one or one just started. */
  onPlay: () => void
}

function SetupScreen({ waiting, onPlay }: SetupScreenProps) {
  const [settings, setSettings] = usePersistentState(playSettingsStore)
  const [history] = usePersistentState(gameHistoryStore)
  const engine = useEngineStatus()

  // Find out whether Maia is already downloaded; if so, warm it up so the first move is instant.
  useEffect(() => {
    void maiaEngine.probe()
  }, [])
  useEffect(() => {
    if (engine.phase === 'idle' && engine.cached) retryLoad()
  }, [engine])

  return (
    <>
      <h1 className="visually-hidden">Play</h1>
      <BoardLayout
        label="Board"
        order={['left', 'right', 'board']}
        phone="picture"
        left={{
          label: 'Opponent',
          content: <OpponentPanel settings={settings} onChange={setSettings} />,
        }}
        right={{
          label: 'New game',
          content: (
            <>
              {waiting && <WaitingGame game={waiting} onContinue={onPlay} />}
              <StartPanel
                settings={settings}
                onChange={setSettings}
                onStart={() => {
                  startGame(settings)
                  onPlay()
                }}
                engine={engine}
                onRetry={retryLoad}
              />
              <GameHistory games={history} />
            </>
          ),
        }}
      >
        <Chessboard
          resizable
          fen={START_FEN}
          orientation={settings.color === 'black' ? 'black' : 'white'}
          label="Starting position"
        />
      </BoardLayout>
    </>
  )
}
