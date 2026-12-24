import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router'
import { cx } from '@/lib/cx'
import { menuFocusTarget } from './menuKeys'
import type { PageLink } from './sections'
import styles from './NavMenu.module.css'

/** Grace period for the pointer to cross the gap between the bar and the menu. */
const CLOSE_DELAY_MS = 140

/** Closes the menu now open: the bar shows one at a time. */
let dismissOpenMenu: (() => void) | null = null

interface NavMenuProps {
  /** What the bar shows: a name, or an avatar and a name. */
  trigger: ReactNode
  /** The menu's accessible name, when the trigger alone does not say it. */
  label?: string
  /** The current page is in this menu. */
  active?: boolean
  /** Which edge of the trigger the menu lines up with. */
  align?: 'start' | 'end'
  children: ReactNode
}

/**
 * A top bar dropdown of links, as on Lichess: it opens on hover and on click, and from
 * the keyboard with Enter or ArrowDown, then arrows move through its links and Escape
 * returns to the bar. Leaving it with the pointer or the focus closes it, as do a click
 * elsewhere and following a link. A disclosure of links rather than an ARIA menu, which suits navigation.
 */
export function NavMenu({ trigger, label, active = false, align = 'start', children }: NavMenuProps) {
  const { pathname } = useLocation()
  // Remembers where it was opened: any navigation, following one of its links included, closes it.
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === pathname
  const setOpen = (value: boolean) => setOpenAt(value ? pathname : null)
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  /** Opened by hovering: a click then keeps it open instead of closing it under the pointer. */
  const byHover = useRef(false)
  const focusFirst = useRef(false)

  const cancelClose = () => window.clearTimeout(closeTimer.current)
  const close = () => {
    cancelClose()
    byHover.current = false
    setOpen(false)
  }

  useEffect(() => {
    const timer = closeTimer
    return () => window.clearTimeout(timer.current)
  }, [])

  // While open, a click anywhere else or Escape closes it, whichever menu or page has focus.
  useEffect(() => {
    if (!open) return
    const dismiss = () => {
      byHover.current = false
      setOpenAt(null)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) dismiss()
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const focusInside = rootRef.current?.contains(document.activeElement) ?? false
      dismiss()
      if (focusInside) buttonRef.current?.focus()
    }
    // Hovering another menu opens it without a click, so it has to close this one itself.
    dismissOpenMenu?.()
    dismissOpenMenu = dismiss
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      if (dismissOpenMenu === dismiss) dismissOpenMenu = null
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open || !focusFirst.current) return
    focusFirst.current = false
    links(panelRef.current)[0]?.focus()
  }, [open])

  // Only a mouse hovers: a tap also enters and leaves, and would close the menu it has just opened.
  const onPointerEnter = (event: ReactPointerEvent) => {
    if (event.pointerType !== 'mouse') return
    cancelClose()
    if (!open) byHover.current = true
    setOpen(true)
  }
  const onPointerLeave = (event: ReactPointerEvent) => {
    if (event.pointerType !== 'mouse' || !byHover.current) return
    cancelClose()
    closeTimer.current = window.setTimeout(close, CLOSE_DELAY_MS)
  }

  const onClick = () => {
    if (open && byHover.current) {
      byHover.current = false
      return
    }
    setOpen(!open)
  }

  const onButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowDown') return
    event.preventDefault()
    focusFirst.current = true
    setOpen(true)
  }

  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const all = links(panelRef.current)
    const target = menuFocusTarget(event.key, all.indexOf(document.activeElement as HTMLElement), all.length)
    if (target === null) return
    event.preventDefault()
    all[target]?.focus()
  }

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!rootRef.current?.contains(event.relatedTarget as Node | null)) close()
  }

  const onPanelClick = (event: MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('a')) close()
  }

  return (
    <div
      ref={rootRef}
      className={styles.root}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onBlur={onBlur}
    >
      <button
        ref={buttonRef}
        type="button"
        className={cx(styles.trigger, active && styles.triggerActive)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        onClick={onClick}
        onKeyDown={onButtonKeyDown}
      >
        {trigger}
        <ChevronDown size={14} aria-hidden="true" className={styles.chevron} />
      </button>
      <div
        ref={panelRef}
        id={panelId}
        className={cx(styles.panel, align === 'end' && styles.alignEnd)}
        hidden={!open}
        onKeyDown={onPanelKeyDown}
        onClick={onPanelClick}
      >
        <div className={styles.panelBody}>{children}</div>
      </div>
    </div>
  )
}

/** What the arrow keys move through: every link and toggle not folded away. */
const links = (panel: HTMLElement | null): HTMLElement[] =>
  [...(panel?.querySelectorAll<HTMLElement>('a, button') ?? [])].filter(
    (element) => !element.parentElement?.closest('[hidden]'),
  )

/** One page in a menu: its icon, name and a line about it. */
export function MenuItem({ page, description }: { page: PageLink; description?: string | undefined }) {
  return (
    <NavLink
      to={page.path}
      end={page.end ?? false}
      className={({ isActive }) => cx(styles.item, isActive && styles.itemActive)}
    >
      <MenuItemContent icon={<page.icon size={18} />} label={page.label} description={description} />
    </NavLink>
  )
}

/** A link in a menu that is not a page of its own, such as a card on one: it is never marked as the current page. */
export function LinkMenuItem({
  to,
  icon,
  label,
  description,
}: {
  to: string
  icon: ReactNode
  label: string
  description?: string | undefined
}) {
  return (
    <Link to={to} className={styles.item}>
      <MenuItemContent icon={icon} label={label} description={description} />
    </Link>
  )
}

/** A link to another site in a menu, such as the feedback form. */
export function ExternalMenuItem({
  href,
  icon,
  label,
  description,
}: {
  href: string
  icon: ReactNode
  label: string
  description?: string | undefined
}) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={styles.item}>
      <MenuItemContent icon={icon} label={label} description={description} />
    </a>
  )
}

function MenuItemContent({
  icon,
  label,
  description,
}: {
  icon: ReactNode
  label: string
  description?: string | undefined
}) {
  return (
    <>
      <span className={styles.icon} aria-hidden="true">
        {icon}
      </span>
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
    </>
  )
}

interface MenuExpanderProps {
  page: PageLink
  open: boolean
  /** The current page is among its sub-pages. */
  active: boolean
  /** The id of the {@link MenuSidePages} it shows and hides. */
  controls: string
  onToggle: () => void
}

/** An entry that shows or hides its sub-pages in the column to the right of the list. */
export function MenuExpander({ page, open, active, controls, onToggle }: MenuExpanderProps) {
  return (
    <button
      type="button"
      className={cx(styles.item, styles.expander, active && styles.itemActive)}
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
    >
      <MenuItemContent icon={<page.icon size={18} />} label={page.label} />
      <ChevronRight size={16} aria-hidden="true" className={styles.expanderChevron} />
    </button>
  )
}

interface MenuSidePagesProps {
  id: string
  title: string
  pages: readonly PageLink[]
  hidden: boolean
}

/** A section's sub-pages, in their own column beside the menu's list. */
export function MenuSidePages({ id, title, pages, hidden }: MenuSidePagesProps) {
  const titleId = useId()
  return (
    <div id={id} className={styles.sidePages} hidden={hidden}>
      <p id={titleId} className={styles.sideTitle}>
        {title}
      </p>
      <ul className={styles.sideList} aria-labelledby={titleId}>
        {pages.map((page) => (
          <li key={page.path}>
            <MenuItem page={page} />
          </li>
        ))}
      </ul>
    </div>
  )
}
