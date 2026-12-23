import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useGate } from './entry'
import { gatedFeature } from './features'
import { SignInPanel, Unreachable } from './SignInPanel'

/** Every page inside the app's shell: shown, or the way to sign in where it needs an account. */
export function SignInGate() {
  const { pathname } = useLocation()
  const feature = gatedFeature(pathname)
  const answer = useGate()
  // Signed in or not, a page opens at the top; the panel stands where a scrolled page was.
  const closed = feature !== null && answer !== 'open'
  useEffect(() => {
    if (closed) window.scrollTo(0, 0)
  }, [closed])

  if (!closed) return <Outlet />
  switch (answer) {
    case 'sign-in':
      return <SignInPanel key={feature} feature={feature} />
    case 'unreachable':
      return <Unreachable />
    case 'waiting':
      return null
  }
}
