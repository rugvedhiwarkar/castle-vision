import { useState } from 'react'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { ThemeList } from '@/features/tactics/components/ThemeList'
import { THEME_CATEGORIES } from '@/features/tactics/themeFilter'
import { themeTitle } from '@/features/tactics/themeMenu'

interface SetThemesProps {
  selected: readonly string[]
  onToggle: (key: string) => void
  /** Puzzles per theme at the set's level. */
  counts: ReadonlyMap<string, number>
}

/** The themes a new set is limited to, one group at a time; a dot marks the groups that hold a chosen one. */
export function SetThemes({ selected, onToggle, counts }: SetThemesProps) {
  const chosenIn = (themes: readonly { key: string }[]) => themes.some(({ key }) => selected.includes(key))
  const [groupId, setGroupId] = useState(
    () => (THEME_CATEGORIES.find(({ themes }) => chosenIn(themes)) ?? THEME_CATEGORIES[0])?.id ?? '',
  )
  const group = THEME_CATEGORIES.find(({ id }) => id === groupId)

  return (
    <>
      <SegmentedControl
        label="Theme group"
        hideLabel
        quiet
        columns={3}
        value={groupId}
        options={THEME_CATEGORIES.map(({ id, label, themes }) => ({
          value: id,
          label: themeTitle(label),
          mark: chosenIn(themes) ? 'with chosen themes' : undefined,
        }))}
        onChange={setGroupId}
      />
      {group && <ThemeList group={group} selected={selected} onToggle={onToggle} counts={counts} />}
    </>
  )
}
