import { planSettingsStore } from '@/features/plan/persistence'
import { activeProfile, updateProfile } from '@/features/profiles/model'
import { profilesStore } from '@/features/profiles/persistence'
import { setLevel } from './applyLevel'
import { welcomeChanges, type WelcomeState } from './model'
import { onboardingStore } from './persistence'

/** Saves what the welcome was told and marks it done for this profile. */
export function finishWelcome(state: WelcomeState, now = Date.now()): void {
  const { profile, level, plan } = welcomeChanges(state)
  if (profile) profilesStore.set((current) => updateProfile(current, activeProfile(current).id, profile))
  if (level) setLevel(level)
  if (plan) planSettingsStore.set({ minutes: plan.minutes, focus: [...plan.interests] })
  onboardingStore.set((current) => ({ ...current, status: 'finished', at: now }))
}

/** "Skip setup": nothing is saved, and Home stops sending the player here. */
export function skipWelcome(now = Date.now()): void {
  onboardingStore.set((current) => ({ ...current, status: 'skipped', at: now }))
}

export function dismissLevelCard(): void {
  onboardingStore.set((current) => ({ ...current, levelCardDismissed: true }))
}
