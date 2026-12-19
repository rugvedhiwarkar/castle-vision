import { useCallback, useState } from 'react'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import { isConnected, logout, startLogin } from './login'
import { lichessAuthStore } from './persistence'

/** The Lichess connection: who is connected, and actions to connect or disconnect. */
export function useLichessAuth() {
  const [auth] = usePersistentState(lichessAuthStore)
  const now = useWallClock()
  const [redirecting, setRedirecting] = useState(false)
  const connected = isConnected(auth, now)

  const connect = useCallback((returnTo: string) => {
    setRedirecting(true)
    void startLogin(returnTo).catch(() => setRedirecting(false))
  }, [])

  return {
    connected,
    /** Set only while connected. */
    auth: connected ? auth : null,
    /** A connection existed but has expired. */
    expired: auth !== null && !connected,
    redirecting,
    connect,
    disconnect: logout,
  }
}
