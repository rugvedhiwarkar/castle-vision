import { gamesStore } from '@/features/games/store'
import { historyStore as coordinatesHistoryStore } from '@/features/coordinates/persistence'
import { memoryStore } from '@/features/openings/persistence'
import { gameHistoryStore } from '@/features/play/persistence'
import { dailyResultsStore } from '@/features/tactics/daily/persistence'
import { stormRunsStore } from '@/features/tactics/storm/persistence'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { setsStore } from '@/features/woodpecker/persistence'
import { onboardingStore, type OnboardingState } from './persistence'

/** How much a profile has done, counted across the places training leaves a trace. */
export interface ProfileActivity {
  puzzles: number
  stormRuns: number
  woodpeckerSets: number
  openingCards: number
  playedGames: number
  importedGames: number
  coordinateRounds: number
}

export const hasHistory = (activity: ProfileActivity): boolean =>
  Object.values(activity).some((count) => count > 0)

/**
 * Whether Home should send the player to the welcome. A profile used before the welcome
 * existed is marked once as `existing`, so its owner is never sent through it.
 */
export function decideWelcome(
  state: OnboardingState,
  activity: ProfileActivity,
  now: number,
): { show: boolean; next: OnboardingState } {
  if (state.status !== 'pending') return { show: false, next: state }
  if (hasHistory(activity)) return { show: false, next: { ...state, status: 'existing', at: now } }
  return { show: true, next: state }
}

async function readActivity(): Promise<ProfileActivity> {
  await gamesStore.load()
  return {
    puzzles: trainerProgressStore.get().history.length,
    stormRuns: stormRunsStore.get().length,
    woodpeckerSets: setsStore.get().length,
    openingCards: Object.keys(memoryStore.get()).length,
    playedGames: gameHistoryStore.get().length,
    importedGames: gamesStore.get().records.length,
    coordinateRounds: coordinatesHistoryStore.get().length,
  }
}

/**
 * Whether this profile holds any training worth keeping, as the first cloud sync weighs it. The Daily Puzzle counts here
 * but not for the welcome: a newcomer who came by a shared puzzle should still be welcomed.
 */
export const profileHasProgress = async (): Promise<boolean> =>
  Object.keys(dailyResultsStore.get()).length > 0 || hasHistory(await readActivity())

/** Home's check, run before it renders; reads the stores only while the answer is still open. */
export async function shouldShowWelcome(now = Date.now()): Promise<boolean> {
  const state = onboardingStore.get()
  if (state.status !== 'pending') return false
  const { show, next } = decideWelcome(state, await readActivity(), now)
  onboardingStore.set(next)
  return show
}
