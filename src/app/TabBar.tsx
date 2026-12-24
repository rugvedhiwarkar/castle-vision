import { Link } from 'react-router'
import { cx } from '@/lib/cx'
import { TABS, tabContains } from './sections'
import styles from './TabBar.module.css'

/** The app's areas along the bottom edge of narrow screens, within reach of a thumb. */
export function TabBar({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Main" className={cx(styles.tabBar, 'glass')} data-tab-bar="">
      {TABS.map((tab) => {
        const active = tabContains(tab, pathname)
        return (
          <Link
            key={tab.path}
            to={tab.path}
            className={cx(styles.tab, active && styles.active)}
            aria-current={pathname === tab.path ? 'page' : active ? 'true' : undefined}
          >
            <span className={styles.icon}>
              <tab.icon size={21} aria-hidden="true" />
            </span>
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
