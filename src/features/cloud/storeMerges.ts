import { conceptCardsStore as endgameCardsStore } from '@/features/endgames/drills/cards'
import { basicsCardsStore } from '@/features/basics/practice'
import { coachAnswersStore, coachNotesStore, coachWalkthroughsStore } from '@/features/coach/persistence'
import { historyStore, pathStore, squareBookStore } from '@/features/coordinates/persistence'
import { testResultsStore } from '@/features/endgames/drills/tests'
import { endgameResultsStore } from '@/features/endgames/persistence'
import { deletedGamesStore, sideLinesStore } from '@/features/games/store'
import { ratingEstimatesStore } from '@/features/games/useRatingEstimate'
import { middlegameCardsStore, seenPositionsStore } from '@/features/middlegame/persistence'
import { onboardingStore } from '@/features/onboarding/persistence'
import { memoryStore, watchedStore } from '@/features/openings/persistence'
import { gameHistoryStore } from '@/features/play/persistence'
import { principleCardsStore, principleResultsStore } from '@/features/principles/persistence'
import { dailyResultsStore } from '@/features/tactics/daily/persistence'
import { mistakeReviewsStore } from '@/features/tactics/mistakes/persistence'
import { stormRunsStore } from '@/features/tactics/storm/persistence'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { setsStore } from '@/features/woodpecker/persistence'
import type { PersistentStore } from '@/lib/storage/persistentStore'
import { ENTRIES_PART } from '@/lib/storage/storageEvents'
import type { TextMerge } from './merge'

/**
 * The stores with their own merge (docs/plans/accounts-and-cloud-save.md, Part 2, "Store merges"): the ones players
 * change every day, so training on two devices between syncs adds up instead of one device's work replacing the
 * other's. Every other entry, settings above all, goes to the later change. Loaded by the sync only when it has to
 * merge, so the stores' modules stay out of the page's first load.
 */
export const MERGING_STORES: readonly Pick<PersistentStore<unknown>, 'name' | 'merge'>[] = [
  memoryStore,
  watchedStore,
  basicsCardsStore,
  endgameCardsStore,
  middlegameCardsStore,
  principleCardsStore,
  endgameResultsStore,
  testResultsStore,
  principleResultsStore,
  trainerProgressStore,
  mistakeReviewsStore,
  stormRunsStore,
  dailyResultsStore,
  setsStore,
  gameHistoryStore,
  historyStore,
  pathStore,
  squareBookStore,
  seenPositionsStore,
  deletedGamesStore,
  sideLinesStore,
  coachNotesStore,
  coachWalkthroughsStore,
  coachAnswersStore,
  ratingEstimatesStore,
  onboardingStore,
]

const merges = new Map(
  MERGING_STORES.flatMap((store) => (store.merge ? [[store.name, store.merge] as const] : [])),
)

/** The merge for an item of the cloud save, if its store has one; records merge record by record already. */
export const storeMerge = (part: string, key: string): TextMerge | undefined =>
  part === ENTRIES_PART ? merges.get(key) : undefined
