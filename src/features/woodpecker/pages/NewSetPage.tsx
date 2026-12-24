import { use, useId, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { Slider } from '@/components/ui/Slider'
import { ToggleChips } from '@/components/ui/ToggleChips'
import { useWallClock } from '@/hooks/useWallClock'
import { useOwnPuzzles } from '@/features/games/puzzles/store'
import { collectMisses } from '@/features/tactics/mistakes/model'
import { preparePuzzle } from '@/features/tactics/puzzle'
import { usePuzzleLookup } from '@/features/tactics/puzzleLookup'
import { loadPuzzlePool } from '@/features/tactics/puzzlePool'
import { stormRunsStore } from '@/features/tactics/storm/persistence'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { INITIAL_FEN } from '@/lib/chess/position'
import { countByTheme, THEME_KEYS, toggleTheme } from '@/features/tactics/themeFilter'
import { examplePuzzle } from '@/features/tactics/themeMenu'
import styles from '../components/SetForm.module.css'
import { SetSchedule } from '../components/SetSchedule'
import { SetThemes } from '../components/SetThemes'
import {
  MISTAKE_CATEGORIES,
  mistakeIdsByCategory,
  mistakePuzzleRefs,
  ratingSpan,
  selectMistakeIds,
  type MistakeCategory,
} from '../mistakeSource'
import { countAvailable, type SetSource } from '../model'
import {
  CUSTOM_RANGE,
  DEFAULT_SET_SIZE,
  LEVEL_PRESETS,
  presetForRating,
  SET_SIZES,
  type SetSize,
} from '../presets'
import { DEFAULT_SCHEDULE, type Schedule } from '../schedule'
import { useWoodpeckerSets } from '../useWoodpeckerSets'
import { readNewSetPrefill, setPath, WOODPECKER_PATH } from '../paths'

const CUSTOM = 'custom'

/** The smallest set worth cycling through: fewer puzzles would be memorised, not learnt. */
const MIN_MISTAKE_SET = 10

const SOURCE_OPTIONS: readonly { value: SetSource; label: string }[] = [
  { value: 'pool', label: 'Library' },
  { value: 'mistakes', label: 'Mistakes' },
]

const CATEGORY_LABELS: Record<MistakeCategory, string> = {
  'missed-puzzles': 'Puzzles You Missed',
  'missed-wins': 'Missed Tactics in Games',
  'game-blunders': 'Blunders in Games',
}

type Tab = 'themes' | 'schedule'

const TAB_OPTIONS: readonly { value: Tab; label: string }[] = [
  { value: 'themes', label: 'Themes' },
  { value: 'schedule', label: 'Schedule' },
]

/**
 * Creating a Woodpecker set: where its puzzles come from, its level and size left of the board, one of its puzzles
 * on it, and its themes and optional weekly schedule on the right.
 */
export function NewSetPage() {
  const pool = use(loadPuzzlePool())
  const lookup = usePuzzleLookup(pool)
  const { sets, create } = useWoodpeckerSets()
  const [progress] = usePersistentState(trainerProgressStore)
  const [runs] = usePersistentState(stormRunsStore)
  const { records: gamePuzzles } = useOwnPuzzles()
  const navigate = useNavigate()
  const nameId = useId()
  const formId = useId()
  const now = useWallClock()

  // A course part links here with its motifs and level already chosen.
  const [params] = useSearchParams()
  const [prefill] = useState(() => readNewSetPrefill(params))

  const [name, setName] = useState(() => prefill?.name ?? `Set ${sets.length + 1}`)
  const [source, setSource] = useState<SetSource>('pool')
  /** Size of a mistakes set; null takes every mistake. */
  const [mistakeSize, setMistakeSize] = useState<number | null>(null)
  const [categories, setCategories] = useState<MistakeCategory[]>([...MISTAKE_CATEGORIES])
  const level = activeProfile(useProfiles()).level
  const [levelId, setLevelId] = useState<string>(() =>
    prefill ? CUSTOM : presetForRating(level?.rating ?? null).id,
  )
  const [custom, setCustom] = useState<[number, number]>(
    prefill ? [prefill.range[0], prefill.range[1]] : [900, 1300],
  )
  const [themes, setThemes] = useState<string[]>(() =>
    (prefill?.themes ?? []).filter((theme) => THEME_KEYS.has(theme)),
  )
  const [size, setSize] = useState<SetSize>(DEFAULT_SET_SIZE)
  const [scheduled, setScheduled] = useState(true)
  const [plan, setPlan] = useState<Schedule>(DEFAULT_SCHEDULE)
  const [tab, setTab] = useState<Tab>('themes')

  const preset = LEVEL_PRESETS.find((option) => option.id === levelId)
  const range: readonly [number, number] = preset ? preset.range : custom

  const inRange = useMemo(
    () => pool.puzzles.filter((puzzle) => puzzle.rating >= range[0] && puzzle.rating <= range[1]),
    [pool, range],
  )
  const counts = useMemo(() => countByTheme(inRange), [inRange])
  /** Findable puzzles per category, so each chip can show its own count. */
  const byCategory = useMemo(() => {
    const ids = mistakeIdsByCategory({
      misses: collectMisses(progress.history, runs),
      ownPuzzles: gamePuzzles,
    })
    return Object.fromEntries(
      MISTAKE_CATEGORIES.map((category) => [
        category,
        lookup ? mistakePuzzleRefs(ids[category], lookup).map((ref) => ref.id) : [],
      ]),
    ) as Record<MistakeCategory, string[]>
  }, [lookup, progress.history, runs, gamePuzzles])
  const mistakes = useMemo(
    () => (lookup ? mistakePuzzleRefs(selectMistakeIds(byCategory, categories), lookup) : []),
    [lookup, byCategory, categories],
  )
  const fromMistakes = source === 'mistakes'
  const poolAvailable = useMemo(() => countAvailable(inRange, range, themes), [inRange, range, themes])
  const available = fromMistakes ? mistakes.length : poolAvailable
  const poolSize =
    size <= poolAvailable ? size : (SET_SIZES.findLast((option) => option <= poolAvailable) ?? 0)
  const mistakesSize = available < MIN_MISTAKE_SET ? 0 : Math.min(mistakeSize ?? available, available)
  const effectiveSize = fromMistakes ? mistakesSize : poolSize

  const schedule = scheduled && plan.days.length > 0 ? plan : null

  const firstMistake = mistakes[0]
  const shown = fromMistakes
    ? firstMistake && lookup?.get(firstMistake.id)
    : examplePuzzle(inRange, { themes, match: 'any' }, (range[0] + range[1]) / 2)
  const example = shown ? preparePuzzle(shown) : null

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (effectiveSize === 0) return
    const set = fromMistakes
      ? create(mistakes, {
          name,
          size: effectiveSize,
          ratingRange: ratingSpan(mistakes),
          schedule,
          source: 'mistakes',
        })
      : create(pool.puzzles, { name, size: effectiveSize, ratingRange: range, themes, schedule })
    void navigate(setPath(set.id))
  }

  return (
    <BoardLayout
      label="Puzzle from the set"
      order={['left', 'right', 'board']}
      phone="picture"
      fill
      left={{
        label: 'Set',
        content: (
          <form id={formId} className={styles.panel} onSubmit={submit}>
            <header className={styles.header}>
              <h1 className={styles.title}>New Woodpecker Set</h1>
              <Link to={WOODPECKER_PATH} className={styles.back}>
                Your Sets
              </Link>
            </header>
            <div className={styles.card}>
              <label className={styles.field} htmlFor={nameId}>
                <span className={styles.label}>Name</span>
                <input
                  id={nameId}
                  className={styles.input}
                  value={name}
                  maxLength={60}
                  required
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <SegmentedControl
                label="Puzzles From"
                columns={2}
                value={source}
                options={SOURCE_OPTIONS}
                onChange={setSource}
              />
              {fromMistakes ? (
                <>
                  <ToggleChips
                    label="Include"
                    stacked
                    options={MISTAKE_CATEGORIES.map((category) => ({
                      value: category,
                      label: `${CATEGORY_LABELS[category]} (${byCategory[category].length})`,
                    }))}
                    selected={categories}
                    onChange={setCategories}
                  />
                  {available < MIN_MISTAKE_SET ? (
                    <p className={styles.hint} role="status">
                      A set needs at least {MIN_MISTAKE_SET} mistakes. Puzzles you miss, and mistakes from
                      your analysed games, are collected here.
                    </p>
                  ) : (
                    <SegmentedControl
                      label="Puzzles in the Set"
                      columns={3}
                      value={mistakeSize === null || mistakeSize >= available ? 0 : mistakeSize}
                      options={[
                        ...SET_SIZES.filter((option) => option < available).map((option) => ({
                          value: option,
                          label: String(option),
                        })),
                        { value: 0, label: `All ${available}` },
                      ]}
                      onChange={(value) => setMistakeSize(value === 0 ? null : value)}
                    />
                  )}
                </>
              ) : (
                <>
                  <SegmentedControl
                    label="Level"
                    columns={1}
                    value={levelId}
                    options={[
                      ...LEVEL_PRESETS.map(({ id, label, range: [min, max] }) => ({
                        value: id,
                        label,
                        detail: `${min}–${max}`,
                      })),
                      { value: CUSTOM, label: 'Custom', detail: `${custom[0]}–${custom[1]}` },
                    ]}
                    onChange={setLevelId}
                  />
                  {!preset && (
                    <div className={styles.range}>
                      <Slider
                        label="Lowest puzzle rating"
                        value={custom[0]}
                        {...CUSTOM_RANGE}
                        onChange={(min) =>
                          setCustom(([, max]) => [Math.min(min, max - CUSTOM_RANGE.step), max])
                        }
                      />
                      <Slider
                        label="Highest puzzle rating"
                        value={custom[1]}
                        {...CUSTOM_RANGE}
                        onChange={(max) =>
                          setCustom(([min]) => [min, Math.max(max, min + CUSTOM_RANGE.step)])
                        }
                      />
                    </div>
                  )}
                  <SegmentedControl
                    label="Puzzles in the Set"
                    columns={SET_SIZES.length}
                    value={poolSize || size}
                    options={SET_SIZES.map((option) => ({
                      value: option,
                      label: String(option),
                      disabled: option > available,
                      hint: option > available ? `Only ${available} puzzles match` : undefined,
                    }))}
                    onChange={setSize}
                  />
                  {effectiveSize === 0 && (
                    <p className={styles.hint} role="status">
                      Too few puzzles match. Choose more themes or another level.
                    </p>
                  )}
                </>
              )}
            </div>
          </form>
        ),
      }}
      right={{
        label: 'Themes and schedule',
        content: (
          <>
            {!fromMistakes && (
              <SegmentedControl
                label="Show"
                hideLabel
                quiet
                value={tab}
                options={TAB_OPTIONS}
                onChange={setTab}
              />
            )}
            {!fromMistakes && tab === 'themes' ? (
              <SetThemes
                selected={themes}
                onToggle={(key) => setThemes((current) => toggleTheme(current, key))}
                counts={counts}
              />
            ) : (
              <SetSchedule
                value={plan}
                scheduled={scheduled}
                onSchedule={setScheduled}
                onChange={setPlan}
                size={effectiveSize}
                now={now}
              />
            )}
            <ActionBar label="Create the set">
              {!fromMistakes && (
                <Button
                  aria-label="Clear themes"
                  disabled={themes.length === 0}
                  onClick={() => setThemes([])}
                >
                  Clear
                </Button>
              )}
              <Button type="submit" form={formId} variant="primary" disabled={effectiveSize === 0}>
                Create
              </Button>
            </ActionBar>
          </>
        ),
      }}
    >
      <Chessboard
        resizable
        fen={example?.startFen ?? INITIAL_FEN}
        orientation={example?.player ?? 'white'}
        lastMove={example && [example.setupMove.from, example.setupMove.to]}
        label="A puzzle from the set"
      />
    </BoardLayout>
  )
}
