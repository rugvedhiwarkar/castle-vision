import { use } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { dueCards } from '@/features/cards/conceptCards'
import { practiceStatus } from '@/features/endgames/persistence'
import { PracticePicker } from '@/features/exercises/PracticePicker'
import { COURSES, findCourse } from '@/features/openings/courses'
import { repertoireFor } from '@/features/openings/repertoire'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { useWallClock } from '@/hooks/useWallClock'
import type { PrincipleCourse, PrincipleId } from '../catalogue'
import { RuleDetails } from '../components/RuleDetails'
import { loadExercises, rulesWithExercises } from '../exercises'
import { findOpeningStart, openingStartPosition } from '../openingStart'
import { PRINCIPLE_REVIEW_PATH, rulePracticePath } from '../paths'
import { principleCardsStore, principleResultsStore } from '../persistence'
import {
  listForRating,
  practiceLists,
  ruleExample,
  rulesOf,
  ruleToContinue,
  type PracticeList,
  type PractisedRule,
} from '../practice'

const LISTS = practiceLists(COURSES)

const LIST_LABELS: Readonly<Record<PrincipleCourse, string>> = {
  foundation: 'Foundation',
  advanced: 'Advanced',
}

const LIST_OPTIONS = LISTS.map(({ id }) => ({ value: id, label: LIST_LABELS[id] }))

/** Where the rule is shown on the board: the opening its games start from, or its lesson's own example. */
function boardFor(rule: PractisedRule) {
  const opening = findOpeningStart(COURSES, rule.principle.id)
  if (opening) {
    const start = openingStartPosition(opening)
    return { start, fen: start.fen, lastMove: start.lastMove }
  }
  const course = findCourse(rule.courseId)
  const chapter =
    course && repertoireFor(course).chapters.find((entry) => entry.chapter.id === rule.chapterId)
  const example = chapter && ruleExample(chapter, rule)
  return { start: null, fen: example?.fenAfter, lastMove: example?.uci ?? null }
}

/**
 * `/opening-practice?rule=`: every rule the courses teach, the chosen one on the board, and its fresh
 * exercises, its play-out against Maia and the rule-breaker mode beside it.
 */
export function OpeningPracticePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const withExercises = rulesWithExercises(use(loadExercises()))
  const [results] = usePersistentState(principleResultsStore)
  const [cards] = usePersistentState(principleCardsStore)
  const due = dueCards(cards, useWallClock()).length
  const rating = activeProfile(useProfiles()).level?.rating ?? null

  const solved = (rule: PrincipleId) => practiceStatus(results[rule]) === 'done'
  const asked = params.get('rule')
  const holdsAsked = (rules: readonly PractisedRule[]) =>
    rules.some(({ principle }) => principle.id === asked)
  const list = LISTS.find((candidate) => holdsAsked(rulesOf(candidate))) ?? listForRating(LISTS, rating)
  if (!list) return null
  const rules = rulesOf(list)
  const rule = rules.find(({ principle }) => principle.id === asked) ?? ruleToContinue(list, solved)
  if (!rule) return null

  const { principle, side } = rule
  const { start, fen, lastMove } = boardFor(rule)
  const choose = (id: PracticeList['id']) => {
    const chosen = LISTS.find((candidate) => candidate.id === id)
    const first = chosen && ruleToContinue(chosen, solved)
    if (first)
      void navigate(rulePracticePath(first.principle.id), { replace: true, preventScrollReset: true })
  }

  return (
    <BoardLayout
      label="Rule board"
      order={['left', 'board', 'right']}
      phone="picture"
      fill
      left={{
        label: 'Rules',
        content: (
          <PracticePicker
            key={list.id}
            title="Opening Practice"
            itemsLabel="Rules"
            review={{ due, to: PRINCIPLE_REVIEW_PATH }}
            items={list.parts.map((part) => ({
              title: part.title,
              done: part.rules.filter((entry) => solved(entry.principle.id)).length,
              rows: part.rules.map(({ principle: { id, title } }) => ({
                id,
                title,
                status: practiceStatus(results[id]),
                to: rulePracticePath(id),
              })),
            }))}
            currentId={principle.id}
          >
            <SegmentedControl
              label="Course"
              hideLabel
              quiet
              value={list.id}
              options={LIST_OPTIONS}
              onChange={choose}
            />
          </PracticePicker>
        ),
      }}
      right={{
        label: 'Rule',
        content: (
          <RuleDetails
            rule={rule}
            part={list.parts.find((part) => part.rules.includes(rule))?.title ?? ''}
            start={start}
            results={results[principle.id]}
            hasExercises={withExercises.has(principle.id)}
          />
        ),
      }}
    >
      <Chessboard
        resizable
        fen={fen}
        orientation={side}
        lastMove={lastMove && [lastMove.from, lastMove.to]}
        label={start ? `${principle.title}: the ${start.name}` : `${principle.title}: an example`}
      />
    </BoardLayout>
  )
}
