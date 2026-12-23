import type { ReactNode } from 'react'
import type { ThemeCategory } from '../themeFilter'
import styles from './ThemeChoice.module.css'
import { ThemeList } from './ThemeList'

interface ThemeChoiceProps {
  title: string
  /** Under the title: what the theme is, or how several are combined. */
  children: ReactNode
  group: ThemeCategory
  selected: readonly string[]
  /** Adds or removes a theme; without it, choosing a theme shows it instead of the last one. */
  onToggle?: ((key: string) => void) | undefined
}

/** Right of the theme menu's board: what is chosen, and the group's themes to choose from. */
export function ThemeChoice({ title, children, group, selected, onToggle }: ThemeChoiceProps) {
  return (
    <>
      <section className={styles.card} aria-live="polite">
        <h2 className={styles.title}>{title}</h2>
        {children}
      </section>
      <ThemeList group={group} selected={selected} onToggle={onToggle} />
    </>
  )
}
