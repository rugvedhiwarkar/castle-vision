import { Link } from 'react-router'
import { cx } from '@/lib/cx'
import { THEME_CATEGORIES, type PuzzleTheme } from '../themeFilter'
import { ThemeIcon } from '../themeIcons'
import styles from './ThemeSelector.module.css'

interface ThemeSelectorProps {
  selected: readonly string[]
  /** Called with the theme to add or remove; apply it to the latest selection (see toggleTheme). */
  onToggle: (key: string) => void
  /**
   * Pick mode: each theme is a link (to this URL) that starts training it straight away,
   * as on lichess.org/training/themes. Without it, themes are toggles for a selection.
   */
  pickHref?: ((key: string) => string) | undefined
  /** Puzzles available per theme, shown on each option. */
  counts?: ReadonlyMap<string, number>
  /** `cards` shows Lichess's description under each theme; `chips` is compact. */
  variant?: 'cards' | 'chips'
}

const formatCount = (count: number) => (count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count))

/**
 * Lichess's puzzle themes by category, each with its icon. Either a set of toggles (pick
 * any number of motives to practise together) or, in pick mode, links that start one
 * theme at once. Themes with no puzzles are disabled.
 */
export function ThemeSelector({
  selected,
  onToggle,
  pickHref,
  counts,
  variant = 'cards',
}: ThemeSelectorProps) {
  return (
    <div className={cx(styles.root, styles[variant])}>
      {THEME_CATEGORIES.map((category) => (
        <section
          key={category.id}
          className={styles.category}
          aria-labelledby={`theme-category-${category.id}`}
        >
          <h3 id={`theme-category-${category.id}`} className={styles.categoryTitle}>
            {category.label}
          </h3>
          <div className={styles.grid}>
            {category.themes.map((theme) => {
              const count = counts?.get(theme.key)
              const content = <ThemeContent theme={theme} count={count} variant={variant} />
              const title = variant === 'chips' ? theme.description : undefined

              if (pickHref) {
                return count === 0 ? (
                  <span key={theme.key} className={cx(styles.theme, styles.empty)} aria-disabled="true">
                    {content}
                  </span>
                ) : (
                  <Link key={theme.key} to={pickHref(theme.key)} title={title} className={styles.theme}>
                    {content}
                  </Link>
                )
              }

              const pressed = selected.includes(theme.key)
              return (
                <button
                  key={theme.key}
                  type="button"
                  aria-pressed={pressed}
                  disabled={count === 0 && !pressed}
                  title={title}
                  className={cx(styles.theme, pressed && styles.pressed)}
                  onClick={() => onToggle(theme.key)}
                >
                  {content}
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

function ThemeContent({
  theme,
  count,
  variant,
}: {
  theme: PuzzleTheme
  count: number | undefined
  variant: 'cards' | 'chips'
}) {
  return (
    <>
      <span className={styles.icon} aria-hidden="true">
        <ThemeIcon
          theme={theme.key}
          size={variant === 'chips' ? 14 : 20}
          strokeWidth={variant === 'chips' ? 2.25 : 2}
        />
      </span>
      <span className={styles.body}>
        <span className={styles.head}>
          <span className={styles.name}>{theme.name}</span>
          {count !== undefined && (
            <span className={styles.count} aria-label={`${count} puzzles`}>
              {formatCount(count)}
            </span>
          )}
        </span>
        {variant === 'cards' && <span className={styles.description}>{theme.description}</span>}
      </span>
    </>
  )
}
