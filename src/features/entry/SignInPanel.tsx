import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { PROVIDER_NAMES, signInUrl } from '@/features/community/account'
import { useAccount } from '@/features/community/accountStore'
import { PRIVACY_PATH } from '@/features/community/paths'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { countedSource, countSignInPress, countUsage } from '@/features/usage/usage'
import { rememberAskedPage } from './askedPage'
import type { GatedFeature } from './features'
import styles from './SignInPanel.module.css'

const WORDS: Readonly<Record<GatedFeature, { title: string; lead: string }>> = {
  courses: {
    title: 'Sign In to Carry On',
    lead: 'The first lesson of every course is open to everyone. A free account opens the rest and keeps your place.',
  },
  games: {
    title: 'Sign In to Review Your Games',
    lead: 'Bring in your games from Chess.com or Lichess, see where they turned, and practise your own mistakes.',
  },
  plan: {
    title: 'Sign In for Your Training Plan',
    lead: 'Each day’s training, chosen from what you have learnt and where your games slip.',
  },
  stats: {
    title: 'Sign In for Your Stats',
    lead: 'Your ratings, streaks and progress, kept on every device you train on.',
  },
  woodpecker: {
    title: 'Sign In for Woodpecker',
    lead: 'Solve one set of puzzles again and again, faster each time. An account keeps your sets and your times.',
  },
  blunders: {
    title: 'Sign In for Blunder Puzzles',
    lead: 'The puzzles you missed and the mistakes from your games come back until you know them.',
  },
}

/** In place of a page that needs an account: what the page is for, and the ways in. */
export function SignInPanel({ feature }: { feature: GatedFeature }) {
  const profile = activeProfile(useProfiles())
  const account = useAccount(profile.id)
  const { pathname, search, hash, state } = useLocation()
  const notice = (state as { signInNotice?: unknown } | null)?.signInNotice
  const { title, lead } = WORDS[feature]

  useEffect(() => countUsage('sign-in-asked', feature), [feature])

  return (
    <section className={styles.panel} aria-labelledby="sign-in-title">
      {typeof notice === 'string' && (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      )}
      <h1 id="sign-in-title" className={styles.title}>
        {title}
      </h1>
      <p className={styles.lead}>{lead}</p>
      <div className={styles.ways} role="group" aria-label="Sign in with">
        {account.phase === 'signed-out' &&
          account.providers.map((provider) => (
            <ButtonLink
              key={provider}
              to={signInUrl(provider, profile.id, { from: 'gate', via: countedSource() })}
              reloadDocument
              onClick={() => {
                rememberAskedPage(`${pathname}${search}${hash}`)
                countSignInPress(provider)
              }}
            >
              {PROVIDER_NAMES[provider]}
            </ButtonLink>
          ))}
      </div>
      <p className={styles.small}>
        Free, for anyone 13 or older. We receive your name, picture and account id there, never your email
        address. <Link to={PRIVACY_PATH}>Privacy</Link>
      </p>
    </section>
  )
}

export function Unreachable() {
  return (
    <section className={styles.panel} aria-labelledby="unreachable-title">
      <h1 id="unreachable-title" className={styles.title}>
        Sign-In Is Out of Reach
      </h1>
      <p className={styles.lead}>
        This page needs an account, and the server is not answering. Check your connection and try again.
        Puzzles and Play are open meanwhile.
      </p>
      <Button variant="primary" onClick={() => window.location.reload()}>
        Try again
      </Button>
    </section>
  )
}
