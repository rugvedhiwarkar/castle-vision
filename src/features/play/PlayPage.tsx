import { useEffect, useState } from 'react'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { usePersistentState } from '@/hooks/usePersistentState'
import { GameHistory } from './components/GameHistory'
import { GameScreen } from './components/GameScreen'
import { GameSetup } from './components/GameSetup'
import { maiaEngine } from './engine'
import { START_FEN } from './game'
import { currentGameStore, gameHistoryStore, playSettingsStore } from './persistence'
import { closeGame, startGame, useCurrentGame, useEngineStatus } from './useMaiaGame'
import styles from './PlayPage.module.css'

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
  if (game && game.id !== stale) return <GameScreen key={game.id} game={game} />
  return <SetupScreen />
}

function SetupScreen() {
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
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>Play</h1>
        <p className={styles.lead}>
          Practise against an opponent that plays like a real person, at your level.
        </p>
      </header>

      <div className={styles.layout}>
        <div className={styles.stage}>
          <Chessboard
            fen={START_FEN}
            orientation={settings.color === 'black' ? 'black' : 'white'}
            label="Starting position"
          />
        </div>
        <GameSetup
          settings={settings}
          onChange={setSettings}
          onStart={() => startGame(settings)}
          engine={engine}
          onRetry={retryLoad}
        />
      </div>

      <GameHistory games={history} />

      <p className={styles.credit}>
        <a href="https://www.maiachess.com" target="_blank" rel="noreferrer">
          Maia-3
        </a>{' '}
        by the CSSLab at the University of Toronto (GPL-3.0). It runs entirely in your browser.
      </p>
    </div>
  )
}
