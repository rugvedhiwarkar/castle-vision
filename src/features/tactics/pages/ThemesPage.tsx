import { use } from 'react'
import { useSearchParams } from 'react-router'
import { Chessboard } from '@/components/chessboard/Chessboard'
import { ActionBar } from '@/components/ui/ActionBar'
import { BoardLayout } from '@/components/ui/BoardLayout'
import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { usePersistentState } from '@/hooks/usePersistentState'
import { ThemeChoice } from '../components/ThemeChoice'
import { ThemeGroups } from '../components/ThemeGroups'
import { preparePuzzle } from '../puzzle'
import { loadPuzzlePool } from '../puzzlePool'
import { themeName, toggleTheme, type ThemeMatch } from '../themeFilter'
import { examplePuzzle, parseThemeMenu, themeTitle } from '../themeMenu'
import { themeTrainerPath, type ThemeQuery } from '../themeQuery'
import { trainerProgressStore, trainerSettingsStore } from '../trainer/persistence'

const MODE_OPTIONS: readonly { value: 'one' | 'several'; label: string }[] = [
  { value: 'one', label: 'One Theme' },
  { value: 'several', label: 'Several' },
]

const MATCH_OPTIONS: readonly { value: ThemeMatch; label: string }[] = [
  { value: 'any', label: 'Any of These' },
  { value: 'all', label: 'All of These' },
]

/** The names of a selection, shortened so that a long one stays a title. */
function selectionTitle(themes: readonly string[]): string {
  const names = themes.map((key) => themeTitle(themeName(key)))
  if (names.length === 0) return 'Several Themes'
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ')
}

/**
 * `/puzzles/themes?group=&theme=`: every puzzle theme by group, with an example of what is chosen on the board.
 * One theme at a time, or several combined, which are kept in the trainer's settings between visits.
 */
export function ThemesPage() {
  const { puzzles } = use(loadPuzzlePool())
  const [params] = useSearchParams()
  const [{ themes, match, multiSelect }, setSettings] = usePersistentState(trainerSettingsStore)
  const [{ glicko }] = usePersistentState(trainerProgressStore)
  const menu = parseThemeMenu(params)
  if (!menu) return null

  const chosen: ThemeQuery = multiSelect ? { themes, match } : { themes: [menu.theme.key], match: 'any' }
  const puzzle = examplePuzzle(puzzles, chosen, glicko.rating)
  const example = puzzle && preparePuzzle(puzzle)
  const title = multiSelect ? selectionTitle(themes) : themeTitle(menu.theme.name)
  const ready = example !== null && chosen.themes.length > 0

  return (
    <BoardLayout
      label="Example puzzle"
      order={['left', 'board', 'right']}
      phone="picture"
      fill
      left={{
        label: 'Theme groups',
        content: <ThemeGroups currentId={menu.group.id} selected={multiSelect ? themes : []} />,
      }}
      right={{
        label: 'Themes',
        content: (
          <>
            <SegmentedControl
              label="Train"
              hideLabel
              quiet
              value={multiSelect ? 'several' : 'one'}
              options={MODE_OPTIONS}
              onChange={(mode) => setSettings((current) => ({ ...current, multiSelect: mode === 'several' }))}
            />
            <ThemeChoice
              title={title}
              group={menu.group}
              selected={chosen.themes}
              onToggle={
                multiSelect
                  ? (key) =>
                      setSettings((current) => ({ ...current, themes: toggleTheme(current.themes, key) }))
                  : undefined
              }
            >
              {!multiSelect && <p>{menu.theme.description}</p>}
              {multiSelect && themes.length < 2 && <p>Choose themes from any group.</p>}
              {multiSelect && themes.length > 1 && (
                <SegmentedControl
                  label="Puzzles must have"
                  hideLabel
                  value={match}
                  options={MATCH_OPTIONS}
                  onChange={(next) => setSettings((current) => ({ ...current, match: next }))}
                />
              )}
              {!example && <p role="status">No puzzle has all of these.</p>}
            </ThemeChoice>
            <ActionBar label="Start training">
              {multiSelect && themes.length > 0 ? (
                <Button onClick={() => setSettings((current) => ({ ...current, themes: [] }))}>Clear</Button>
              ) : (
                <ButtonLink to="/puzzles" title="Puzzles from every theme">
                  Mix
                </ButtonLink>
              )}
              {ready ? (
                <ButtonLink variant="primary" to={themeTrainerPath(chosen)}>
                  Start
                </ButtonLink>
              ) : (
                <Button variant="primary" disabled>
                  Start
                </Button>
              )}
            </ActionBar>
          </>
        ),
      }}
    >
      <Chessboard
        resizable
        fen={example?.startFen}
        orientation={example?.player ?? 'white'}
        lastMove={example && [example.setupMove.from, example.setupMove.to]}
        label={`${title}: an example puzzle`}
      />
    </BoardLayout>
  )
}
