import { Swords } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { currentGameStore, playSettingsStore } from '@/features/play/persistence'
import { startGame } from '@/features/play/useMaiaGame'
import { firstGameSettings } from '../firstGame'

const PLAY_PATH = '/play'

/** Starts the first real game against the gentle opponent, unless a game is already under way. */
export function FirstGameButton({ variant = 'secondary' }: { variant?: 'primary' | 'secondary' }) {
  const navigate = useNavigate()
  const play = () => {
    const current = currentGameStore.get()
    // A game in progress is never thrown away: the player finishes it first.
    if (!current || current.outcome) startGame(firstGameSettings(playSettingsStore.get()), 'white')
    void navigate(PLAY_PATH)
  }
  return (
    <Button variant={variant} onClick={play}>
      <Swords size={16} aria-hidden="true" />
      Play your first game
    </Button>
  )
}
