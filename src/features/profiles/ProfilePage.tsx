import { AccountCard } from '@/features/community/AccountCard'
import { useProfiles } from './actions'
import { BackupCard } from './components/BackupCard'
import { LevelSection } from './components/LevelSection'
import { ProfileCard } from './components/ProfileCard'
import { activeProfile, profilesOf } from './model'
import styles from './ProfilePage.module.css'

/** The player on the left, and their level, account and backups beside them, all in one window. */
export function ProfilePage() {
  const state = useProfiles()
  const profile = activeProfile(state)
  return (
    <div className={styles.page}>
      <h1 className="visually-hidden">Profile</h1>
      <div className={styles.layout}>
        <ProfileCard key={profile.id} profile={profile} profiles={profilesOf(state)} />
        <div className={styles.main}>
          <LevelSection key={profile.id} profile={profile} />
          <div className={styles.pair}>
            <AccountCard key={profile.id} profileId={profile.id} />
            <BackupCard />
          </div>
        </div>
      </div>
    </div>
  )
}
