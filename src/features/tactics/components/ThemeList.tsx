import { Link } from 'react-router'
import { cx } from '@/lib/cx'
import type { ThemeCategory } from '../themeFilter'
import { themeMenuPath, themeTitle } from '../themeMenu'
import styles from './ThemeList.module.css'

interface ThemeListProps {
  group: ThemeCategory
  selected: readonly string[]
  /** Adds or removes a theme; without it, each theme links to its place in the theme menu. */
  onToggle?: ((key: string) => void) | undefined
  /** Puzzles available per theme; one without any cannot be added. */
  counts?: ReadonlyMap<string, number>
}

/** A group's themes as equal buttons. */
export function ThemeList({ group, selected, onToggle, counts }: ThemeListProps) {
  return (
    <ul className={styles.themes} aria-label={themeTitle(group.label)}>
      {group.themes.map(({ key, name, description }) => {
        const chosen = selected.includes(key)
        const className = cx(styles.theme, chosen && styles.chosen)
        return (
          <li key={key}>
            {onToggle ? (
              <button
                type="button"
                className={className}
                aria-pressed={chosen}
                disabled={counts !== undefined && !counts.get(key) && !chosen}
                title={description}
                onClick={() => onToggle(key)}
              >
                {themeTitle(name)}
              </button>
            ) : (
              <Link
                to={themeMenuPath(group.id, key)}
                replace
                preventScrollReset
                className={className}
                aria-current={chosen ? 'true' : undefined}
              >
                {themeTitle(name)}
              </Link>
            )}
          </li>
        )
      })}
    </ul>
  )
}
