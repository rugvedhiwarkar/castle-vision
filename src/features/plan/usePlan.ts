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
import { isDue, type Memory } from '@/features/openings/srs'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { collectMisses, pendingMistakes } from '@/features/tactics/mistakes/model'
import { mistakeReviewsStore } from '@/features/tactics/mistakes/persistence'
import { missedDaily } from '@/features/tactics/daily/model'
import { dailyResultsStore } from '@/features/tactics/daily/persistence'
import { stormRunsStore } from '@/features/tactics/storm/persistence'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { isSetComplete, nextPuzzleId } from '@/features/woodpecker/model'
import { setsStore } from '@/features/woodpecker/persistence'
import { todayProgress } from '@/features/woodpecker/schedule'
import { usePersistentState } from '@/hooks/usePersistentState'
import { gameInsights, type Insights } from './insights'
import { buildPlan, type FocusArea, type PlanSession } from './plan'
import { countToday, type TodayActivity } from './today'

/** The latest analysed game in which the player made a mistake worth going through. */
const gameToReview = (games: readonly Game[]): Game | undefined =>
  games.find((candidate) => {
    const color = candidate.playerColor
    const review = color && isAnalysed(candidate) ? summaryOf(candidate) : null
    return (
      review !== null && color !== null && review.counts[color].mistake + review.counts[color].blunder > 0
    )
  })

const reviewLink = (game: Game) => {
  const opponent = game.playerColor === 'white' ? game.black : game.white
  return { id: game.id, label: `Your game against ${opponent.name}`, path: gamePath(game.id) }
}

/** What each session starts with, for the board. */
export interface SessionStarts {
  /** The Woodpecker set's next puzzle. */
  woodpecker: string | null
  /** Missed puzzles, the longest-waiting first; one may no longer be among the app's puzzles. */
  blunders: readonly string[]
  /** The position of the opening move due longest, or of the next new one. */
  openings: string | null
  game: Game | null
}

export interface PlanData {
  insights: Insights
  plan: PlanSession[]
  facts: WeekFacts
  today: TodayActivity
  starts: SessionStarts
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
  const [daily] = usePersistentState(dailyResultsStore)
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
  const blunders = pendingMistakes(
    collectMisses(progress.history, runs, gamePuzzles, missedDaily(daily)),
    reviews,
  )
  const newCards = nextNewCards(cards, memory, newAllowance(openingSettings.newPerDay, memory, now, cardIds))
  const dueCard = cards
    .filter((card) => memory[card.id] && isDue(memory[card.id] as Memory, now))
    .toSorted((a, b) => (memory[a.id]?.dueAt ?? 0) - (memory[b.id]?.dueAt ?? 0))[0]
  const game = gameToReview(games)
  const openings = { learnt: opening.learnt, due: opening.due, newAvailable: newCards.length }
  const woodpecker = set && {
    id: set.id,
    name: set.name,
    goal: today?.trainingDay ? today.goal : null,
    doneToday: today?.done ?? 0,
  }

  const plan = buildPlan({
    minutes,
    insights,
    level: profile.level?.rating ?? null,
    focus,
    woodpecker: woodpecker ?? null,
    openings,
    blunderPuzzles: blunders.length,
    gameToReview: game ? reviewLink(game) : null,
  })

  const facts = weekFacts({
    name: profile.name,
    ratingGoal: profile.ratingGoal,
    insights,
    puzzleRating: progress.history.length > 0 ? progress.glicko.rating : null,
    plan,
  })
  return {
    insights,
    plan,
    facts,
    today: {
      puzzles: countToday(
        progress.history.map((round) => round.at),
        now,
      ),
      stormRuns: countToday(
        runs.map((run) => run.at),
        now,
      ),
      openingMoves: countToday(
        cards.flatMap((card) => memory[card.id]?.lastReviewAt ?? []),
        now,
      ),
      blunderPuzzles: countToday(
        reviews.map((review) => review.at),
        now,
      ),
      openings,
      woodpecker: woodpecker ?? null,
    },
    starts: {
      woodpecker: set ? nextPuzzleId(set) : null,
      blunders: blunders.map(({ puzzleId }) => puzzleId),
      openings: (dueCard ?? newCards[0])?.fen ?? null,
      game: game ?? null,
    },
  }
}
