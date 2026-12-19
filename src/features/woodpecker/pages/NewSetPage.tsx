import { use, useId, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { Slider } from '@/components/ui/Slider'
import { ToggleChips } from '@/components/ui/ToggleChips'
import { useWallClock } from '@/hooks/useWallClock'
import { ThemeSelector } from '@/features/tactics/components/ThemeSelector'
import { useOwnPuzzles } from '@/features/games/puzzles/store'
import { collectMisses } from '@/features/tactics/mistakes/model'
import { usePuzzleLookup } from '@/features/tactics/puzzleLookup'
import { loadPuzzlePool } from '@/features/tactics/puzzlePool'
import { stormRunsStore } from '@/features/tactics/storm/persistence'
import { trainerProgressStore } from '@/features/tactics/trainer/persistence'
import { useProfiles } from '@/features/profiles/actions'
import { activeProfile } from '@/features/profiles/model'
import { usePersistentState } from '@/hooks/usePersistentState'
import { countByTheme, THEME_KEYS, toggleTheme } from '@/features/tactics/themeFilter'
import { cx } from '@/lib/cx'
import { formatDate } from '@/lib/format'
import {
  MISTAKE_CATEGORIES,
  mistakeIdsByCategory,
  mistakePuzzleRefs,
  ratingSpan,
  selectMistakeIds,
  type MistakeCategory,
} from '../mistakeSource'
import { countAvailable, DEFAULT_TARGET_CYCLES, type SetSource } from '../model'
import {
  CUSTOM_RANGE,
  DEFAULT_SET_SIZE,
  LEVEL_PRESETS,
  presetForRating,
  SET_SIZES,
  type SetSize,
} from '../presets'
import {
  DEFAULT_SCHEDULE,
  daysNeeded,
  describeDays,
  PER_DAY_OPTIONS,
  projectedFinish,
  WEEKDAYS,
  type Weekday,
} from '../schedule'
import { useWoodpeckerSets } from '../useWoodpeckerSets'
import styles from './NewSetPage.module.css'
import { readNewSetPrefill, setPath, WOODPECKER_PATH } from '../paths'

const CUSTOM = 'custom'

/** The smallest set worth cycling through: fewer puzzles would be memorised, not learnt. */
const MIN_MISTAKE_SET = 10

const SOURCE_OPTIONS: readonly { value: SetSource; label: string }[] = [
  { value: 'pool', label: 'Puzzle library' },
  { value: 'mistakes', label: 'Your mistakes' },
]

const CATEGORY_LABELS: Record<MistakeCategory, string> = {
  'missed-puzzles': 'Puzzles you missed',
  'missed-wins': 'Tactics missed in your games',
  'game-blunders': 'Your blunders in games',
}

/** Creating a Woodpecker set: level, themes, size and an optional weekly schedule. */
export function NewSetPage() {
  const pool = use(loadPuzzlePool())
  const lookup = usePuzzleLookup(pool)
  const { sets, create } = useWoodpeckerSets()
  const [progress] = usePersistentState(trainerProgressStore)
  const [runs] = usePersistentState(stormRunsStore)
  const { records: gamePuzzles } = useOwnPuzzles()
  const navigate = useNavigate()
  const nameId = useId()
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
  const [perDay, setPerDay] = useState<number>(DEFAULT_SCHEDULE.perDay)
  const [days, setDays] = useState<Weekday[]>(DEFAULT_SCHEDULE.days)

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

  const schedule = scheduled && days.length > 0 ? { perDay, days } : null
  const finish = schedule ? projectedFinish(effectiveSize, schedule, now) : null

  const toggleDay = (day: Weekday) =>
    setDays((current) => (current.includes(day) ? current.filter((d) => d !== day) : [...current, day]))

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
    <form className={styles.page} onSubmit={submit}>
      <header className={styles.intro}>
        <Link to={WOODPECKER_PATH} className={styles.back}>
          ← Your sets
        </Link>
        <h1 className={styles.title}>new woodpecker set</h1>
        <p className={styles.lead}>
          A fixed set you will solve {DEFAULT_TARGET_CYCLES} times, each cycle faster than the last.
        </p>
      </header>

      <section className={styles.card} aria-labelledby={`${nameId}-basics`}>
        <h2 id={`${nameId}-basics`} className={styles.heading}>
          Set
        </h2>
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

        <SegmentedControl label="Puzzles from" value={source} options={SOURCE_OPTIONS} onChange={setSource} />
        {fromMistakes ? (
          <>
            <ToggleChips
              label="Include"
              options={MISTAKE_CATEGORIES.map((category) => ({
                value: category,
                label: `${CATEGORY_LABELS[category]} (${byCategory[category].length})`,
              }))}
              selected={categories}
              onChange={setCategories}
            />
            <p className={styles.hint}>
              {available === 0
                ? 'No mistakes here yet. Puzzles you miss, and puzzles made from your analysed games, are collected as you train and play.'
                : `${available} ${available === 1 ? 'puzzle' : 'puzzles'} selected. Drilling your own mistakes until they are automatic is the Woodpecker idea at its sharpest.`}
              {available > 0 && available < MIN_MISTAKE_SET && ` You need at least ${MIN_MISTAKE_SET}.`}
            </p>
          </>
        ) : (
          <>
            <SegmentedControl
              label="Level"
              value={levelId}
              options={[
                ...LEVEL_PRESETS.map(({ id, label }) => ({ value: id, label })),
                { value: CUSTOM, label: 'Custom' },
              ]}
              onChange={setLevelId}
            />
            {preset ? (
              <p className={styles.hint}>
                {preset.description} · rated {preset.range[0]}–{preset.range[1]}
              </p>
            ) : (
              <div className={styles.range}>
                <span className={styles.label}>From</span>
                <Slider
                  label="Lowest puzzle rating"
                  value={custom[0]}
                  {...CUSTOM_RANGE}
                  onChange={(min) => setCustom(([, max]) => [Math.min(min, max - CUSTOM_RANGE.step), max])}
                />
                <span className={styles.label}>to</span>
                <Slider
                  label="Highest puzzle rating"
                  value={custom[1]}
                  {...CUSTOM_RANGE}
                  onChange={(max) => setCustom(([min]) => [min, Math.max(max, min + CUSTOM_RANGE.step)])}
                />
              </div>
            )}
          </>
        )}
      </section>

      {!fromMistakes && (
        <section className={styles.card} aria-labelledby={`${nameId}-themes`}>
          <div className={styles.headingRow}>
            <h2 id={`${nameId}-themes`} className={styles.heading}>
              Themes
            </h2>
            {themes.length > 0 && (
              <button type="button" className={styles.linkButton} onClick={() => setThemes([])}>
                clear ({themes.length})
              </button>
            )}
          </div>
          <p className={styles.hint}>
            {themes.length === 0
              ? 'No theme selected: puzzles from every theme. Pick motives to focus the set.'
              : 'Puzzles with any of the selected themes. Numbers show how many exist at this level.'}
          </p>
          <ThemeSelector
            selected={themes}
            onToggle={(key) => setThemes((current) => toggleTheme(current, key))}
            counts={counts}
            variant="chips"
          />
        </section>
      )}

      <section className={styles.card} aria-labelledby={`${nameId}-size`}>
        <h2 id={`${nameId}-size`} className={styles.heading}>
          Size
        </h2>
        {fromMistakes ? (
          <SegmentedControl
            label="Puzzles in the set"
            value={mistakeSize === null || mistakeSize >= available ? 0 : mistakeSize}
            options={[
              ...SET_SIZES.filter((option) => option < available).map((option) => ({
                value: option,
                label: String(option),
              })),
              { value: 0, label: `All ${available}`, disabled: available < MIN_MISTAKE_SET },
            ]}
            onChange={(value) => setMistakeSize(value === 0 ? null : value)}
          />
        ) : (
          <>
            <SegmentedControl
              label="Puzzles in the set"
              value={poolSize || size}
              options={SET_SIZES.map((option) => ({
                value: option,
                label: String(option),
                disabled: option > available,
                hint: option > available ? `Only ${available} puzzles match` : undefined,
              }))}
              onChange={setSize}
            />
            <p className={styles.hint}>
              {available.toLocaleString()} puzzles match.{' '}
              {effectiveSize === 0 && 'Choose more themes or a wider rating range.'}
            </p>
          </>
        )}
      </section>

      <section className={styles.card} aria-labelledby={`${nameId}-schedule`}>
        <h2 id={`${nameId}-schedule`} className={styles.heading}>
          Schedule
        </h2>
        <SegmentedControl
          label="Training plan"
          value={scheduled ? 'daily' : 'free'}
          options={[
            { value: 'daily', label: 'Daily goal' },
            { value: 'free', label: 'No schedule' },
          ]}
          onChange={(value) => setScheduled(value === 'daily')}
        />
        {scheduled && (
          <>
            <SegmentedControl
              label="Puzzles per day"
              value={perDay}
              options={PER_DAY_OPTIONS.map((option) => ({ value: option, label: String(option) }))}
              onChange={setPerDay}
            />
            <div className={styles.field}>
              <span className={styles.label} id={`${nameId}-days`}>
                Training days
              </span>
              <div className={styles.days} role="group" aria-labelledby={`${nameId}-days`}>
                {WEEKDAYS.map(({ day, short, long }) => (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={days.includes(day)}
                    aria-label={long}
                    className={cx(styles.day, days.includes(day) && styles.dayOn)}
                    onClick={() => toggleDay(day)}
                  >
                    {short}
                  </button>
                ))}
              </div>
            </div>
            <p className={styles.summary}>
              {schedule ? (
                <>
                  {perDay} puzzles, {describeDays(days)}: cycle 1 takes{' '}
                  <strong>{daysNeeded(effectiveSize, schedule)} training days</strong>
                  {finish !== null && <>, finishing around {formatDate(finish)}</>}.
                </>
              ) : (
                'Pick at least one training day.'
              )}
            </p>
          </>
        )}
      </section>

      <div className={styles.actions}>
        <Button type="submit" variant="primary" disabled={effectiveSize === 0}>
          Create set of {effectiveSize} puzzles
        </Button>
      </div>
    </form>
  )
}
