import { use, useMemo } from 'react'
import { Play, Shuffle, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { usePersistentState } from '@/hooks/usePersistentState'
import { ThemeSelector } from '../components/ThemeSelector'
import { loadPuzzlePool } from '../puzzlePool'
import { countByTheme, themeName, toggleTheme, type ThemeMatch } from '../themeFilter'
import { themeTrainerPath } from '../themeQuery'
import { isProvisional } from '../trainer/glicko'
import { trainerProgressStore, trainerSettingsStore } from '../trainer/persistence'
import { matchingPuzzles } from '../trainer/selection'
import styles from './ThemesPage.module.css'

const MODE_OPTIONS: readonly { value: 'one' | 'several'; label: string }[] = [
  { value: 'one', label: 'one theme' },
  { value: 'several', label: 'several themes' },
]

const MATCH_OPTIONS: readonly { value: ThemeMatch; label: string }[] = [
  { value: 'any', label: 'any theme' },
  { value: 'all', label: 'all themes' },
]

const pickHref = (key: string) => themeTrainerPath({ themes: [key], match: 'any' })

/**
 * The theme menu, after lichess.org/training/themes. By default a theme is a link that
 * starts training it; "several themes" turns the menu into toggles to combine motives.
 */
export function ThemesPage() {
  const pool = use(loadPuzzlePool())
  const navigate = useNavigate()
  const [settings, setSettings] = usePersistentState(trainerSettingsStore)
  const [progress] = usePersistentState(trainerProgressStore)
  const { glicko, history } = progress
  const { themes, match, multiSelect } = settings

  const counts = useMemo(() => countByTheme(pool.puzzles), [pool])
  const available = useMemo(
    () => matchingPuzzles(pool.puzzles, { themes, match }).length,
    [pool, themes, match],
  )
  const selectedNames = themes.map(themeName)
  const solved = history.filter((round) => round.solved).length

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>puzzle themes</h1>
        <p className={styles.lead}>
          {multiSelect
            ? 'Select every motive you want in the mix, then start. Puzzles adapt to your rating.'
            : 'Pick a motive to train it straight away. Puzzles come from the Lichess database and adapt to your rating.'}
        </p>
      </header>

      <section className={styles.bar} aria-label="Training options">
        <div className={styles.rating}>
          <span className={styles.ratingValue}>
            {Math.round(glicko.rating)}
            {isProvisional(glicko) && <span title="Provisional: needs more puzzles">?</span>}
          </span>
          <span className={styles.ratingLabel}>
            puzzle rating · {history.length} played
            {history.length > 0 && ` · ${Math.round((solved / history.length) * 100)}% solved`}
          </span>
        </div>

        <SegmentedControl
          label="Train"
          value={multiSelect ? 'several' : 'one'}
          options={MODE_OPTIONS}
          onChange={(mode) => setSettings((current) => ({ ...current, multiSelect: mode === 'several' }))}
        />

        {multiSelect && themes.length > 1 && (
          <SegmentedControl
            label="Puzzles must have"
            value={match}
            options={MATCH_OPTIONS}
            onChange={(next) => setSettings((current) => ({ ...current, match: next }))}
          />
        )}

        <div className={styles.start}>
          {multiSelect ? (
            <>
              <p className={styles.selection} aria-live="polite">
                {themes.length === 0
                  ? 'Nothing selected yet.'
                  : `${selectedNames.slice(0, 4).join(', ')}${selectedNames.length > 4 ? ` +${selectedNames.length - 4}` : ''}`}
                {themes.length > 0 && (
                  <span className={styles.available}> · {available.toLocaleString()} puzzles</span>
                )}
              </p>
              <div className={styles.startButtons}>
                {themes.length > 0 && (
                  <Button onClick={() => setSettings((current) => ({ ...current, themes: [] }))}>
                    <X size={16} aria-hidden="true" />
                    clear
                  </Button>
                )}
                <Button
                  variant="primary"
                  disabled={themes.length === 0 || available === 0}
                  onClick={() => void navigate(themeTrainerPath({ themes, match }))}
                >
                  <Play size={16} aria-hidden="true" />
                  start
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className={styles.selection}>Not sure? The healthy mix serves a bit of everything.</p>
              <ButtonLink to="/puzzles">
                <Shuffle size={16} aria-hidden="true" />
                healthy mix
              </ButtonLink>
            </>
          )}
        </div>
      </section>

      <ThemeSelector
        selected={themes}
        counts={counts}
        pickHref={multiSelect ? undefined : pickHref}
        onToggle={(key) =>
          setSettings((current) => ({ ...current, themes: toggleTheme(current.themes, key) }))
        }
      />

      <p className={styles.credit}>
        Puzzles and theme descriptions from the{' '}
        <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer">
          Lichess puzzle database
        </a>{' '}
        (CC0).
      </p>
    </div>
  )
}
