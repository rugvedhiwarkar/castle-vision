import { useId, type ReactNode } from 'react'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { cx } from '@/lib/cx'
import { sectionContentId } from './sectionIds'
import styles from './SettingsSection.module.css'

interface SettingsSectionProps {
  id: string
  title: string
  collapsed: boolean
  onToggle: () => void
  children: ReactNode
}

/** A collapsible group of settings (disclosure pattern: the heading is the toggle). */
export function SettingsSection({ id, title, collapsed, onToggle, children }: SettingsSectionProps) {
  const contentId = sectionContentId(id)
  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className={styles.heading}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={!collapsed}
          aria-controls={contentId}
          onClick={onToggle}
        >
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={cx(styles.chevron, collapsed && styles.collapsed)}
          />
          {title}
        </button>
      </h2>
      <div id={contentId} className={styles.rows} hidden={collapsed}>
        {children}
      </div>
    </section>
  )
}

interface SettingRowProps {
  icon: LucideIcon
  title: string
  description?: ReactNode
  children: ReactNode
  /** Place the control under the text instead of beside it (for wide controls such as grids). */
  stacked?: boolean
}

/** One setting: icon, title and description on the left, its control on the right. */
export function SettingRow({ icon: Icon, title, description, children, stacked = false }: SettingRowProps) {
  return (
    <div className={cx(styles.row, stacked && styles.stacked)}>
      <div className={styles.text}>
        <span className={styles.title}>
          <Icon size={16} aria-hidden="true" />
          {title}
        </span>
        {description && <span className={styles.description}>{description}</span>}
      </div>
      <div className={styles.control}>{children}</div>
    </div>
  )
}

interface CollapsibleSettingRowProps {
  icon: LucideIcon
  title: string
  /** What is chosen now, so a closed row still says it. */
  current: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}

/** A setting whose control is long enough to fold away: its title opens and closes it. */
export function CollapsibleSettingRow({
  icon: Icon,
  title,
  current,
  open,
  onToggle,
  children,
}: CollapsibleSettingRowProps) {
  const contentId = useId()
  return (
    <div className={cx(styles.row, styles.stacked)}>
      <button
        type="button"
        className={styles.rowToggle}
        aria-expanded={open}
        aria-controls={contentId}
        onClick={onToggle}
      >
        <span className={styles.title}>
          <Icon size={16} aria-hidden="true" />
          {title}
        </span>
        <span className={styles.current}>{current}</span>
        <ChevronDown size={16} aria-hidden="true" className={cx(styles.chevron, !open && styles.collapsed)} />
      </button>
      <div id={contentId} className={styles.control} hidden={!open}>
        {open && children}
      </div>
    </div>
  )
}
