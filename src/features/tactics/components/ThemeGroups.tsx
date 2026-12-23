import {
  BookOpen,
  Castle,
  ChessKing,
  Crown,
  Puzzle,
  Ruler,
  Sparkles,
  Swords,
  Target,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import { cx } from '@/lib/cx'
import { THEME_CATEGORIES } from '../themeFilter'
import { themeMenuPath, themeTitle } from '../themeMenu'
import styles from './ThemeGroups.module.css'

const GROUP_ICONS: Readonly<Record<string, LucideIcon>> = {
  phases: BookOpen,
  motifs: Swords,
  advanced: Sparkles,
  mates: Crown,
  'mate-patterns': ChessKing,
  'special-moves': Castle,
  goals: Target,
  lengths: Ruler,
  origin: Trophy,
}

/** Left of the theme menu's board: the groups of themes, marking those that hold a theme in `selected`. */
export function ThemeGroups({ currentId, selected }: { currentId: string; selected: readonly string[] }) {
  return (
    <nav className={styles.panel} aria-label="Theme groups">
      <h1 className={styles.title}>Puzzle Themes</h1>
      <ul className={styles.list}>
        {THEME_CATEGORIES.map(({ id, label, themes }) => {
          const Icon = GROUP_ICONS[id] ?? Puzzle
          const current = id === currentId
          return (
            <li key={id}>
              <Link
                to={themeMenuPath(id)}
                replace
                preventScrollReset
                className={cx(styles.group, current && styles.current)}
                aria-current={current ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                {themeTitle(label)}
                {themes.some(({ key }) => selected.includes(key)) && (
                  <span className={styles.mark}>
                    <span className="visually-hidden">, with chosen themes</span>
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
