import { useMemo } from 'react'
import { weekFacts, type WeekFacts } from '@/features/coach/facts'
import { isAnalysed, type Game } from '@/features/games/model'
import { gamePath } from '@/features/games/paths'
import { useOwnPuzzles } from '@/features/games/puzzles/store'
import { summaryOf } from '@/features/games/review'
import { useGames } from '@/features/games/store'
import { openingCards } from '@/features/openings/courses'
import { memoryStore, openingSettingsStore } from '@/features/openings/persistence'
import { newAllowance, nextNewCards, progressOf } from '@/features/openings/progress'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { collectMisses, pendingMistakes } from '@/features/tactics/mistakes/model'
import { mistakeReviewsStore } from '@/features/tactics/mistakes/persistence'
import { stormRunsStore } from '@/features/tactics/storm/persistence'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { isSetComplete } from '@/features/woodpecker/model'
import { setsStore } from '@/features/woodpecker/persistence'
import { todayProgress } from '@/features/woodpecker/schedule'
import { usePersistentState } from '@/hooks/usePersistentState'
import { gameInsights, type Insights } from './insights'
import { buildPlan, type FocusArea, type PlanSession } from './plan'

/** The latest analysed game in which the owner made a mistake worth going through. */
function gameToReview(games: readonly Game[]): { id: string; label: string; path: string } | null {
  const game = games.find((candidate) => {
    const color = candidate.playerColor
    const review = color && isAnalysed(candidate) ? summaryOf(candidate) : null
    return (
      review !== null && color !== null && review.counts[color].mistake + review.counts[color].blunder > 0
    )
  })
  if (!game?.playerColor) return null
  const opponent = game.playerColor === 'white' ? game.black : game.white
  return { id: game.id, label: `Your game against ${opponent.name}`, path: gamePath(game.id) }
}

export interface PlanData {
  insights: Insights
  plan: PlanSession[]
  facts: WeekFacts
}

/** Today's plan and the facts behind it, from everything the owner has stored. */
export function usePlan(
  { minutes, focus }: { minutes: number; focus: readonly FocusArea[] },
  now: number,
): PlanData {
  const profile = activeProfile(useProfiles())
  const { records: games } = useGames()
  const { records: gamePuzzles } = useOwnPuzzles()
  const [progress] = usePersistentState(trainerProgressStore)
  const [runs] = usePersistentState(stormRunsStore)
  const [reviews] = usePersistentState(mistakeReviewsStore)
  const [sets] = usePersistentState(setsStore)
  const [memory] = usePersistentState(memoryStore)
  const [openingSettings] = usePersistentState(openingSettingsStore)
  const cards = useMemo(() => openingCards(), [])
  const cardIds = useMemo(() => new Set(cards.map((card) => card.id)), [cards])

  const insights = useMemo(() => gameInsights(games, gamePuzzles), [games, gamePuzzles])
  const set = sets
    .filter((candidate) => !isSetComplete(candidate))
    .toSorted((a, b) => b.createdAt - a.createdAt)[0]
  const today = set?.schedule ? todayProgress(set, set.schedule, now) : null
  const opening = progressOf(cards, memory, now)
  const blunders = pendingMistakes(collectMisses(progress.history, runs, gamePuzzles), reviews).length

  const plan = buildPlan({
    minutes,
    insights,
    level: profile.level?.rating ?? null,
    focus,
    woodpecker: set
      ? {
          id: set.id,
          name: set.name,
          goal: today?.trainingDay ? today.goal : null,
          doneToday: today?.done ?? 0,
        }
      : null,
    openings: {
      learnt: opening.learnt,
      due: opening.due,
      newAvailable: nextNewCards(cards, memory, newAllowance(openingSettings.newPerDay, memory, now, cardIds))
        .length,
    },
    blunderPuzzles: blunders,
    gameToReview: gameToReview(games),
  })

  const facts = weekFacts({
    name: profile.name,
    ratingGoal: profile.ratingGoal,
    insights,
    puzzleRating: progress.history.length > 0 ? progress.glicko.rating : null,
    plan,
  })
  return { insights, plan, facts }
}
