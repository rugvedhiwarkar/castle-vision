import { useState } from 'react'
import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { PROVIDER_NAMES, signInUrl } from '@/features/community/account'
import { useAccount } from '@/features/community/accountStore'
import { countedSource, countSignInPress } from '@/features/usage/usage'
import styles from './WelcomeSignIn.module.css'

/**
 * "Already have an account? Sign in", on the welcome's first screen: on a new device, the account's save comes to this
 * profile and the welcome's questions are skipped. Only where accounts are offered and the profile is signed out.
 */
export function WelcomeSignIn({ profileId }: { profileId: string }) {
  const state = useAccount(profileId)
  const [choosing, setChoosing] = useState(false)
  if (state.phase !== 'signed-out' || state.providers.length === 0) return null

  return (
    <div className={styles.signIn}>
      {choosing ? (
        <div className={styles.row} role="group" aria-label="Sign in with">
          {state.providers.map((provider) => (
            <ButtonLink
              key={provider}
              to={signInUrl(provider, profileId, { from: 'welcome', via: countedSource() })}
              reloadDocument
              onClick={() => countSignInPress(provider)}
            >
              <LogIn size={16} aria-hidden="true" />
              {PROVIDER_NAMES[provider]}
            </ButtonLink>
          ))}
        </div>
      ) : (
        <p className={styles.line}>
          Already have an account? <Button onClick={() => setChoosing(true)}>Sign in</Button>
        </p>
      )}
    </div>
  )
}
